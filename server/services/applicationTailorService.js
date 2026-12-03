const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function callOpenRouter(systemPrompt, userPrompt) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY non configuré');
  }
  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

  const response = await axios.post(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://kora-agency.com',
        'X-Title': 'Opportunités Burundi - Tailor',
      },
      timeout: 25000,
    }
  );

  const reply = response.data?.choices?.[0]?.message?.content;
  if (reply?.trim()) {
    return reply.trim();
  }
  throw new Error('Réponse vide reçue d\'OpenRouter');
}

async function callGemini(systemPrompt, userPrompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'votre_cle_gemini_ici') {
    throw new Error('GEMINI_API_KEY non configuré');
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash'];
  let lastError = null;

  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Timeout Gemini sur ${modelName}`)), 15000)
      );
      const generatePromise = model.generateContent([
        systemPrompt,
        userPrompt,
      ]);
      const result = await Promise.race([generatePromise, timeoutPromise]);
      const text = result.response.text();
      if (text?.trim()) return text.trim();
    } catch (err) {
      lastError = err;
      console.warn(`[TAILOR_GEMINI] ${modelName} échec:`, err.message);
    }
  }
  throw lastError || new Error('Gemini failed');
}

function parseAiOutput(raw) {
  if (!raw) return null;
  // Try finding JSON block
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.tailoredCv || parsed.coverLetter) {
        return {
          tailoredCv: parsed.tailoredCv || '',
          coverLetter: parsed.coverLetter || '',
        };
      }
    } catch (e) {
      // ignore json parse error, fallback to regex delimiters
    }
  }

  // Fallback delimiters if markdown sections used
  let tailoredCv = '';
  let coverLetter = '';

  const cvSplit = raw.split(/(?:###?\s*LETTRE DE MOTIVATION|###?\s*COVER LETTER|---LETTRE---)/i);
  if (cvSplit.length > 1) {
    tailoredCv = cvSplit[0].replace(/(?:###?\s*CV|###?\s*CURRICULUM VITAE)/i, '').trim();
    coverLetter = cvSplit[1].trim();
  } else {
    tailoredCv = raw;
    coverLetter = 'Lettre de motivation générée automatiquement.';
  }

  return { tailoredCv, coverLetter };
}

/**
 * Implémente la fonction generateTailoredApplication({ candidate, profile, offer })
 * Appel IA (OpenRouter gpt-4o-mini en priorité, sinon Gemini).
 */
async function generateTailoredApplication({ candidate, profile, offer }) {
  if (!offer) {
    return { ok: false, error: 'Offre manquante pour le ciblage' };
  }

  const candidateName = `${candidate?.firstName || ''} ${candidate?.lastName || ''}`.trim() || 'Candidat';
  const candidateEmail = candidate?.email || '';
  const candidatePhone = candidate?.phone || '';

  const systemPrompt = `Tu es un expert en recrutement, orientation et rédaction de candidatures d'élite au Burundi et en Afrique de l'Est.
Ton rôle est de créer une candidature sur-mesure pour un candidat postulant à une offre spécifique.
Tu dois répondre UNIQUEMENT par un objet JSON valide (sans backticks markdown, sans texte superflu autour) sous la forme exacte :
{
  "tailoredCv": "Contenu complet et mis en page en Markdown du CV ciblé...",
  "coverLetter": "Contenu complet et percutant de la lettre de motivation en Markdown..."
}

Règles pour le CV ciblé ("tailoredCv") :
- CV complet, professionnel, structuré en Markdown.
- En-tête avec nom complet (${candidateName}), contact (${candidateEmail}, ${candidatePhone}), province/commune (${profile?.province || 'Bujumbura'}).
- Titre professionnel accrocheur aligné exactement sur l'intitulé de l'offre ("${offer.title}").
- Résumé percutant adapté aux besoins de l'employeur.
- Compétences clés mises en valeur en correspondance directe avec les exigences de l'offre.
- Expériences professionnelles et formations valorisées intelligemment.

Règles pour la Lettre de Motivation ("coverLetter") :
- Lettre complète, soignée, percutante et professionnelle en Markdown.
- Structure formelle : En-tête candidat, destinataire (Responsable du recrutement chez "${offer.organization || 'l\'organisation'}"), date et lieu (Bujumbura), Objet clair mentionnant le poste "${offer.title}".
- Formules de politesse adaptées.
- Argumentation solide démontrant l'adéquation parfaite entre les atouts du candidat et les besoins du poste au Burundi.
- Mention de disponibilité immédiate et conclusion engageante invitant à un entretien.`;

  const userPrompt = `DONNÉES DU CANDIDAT :
- Nom : ${candidateName}
- Email : ${candidateEmail}
- Téléphone : ${candidatePhone}
- Statut : ${profile?.candidateStatus || 'unemployed'} (${profile?.statusReason || 'N/A'})
- Localisation : ${profile?.province || 'Bujumbura'}, ${profile?.commune || ''}
- Résumé initial : ${profile?.summary || 'Non renseigné'}
- Compétences : ${JSON.stringify(profile?.skills || [])}
- Formations : ${JSON.stringify(profile?.education || [])}
- Expériences : ${JSON.stringify(profile?.experience || [])}
- Langues : ${JSON.stringify(profile?.languages || [])}

OFFRE D'EMPLOI CIBLÉE :
- Titre : ${offer.title}
- Organisation / Entreprise : ${offer.organization || 'Non spécifié'}
- Lieu : ${offer.location || 'Burundi'} (${offer.country || 'Burundi'})
- Type de contrat : ${offer.contractType || 'Non spécifié'}
- Catégorie : ${offer.category || 'Non spécifié'}
- Qualifications requises : ${offer.qualifications || 'Non spécifié'}
- Expérience requise : ${offer.experienceRequired || 'Non spécifié'}
- Description de l'offre :
${(offer.description || '').slice(0, 4000)}

Génère maintenant le CV ciblé et la Lettre de motivation au format JSON demandé.`;

  let rawOutput = null;
  let lastError = null;

  // 1. Priorité OpenRouter (gpt-4o-mini)
  if (process.env.OPENROUTER_API_KEY) {
    try {
      rawOutput = await callOpenRouter(systemPrompt, userPrompt);
    } catch (err) {
      console.warn('[TAILOR_APPLICATION] OpenRouter failed, trying Gemini fallback:', err.message);
      lastError = err;
    }
  }

  // 2. Fallback Gemini
  if (!rawOutput) {
    try {
      rawOutput = await callGemini(systemPrompt, userPrompt);
    } catch (err) {
      console.warn('[TAILOR_APPLICATION] Gemini failed:', err.message);
      lastError = err;
    }
  }

  // 3. Fallback déterministe si aucune clé IA n'est fonctionnelle
  if (!rawOutput) {
    console.warn('[TAILOR_APPLICATION] Fallback sans IA activé');
    const tailoredCv = `# ${candidateName}
**Candidature pour : ${offer.title}**
*Email : ${candidateEmail} | Tél : ${candidatePhone || 'Non renseigné'} | Localisation : ${profile?.province || 'Burundi'}*

---
## Résumé Professionnel
Candidat motivé et qualifié pour le poste de **${offer.title}** chez **${offer.organization || 'votre organisation'}**. Dispose de compétences solides et adaptées aux exigences opérationnelles.

## Compétences Clés
${(profile?.skills || ['Communication', 'Organisation', 'Rigueur']).map(s => `- ${s}`).join('\n')}

## Expériences
${(profile?.experience || []).map(e => `### ${e.title || 'Poste'} - ${e.organization || 'Organisation'} (${e.years || ''})\n${e.description || ''}`).join('\n\n') || '- Expérience pratique en milieu professionnel.'}

## Formations & Diplômes
${(profile?.education || []).map(ed => `- **${ed.degree || 'Diplôme'}** en ${ed.field || 'Domaine'} - ${ed.school || ''} (${ed.year || ''})`).join('\n') || '- Formation académique supérieure.'}
`;

    const coverLetter = `**${candidateName}**
${candidatePhone ? `Tél : ${candidatePhone}\n` : ''}Email : ${candidateEmail}
Bujumbura, Burundi

À l'attention du Responsable du Recrutement
**${offer.organization || 'Direction des Ressources Humaines'}**

**Objet : Candidature au poste de ${offer.title}**

Madame, Monsieur,

C'est avec un vif intérêt que je vous soumets ma candidature pour le poste de **${offer.title}** au sein de votre prestigieuse structure **${offer.organization || ''}**.

Mon parcours académique et professionnel m'a permis de développer les compétences clés nécessaires pour répondre avec efficacité aux défis de cette fonction au Burundi. Motivé, rigoureux et prêt à m'investir pleinement, je suis convaincu que mon profil correspond aux attentes exprimées dans votre offre.

Je reste à votre entière disposition pour tout entretien afin de vous exposer de vive voix mes motivations et la valeur ajoutée que je peux apporter à votre équipe.

Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.

**${candidateName}**
`;

    return {
      ok: true,
      tailoredCv,
      coverLetter,
      fallback: true,
    };
  }

  const parsed = parseAiOutput(rawOutput);
  if (!parsed || (!parsed.tailoredCv && !parsed.coverLetter)) {
    return {
      ok: false,
      error: 'Échec de structuration de la candidature par l\'IA',
    };
  }

  return {
    ok: true,
    tailoredCv: parsed.tailoredCv,
    coverLetter: parsed.coverLetter,
  };
}

module.exports = {
  generateTailoredApplication,
};
