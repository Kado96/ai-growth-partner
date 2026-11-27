const path = require('path');
const fs = require('fs');
const axios = require('axios');
const cheerio = require('cheerio');

// Charger .env du dossier server si OPENROUTER_API_KEY n'est pas encore défini
if (!process.env.OPENROUTER_API_KEY) {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    require('dotenv').config({ path: envPath });
  }
}

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const VALID_OPPORTUNITY_TYPES = [
  "Offre d'emploi",
  "Appel d'offre",
  'Stage',
  'Consultance',
  'Bourse',
  'Formation',
  'Communiqué',
];

const HTML_ENTITY_MAP = {
  '&nbsp;': ' ',
  '&#160;': ' ',
  '&amp;': '&',
  '&#38;': '&',
  '&quot;': '"',
  '&#34;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&lsquo;': "'",
  '&rsquo;': "'",
  '&ldquo;': '"',
  '&rdquo;': '"',
  '&ndash;': '-',
  '&mdash;': '-',
  '&bull;': '-',
  '&middot;': '-',
  '&hellip;': '...',
  '&lt;': '<',
  '&gt;': '>',
  '&eacute;': 'é',
  '&egrave;': 'è',
  '&ecirc;': 'ê',
  '&euml;': 'ë',
  '&agrave;': 'à',
  '&acirc;': 'â',
  '&ccedil;': 'ç',
  '&icirc;': 'î',
  '&iuml;': 'ï',
  '&ocirc;': 'ô',
  '&ugrave;': 'ù',
  '&ucirc;': 'û',
  '&Eacute;': 'É',
  '&Egrave;': 'È',
  '&Agrave;': 'À',
  '&Ccedil;': 'Ç',
  '&oelig;': 'œ',
  '&OElig;': 'Œ',
  '&euro;': '€',
};

/**
 * Décode les entités HTML nommées et numériques.
 */
function decodeHtmlEntities(input) {
  if (!input) return '';
  let text = String(input);

  // Remplacer les entités nommées connues
  text = text.replace(/&[a-zA-Z0-9#]+;/g, (entity) => {
    if (Object.prototype.hasOwnProperty.call(HTML_ENTITY_MAP, entity)) {
      return HTML_ENTITY_MAP[entity];
    }
    // Entité numérique décimale &#123;
    const decMatch = entity.match(/^&#(\d+);$/);
    if (decMatch) {
      const code = parseInt(decMatch[1], 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : ' ';
    }
    // Entité hexadécimale &#x1F;
    const hexMatch = entity.match(/^&#x([0-9a-fA-F]+);$/);
    if (hexMatch) {
      const code = parseInt(hexMatch[1], 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : ' ';
    }
    return entity;
  });

  return text;
}

/**
 * Nettoyeur HTML strict : supprime scripts, styles, commentaires, toutes balises HTML,
 * entités HTML (&nbsp;, etc.) et normalise les espaces et retours à la ligne.
 *
 * @param {string} rawHtml
 * @returns {string} Texte pur sans aucune balise HTML
 */
function stripHtml(rawHtml) {
  if (!rawHtml) return '';
  let text = String(rawHtml);

  // Si le contenu contient du HTML réel, utiliser cheerio pour supprimer styles/scripts et préserver les sauts de bloc
  if (/<[a-zA-Z!/]/.test(text)) {
    const $ = cheerio.load(text, { decodeEntities: true });
    $('script, style, noscript, iframe, svg, object, embed, template').remove();

    // Ajouter des sauts de ligne explicites sur les éléments de bloc et puces
    $('br').replaceWith('\n');
    $('li').each((_, el) => {
      $(el).prepend('\n- ');
    });
    $('p, div, tr, h1, h2, h3, h4, h5, h6, section, article').each((_, el) => {
      $(el).append('\n');
    });

    text = $.root().text();
  }

  // Décoder d'éventuelles entités résiduelles (ex: &lt;p&gt; double-encodé)
  text = decodeHtmlEntities(text);

  // Supprimer commentaires HTML et balises résiduelles (y compris après décodage)
  text = text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/?[^>]+(>|$)/g, ' ');

  // Second passage de décodage d'entités si nécessaire
  text = decodeHtmlEntities(text);

  // Normaliser espaces horizontaux et sauts de ligne
  text = text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

/**
 * Normalise un champ texte issu de l'IA (convertit tableau en texte, supprime tout HTML résiduel).
 */
function normalizeFieldText(value, { asBullets = false, preserveNewlines = false, fallback = '' } = {}) {
  if (value === null || value === undefined) return fallback;

  let str = '';
  if (Array.isArray(value)) {
    const items = value
      .map((v) => stripHtml(String(v || '')).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (!items.length) return fallback;
    str = asBullets
      ? items.map((item) => (item.startsWith('-') ? item : `- ${item}`)).join('\n')
      : items.join(preserveNewlines ? '\n' : ', ');
  } else {
    str = stripHtml(String(value));
  }

  if (!str) return fallback;

  if (asBullets) {
    const lines = str
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => (l.startsWith('- ') ? l : l.startsWith('•') ? `- ${l.slice(1).trim()}` : `- ${l.replace(/^[-*]\s*/, '')}`));
    return lines.join('\n') || fallback;
  }

  if (preserveNewlines) {
    return str.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() || fallback;
  }

  return str.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
}

/**
 * Normalise le type d'opportunité vers l'une des 7 catégories officielles.
 */
function normalizeOpportunityType(rawType, defaultType = "Offre d'emploi") {
  const val = String(rawType || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!val) return defaultType;
  if (val.includes('appel') || val.includes('tender') || val.includes('marche')) return "Appel d'offre";
  if (val.includes('stage') || val.includes('intern')) return 'Stage';
  if (val.includes('consult')) return 'Consultance';
  if (val.includes('bours') || val.includes('scholar')) return 'Bourse';
  if (val.includes('format') || val.includes('train') || val.includes('atelier')) return 'Formation';
  if (val.includes('communiqu') || val.includes('avis') || val.includes('annonce')) return 'Communiqué';
  if (val.includes('emploi') || val.includes('job') || val.includes('recrut')) return "Offre d'emploi";

  const exact = VALID_OPPORTUNITY_TYPES.find((t) => t.toLowerCase() === String(rawType || '').trim().toLowerCase());
  return exact || defaultType;
}

/**
 * Extrait un objet JSON depuis une réponse LLM (gère les blocs ```json ... ```).
 */
function extractJsonFromResponse(rawContent) {
  if (!rawContent) return null;
  const trimmed = String(rawContent).trim();

  // Tentative directe
  try {
    return JSON.parse(trimmed);
  } catch (_) {
    // Ignorer et tenter extraction de bloc
  }

  // Retirer éventuels fences markdown
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch (_) {
      // Continuer
    }
  }

  // Extraire premier objet {...}
  const objMatch = trimmed.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try {
      return JSON.parse(objMatch[0]);
    } catch (_) {
      return null;
    }
  }

  return null;
}

/**
 * Fallback déterministe si OpenRouter est indisponible ou échoue.
 */
function buildFallbackStructure(cleanText, offerTitle, defaultType = "Offre d'emploi") {
  const text = stripHtml(cleanText);
  const title = stripHtml(offerTitle);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const bulletLines = lines.filter((l) => /^[-•*]/.test(l)).slice(0, 10);
  const descParagraphs = lines.filter((l) => !/^[-•*]/.test(l) && l.length > 25);

  const description = (descParagraphs.slice(0, 4).join(' ') || text || title).slice(0, 1200);
  const missions = bulletLines.length
    ? bulletLines.map((l) => `- ${l.replace(/^[-•*]\s*/, '')}`).join('\n')
    : `- Consulter les détails complets de l'opportunité : ${title}`;

  const lower = text.toLowerCase();
  let ville = 'Bujumbura';
  for (const city of ['Gitega', 'Ngozi', 'Muyinga', 'Rumonge', 'Kayanza', 'Makamba', 'Bururi', 'Rutana', 'Ruyigi', 'Cibitoke', 'Bubanza', 'Kirundo', 'Karusi', 'Muramvya', 'Mwaro', 'Cankuzo']) {
    if (lower.includes(city.toLowerCase())) {
      ville = city;
      break;
    }
  }

  const langs = [];
  if (lower.includes('français') || lower.includes('francais') || lower.includes('french')) langs.push('Français');
  if (lower.includes('anglais') || lower.includes('english')) langs.push('Anglais');
  if (lower.includes('kirundi')) langs.push('Kirundi');
  if (lower.includes('swahili') || lower.includes('kiswahili')) langs.push('Swahili');

  return {
    description,
    missions,
    qualifications: 'Voir profil et critères détaillés dans la description complète.',
    niveau_etudes: lower.includes('master') ? 'Master (Bac+5)' : lower.includes('licence') || lower.includes('bac+3') ? 'Licence (Bac+3)' : 'Non spécifié',
    experience: 'Non spécifiée',
    competences: 'Compétences liées au poste',
    langues: langs.length ? langs.join(', ') : 'Français',
    pays: 'Burundi',
    ville,
    type_opportunite: normalizeOpportunityType(defaultType, defaultType),
  };
}

/**
 * Appelle OpenRouter pour structurer une offre nettoyée en JSON strict.
 *
 * @param {string} cleanText Texte pur (sans HTML) extrait de l'offre
 * @param {string} offerTitle Titre de l'offre
 * @param {Object} [options] Options facultatives (defaultCategory)
 * @returns {Promise<Object>} Données structurées et nettoyées
 */
async function structureOffer(cleanText, offerTitle, options = {}) {
  const pureText = stripHtml(cleanText);
  const pureTitle = stripHtml(offerTitle);
  const defaultType = normalizeOpportunityType(options.defaultCategory, "Offre d'emploi");

  if (!pureText || pureText.length < 15) {
    return buildFallbackStructure(pureTitle, pureTitle, defaultType);
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.warn('[AI_STRUCTURER] OPENROUTER_API_KEY absente, utilisation du fallback local.');
    return buildFallbackStructure(pureText, pureTitle, defaultType);
  }

  const primaryModel = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
  const candidateModels = Array.from(new Set([
    primaryModel,
    'openai/gpt-4o-mini',
    'google/gemini-2.0-flash-001',
  ]));

  const systemPrompt = `Tu es un expert RH et analyste d'opportunités professionnelles au Burundi.
On te fournit le titre et le texte brut (déjà extrait d'une page web) d'une annonce pouvant appartenir à l'une des 7 catégories suivantes :
"Offre d'emploi", "Appel d'offre", "Stage", "Consultance", "Bourse", "Formation", "Communiqué".

Tu DOIS retourner UNIQUEMENT un objet JSON valide (aucun texte avant ou après, aucune balise HTML, aucun markdown superflu) avec exactement les 10 clés suivantes :
{
  "description": "Résumé complet, fluide et structuré en français couvrant tous les paragraphes clés du contexte du poste, de l'organisme et de l'objectif de l'annonce (texte naturel, SANS aucune balise HTML).",
  "missions": "Liste claire des tâches, responsabilités ou livrables principaux, formatée en lignes commençant par '- ' séparées par \\n.",
  "qualifications": "Critères d'éligibilité, profil recherché, conditions de candidature en texte clair.",
  "niveau_etudes": "Niveau académique requis (ex: Licence / Bac+3, Master, Secondaire, ou 'Non spécifié').",
  "experience": "Expérience professionnelle demandée (ex: '3 ans minimum', 'Débutant accepté', ou 'Non spécifiée').",
  "competences": "Liste des compétences techniques et comportementales requises, séparées par des virgules.",
  "langues": "Langues exigées ou souhaitées (ex: 'Français, Anglais').",
  "pays": "Pays concerné (par défaut 'Burundi').",
  "ville": "Ville ou province concernée (par défaut 'Bujumbura' si non précisé).",
  "type_opportunite": "Exactement une valeur parmi : Offre d'emploi | Appel d'offre | Stage | Consultance | Bourse | Formation | Communiqué"
}

Règles strictes :
- Aucune balise HTML (<p>, <br>, <div>, etc.), aucune entité (&nbsp;, etc.), aucun objet brut {clé=valeur}.
- Si l'annonce est en anglais ou kirundi, synthétise et rédige les champs en français clair et professionnel.
- Préserve la richesse de tous les paragraphes de la description originale dans "description" et "missions" sans inventer d'informations.`;

  const userPrompt = `Titre de l'annonce : ${pureTitle}
Catégorie détectée sur le portail : ${defaultType}

Texte complet de l'annonce :
${pureText.slice(0, 12000)}`;

  for (const model of candidateModels) {
    try {
      const requestBody = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 1800,
      };

      // OpenAI / modèles compatibles supportent response_format json_object
      if (model.startsWith('openai/') || model.startsWith('google/')) {
        requestBody.response_format = { type: 'json_object' };
      }

      const response = await axios.post(OPENROUTER_API_URL, requestBody, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://kora-agency.com',
          'X-Title': 'Opportunites Burundi - Offer Structurer',
        },
        timeout: 35000,
      });

      const rawContent = response.data?.choices?.[0]?.message?.content;
      const parsed = extractJsonFromResponse(rawContent);

      if (parsed && typeof parsed === 'object') {
        return {
          description: normalizeFieldText(parsed.description, {
            preserveNewlines: true,
            fallback: pureText.slice(0, 1500),
          }).slice(0, 4000),
          missions: normalizeFieldText(parsed.missions, {
            asBullets: true,
            fallback: `- Consulter les détails complets de l'offre : ${pureTitle}`,
          }).slice(0, 3000),
          qualifications: normalizeFieldText(parsed.qualifications, {
            preserveNewlines: true,
            fallback: 'Non spécifié',
          }).slice(0, 2000),
          niveau_etudes: normalizeFieldText(parsed.niveau_etudes, {
            fallback: 'Non spécifié',
          }).slice(0, 250),
          experience: normalizeFieldText(parsed.experience, {
            fallback: 'Non spécifiée',
          }).slice(0, 250),
          competences: normalizeFieldText(parsed.competences, {
            fallback: 'Polyvalent',
          }).slice(0, 1000),
          langues: normalizeFieldText(parsed.langues, {
            fallback: 'Français',
          }).slice(0, 250),
          pays: normalizeFieldText(parsed.pays, {
            fallback: 'Burundi',
          }).slice(0, 100),
          ville: normalizeFieldText(parsed.ville, {
            fallback: 'Bujumbura',
          }).slice(0, 150),
          type_opportunite: normalizeOpportunityType(parsed.type_opportunite, defaultType),
        };
      }

      console.warn(`[AI_STRUCTURER] JSON invalide retourné par ${model}, essai modèle suivant...`);
    } catch (err) {
      const detail = err.response?.data?.error?.message || err.message;
      console.warn(`[AI_STRUCTURER] Échec modèle ${model}: ${detail}`);
    }
  }

  console.warn('[AI_STRUCTURER] Tous les modèles OpenRouter ont échoué, fallback local appliqué.');
  return buildFallbackStructure(pureText, pureTitle, defaultType);
}

module.exports = {
  stripHtml,
  decodeHtmlEntities,
  structureOffer,
  normalizeOpportunityType,
  VALID_OPPORTUNITY_TYPES,
};
