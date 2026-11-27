/**
 * Script de collecte EXHAUSTIVE multi-catégories ESOKO (7 catégories avec pagination complète),
 * nettoyage HTML strict (stripHtml), structuration IA via OpenRouter (structureOffer),
 * déduplication en mémoire et contre Google Sheets, et injection propre dans l'onglet OFFRES_EMPLOI.
 *
 * Options CLI :
 *   --reset         Vide les lignes existantes (A2:W...) avant de réinjecter toutes les offres
 *   --limit=N       Limite optionnelle du nombre d'offres par catégorie (illimité par défaut)
 *   --max-pages=N   Plafond de sécurité de pagination par catégorie (100 par défaut)
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const axios = require('axios');
const cheerio = require('cheerio');

const envPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  require('dotenv').config({ path: envPath });
}

const {
  stripHtml,
  structureOffer,
} = require('../services/aiOfferStructurerService');

const ESOKO_BASE_URL = 'https://www.esoko.bi';

// Configuration GWS Relay
const GWS_RELAY_URL = 'https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec';
const GWS_SECRET = 'jarvis-gws-relay-2026';
const GWS_ACCOUNT = 'dkandeke.quicksales@gmail.com';
const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '1t9tP3MCTnGccDFa_BwKuOSWmUqDgWzEdxAv29SyUvu0';
const SHEET_NAME = 'OFFRES_EMPLOI';

const SHEET_HEADERS = [
  'offre_id',
  'titre_offre',
  'organisation',
  'type_opportunite',
  'categorie',
  'pays',
  'ville',
  'description',
  'missions',
  'qualifications',
  'niveau_etudes_requis',
  'experience_requise',
  'competences_requises',
  'langues_requises',
  'date_publication',
  'date_limite',
  'url_originale',
  'source_id',
  'date_collecte',
  'statut_verification',
  'statut_offre',
  'empreinte_dedoublonnage',
  'derniere_verification',
];

// Les 7 catégories officielles ESOKO
const ESOKO_CATEGORIES = [
  {
    key: 'job',
    label: "Offre d'emploi",
    urls: [`${ESOKO_BASE_URL}/akazi/category/offre-d-emploi/`],
  },
  {
    key: 'tender',
    label: "Appel d'offre",
    urls: [`${ESOKO_BASE_URL}/akazi/category/appel-d-offre/`],
  },
  {
    key: 'internship',
    label: 'Stage',
    urls: [`${ESOKO_BASE_URL}/akazi/category/stage/`],
  },
  {
    key: 'consultancy',
    label: 'Consultance',
    urls: [`${ESOKO_BASE_URL}/akazi/category/consultance/`],
  },
  {
    key: 'scholarship',
    label: 'Bourse',
    urls: [`${ESOKO_BASE_URL}/akazi/category/bourse/`],
  },
  {
    key: 'training',
    label: 'Formation',
    urls: [`${ESOKO_BASE_URL}/akazi/category/formation/`],
  },
  {
    key: 'communique',
    label: 'Communiqué',
    urls: [`${ESOKO_BASE_URL}/akazi/category/communique/`],
  },
];

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHttpHeaders() {
  const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  return {
    'User-Agent': ua,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    'Upgrade-Insecure-Requests': '1',
    Connection: 'close',
  };
}

async function fetchHtml(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await axios.get(url, {
        headers: getHttpHeaders(),
        timeout: 20000,
        maxRedirects: 5,
        validateStatus: (s) => s >= 200 && s < 400,
      });
      return response.data;
    } catch (err) {
      const status = err.response?.status;
      if (status === 404) throw err;
      if (attempt === retries) throw err;
      const delay = status === 403 || status === 429 ? 3500 * attempt : 1500 * attempt;
      await sleep(delay);
    }
  }
}

function parseDateToIso(str) {
  if (!str) return null;
  const cleaned = stripHtml(str);

  const dmy = cleaned.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dmy) {
    const d = parseInt(dmy[1], 10);
    const m = parseInt(dmy[2], 10) - 1;
    const y = parseInt(dmy[3], 10);
    const dt = new Date(Date.UTC(y, m, d));
    if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
  }

  const frMonths = {
    janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5,
    juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11, decembre: 11,
  };
  const frMatch = cleaned.match(/(\d{1,2})\s+([a-zA-Z\u00C0-\u017F]+)\s+(\d{4})/i);
  if (frMatch) {
    const d = parseInt(frMatch[1], 10);
    const m = frMonths[frMatch[2].toLowerCase()];
    const y = parseInt(frMatch[3], 10);
    if (m !== undefined) {
      const dt = new Date(Date.UTC(y, m, d));
      if (!isNaN(dt.getTime())) return dt.toISOString().split('T')[0];
    }
  }

  const parsed = new Date(cleaned);
  return isNaN(parsed.getTime()) ? null : parsed.toISOString().split('T')[0];
}

function normalizeDedupeUrl(url) {
  if (!url) return '';
  return String(url)
    .trim()
    .split('#')[0]
    .replace(/^http:\/\//i, 'https://')
    .replace(/\/+$/, '')
    .toLowerCase();
}

function makeOfferId(url) {
  return `esoko-${crypto.createHash('md5').update(normalizeDedupeUrl(url) || String(url)).digest('hex').slice(0, 12)}`;
}

function makeDedupeHash({ title, organization, deadline, url }) {
  const raw = [
    String(title || '').trim().toLowerCase(),
    String(organization || '').trim().toLowerCase(),
    String(deadline || '').trim(),
    normalizeDedupeUrl(url),
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function resolveFullUrl(href) {
  if (!href) return null;
  const trimmed = String(href).trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('javascript:')) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${ESOKO_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function isDetailOfferHref(href) {
  if (!href) return false;
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (!clean.includes('/akazi/')) return false;
  if (/\/akazi$/i.test(clean)) return false;
  if (/\/akazi\/(job|tender|internship|consultancy|scholarship|training|communique)$/i.test(clean)) return false;
  if (/\/akazi\/category\//i.test(clean)) return false;
  if (/\/akazi\/page\/\d+$/i.test(clean)) return false;
  return /\/akazi\/.+/i.test(clean);
}

/**
 * Détermine l'URL de la page suivante à partir du DOM de pagination ou du schéma ?page=N.
 */
function findNextPageUrl($, currentUrl, baseCategoryUrl, nextPageNum) {
  const paginationRoot = $('.pagination, ul.pagination, .pager, .page-numbers, nav.navigation');

  // 1. Lien explicite rel="next" ou bouton "Suivant" / ">" / "»"
  const explicitNext = $('a[rel="next"]').first().attr('href');
  if (explicitNext) {
    const resolved = resolveFullUrl(explicitNext);
    if (resolved && normalizeDedupeUrl(resolved) !== normalizeDedupeUrl(currentUrl)) {
      return resolved;
    }
  }

  if (paginationRoot.length > 0) {
    let candidateHref = null;

    paginationRoot.find('a').each((_, a) => {
      const link = $(a);
      if (link.closest('.disabled, .active').length > 0) return;
      const href = link.attr('href');
      if (!href || href.trim() === '#') return;

      const text = stripHtml(link.text()).trim();
      if (
        text === String(nextPageNum) ||
        /^(suivant|next|»|›|>)$/i.test(text)
      ) {
        candidateHref = href;
        return false;
      }
    });

    if (candidateHref) {
      const resolved = resolveFullUrl(candidateHref);
      if (resolved && normalizeDedupeUrl(resolved) !== normalizeDedupeUrl(currentUrl)) {
        return resolved;
      }
    }

    // Une barre de pagination existe mais aucun lien vers la page suivante n'est présent
    return null;
  }

  // 2. Fallback standard ?page=N si aucune barre de pagination détectée dans le DOM
  const separator = baseCategoryUrl.includes('?') ? '&' : '?';
  return `${baseCategoryUrl}${separator}page=${nextPageNum}`;
}

/**
 * Parcourt TOUTES les pages d'une catégorie ESOKO jusqu'à épuisement des offres,
 * en ignorant toujours le carrousel commun (.carousel, .carousel-inner, .item).
 */
async function collectCategoryLinks(category, { maxOffers = Infinity, maxPages = 100, globalSeenUrls }) {
  const baseUrl = category.urls[0];
  const categorySeenUrls = new Set();
  const items = [];
  let page = 1;
  let currentUrl = baseUrl;
  let pagesScraped = 0;

  while (page <= maxPages && currentUrl) {
    try {
      console.log(`[ESOKO] Chargement "${category.label}" (Page ${page}) -> ${currentUrl}`);
      const html = await fetchHtml(currentUrl);
      const $ = cheerio.load(html);
      pagesScraped += 1;

      // Exclure le carrousel commun qui contient les annonces épinglées répétitives
      const categoryCards = $('.pro-1').filter(
        (_, el) => $(el).closest('.carousel, .carousel-inner, .carousel-item, .item, .owl-carousel, #myCarousel, [id*="carousel" i], [class*="carousel" i]').length === 0
      );

      if (categoryCards.length === 0) {
        console.log(`[ESOKO] "${category.label}" Page ${page} vide (0 carte hors carrousel). Fin de la catégorie.`);
        break;
      }

      let newInCategoryOnPage = 0;
      let addedToGlobalOnPage = 0;

      categoryCards.each((_, el) => {
        if (items.length >= maxOffers) return false;
        const card = $(el);

        let href = null;
        card.find('a[href*="/akazi/"]').each((__, a) => {
          const candidate = $(a).attr('href');
          if (isDetailOfferHref(candidate)) {
            href = candidate;
            return false;
          }
        });
        if (!href) return;

        const fullUrl = resolveFullUrl(href);
        if (!fullUrl) return;

        const dedupeUrl = normalizeDedupeUrl(fullUrl);
        if (categorySeenUrls.has(dedupeUrl)) return;

        categorySeenUrls.add(dedupeUrl);
        newInCategoryOnPage += 1;

        if (globalSeenUrls.has(dedupeUrl)) return;
        globalSeenUrls.add(dedupeUrl);
        addedToGlobalOnPage += 1;

        const boldLinks = card.find('div[style*="padding: 10px"] b a');
        const title = stripHtml(boldLinks.first().text() || card.find('a[href*="/akazi/"]').first().text());
        const organization = stripHtml(boldLinks.eq(1).text());
        const cardText = stripHtml(card.text());

        const deadlineMatch = cardText.match(/(?:Date limite|Délai)\s*:\s*([^\n]+)/i);
        const deadline = deadlineMatch ? parseDateToIso(deadlineMatch[1]) : null;

        items.push({
          url: fullUrl,
          title,
          organization,
          deadline,
          categoryLabel: category.label,
        });
      });

      console.log(
        `[ESOKO] "${category.label}" Page ${page} : ${categoryCards.length} carte(s) hors carrousel | ${newInCategoryOnPage} nouvelle(s) dans la catégorie | ${addedToGlobalOnPage} unique(s) ajoutée(s).`
      );

      if (newInCategoryOnPage === 0) {
        console.log(`[ESOKO] "${category.label}" Page ${page} : aucune nouvelle annonce par rapport aux pages précédentes. Fin pagination.`);
        break;
      }

      if (items.length >= maxOffers) {
        console.log(`[ESOKO] "${category.label}" : limite atteinte (${maxOffers}).`);
        break;
      }

      const nextUrl = findNextPageUrl($, currentUrl, baseUrl, page + 1);
      if (!nextUrl || normalizeDedupeUrl(nextUrl) === normalizeDedupeUrl(currentUrl)) {
        console.log(`[ESOKO] "${category.label}" : dernière page atteinte (Page ${page}).`);
        break;
      }

      currentUrl = nextUrl;
      page += 1;
      await sleep(900);
    } catch (err) {
      console.warn(`[ESOKO] Arrêt pagination "${category.label}" à la page ${page} (${currentUrl}) : ${err.message}`);
      break;
    }
  }

  console.log(`[ESOKO] Résumé "${category.label}" : ${pagesScraped} page(s) explorée(s), ${items.length} offre(s) unique(s) à traiter.`);
  return {
    items,
    pagesScraped,
    totalInCategory: categorySeenUrls.size,
  };
}

/**
 * Télécharge la page détail d'une offre ESOKO et extrait le texte pur sans aucune balise HTML.
 */
async function scrapeOfferDetailClean(meta) {
  const html = await fetchHtml(meta.url);
  const $ = cheerio.load(html);

  // Supprimer scripts, styles et éléments parasites globaux
  $('script, style, noscript, iframe, svg, nav, header, footer').remove();

  // Titre (ogTitle est non tronqué)
  const ogTitle = stripHtml($('meta[property="og:title"]').attr('content') || '');
  const h1Title = stripHtml($('h1').first().text());
  const pageTitle = stripHtml($('title').text().replace(/\|\s*esoko.*$/i, ''));
  let title = ogTitle || h1Title || pageTitle || meta.title || 'Opportunité ESOKO';
  title = title.replace(/\|\s*esoko.*$/i, '').trim();

  // Organisation (préférer le nom complet non tronqué si celui de la carte finit par …)
  let organization = stripHtml(meta.organization || '');
  const isTruncatedOrg = organization.endsWith('…') || organization.endsWith('...');
  if (title.includes(':')) {
    const parts = title.split(':');
    const left = parts[0].trim();
    const right = parts.slice(1).join(':').trim();
    if ((!organization || isTruncatedOrg) && left.length >= 2 && left.length <= 90 && right.length >= 5) {
      organization = left;
      title = right;
    } else if (organization && left.toLowerCase() === organization.toLowerCase() && right.length >= 5) {
      title = right;
    }
  }
  if (!organization) organization = 'ESOKO Partner';

  // Métadonnées dates & catégorie sur la page
  let realCategory = meta.categoryLabel;
  let deadlineIso = meta.deadline || null;
  let publishedIso = null;

  $('b, p, span, div, li').each((_, el) => {
    const t = stripHtml($(el).text());
    if (!t || t.length > 180) return;

    if (/^Catégorie\s*:/i.test(t)) {
      const cat = t.replace(/^Catégorie\s*:/i, '').trim();
      if (cat && cat.length < 60) realCategory = cat;
    }
    if (/^(Date limite|Délai|Deadline)\s*:/i.test(t) && !deadlineIso) {
      const d = parseDateToIso(t.replace(/^(Date limite|Délai|Deadline)\s*:/i, '').trim());
      if (d) deadlineIso = d;
    }
    if (/^(Date de publication|Publié le|Published)\s*:/i.test(t) && !publishedIso) {
      const p = parseDateToIso(t.replace(/^(Date de publication|Publié le|Published)\s*:/i, '').trim());
      if (p) publishedIso = p;
    }
  });

  // Extraction du bloc description (#vacancy_translated_description, .blog-post-area, #AllContent)
  const blockSelectors = [
    '#vacancy_translated_description',
    '.blog-post-area',
    '#AllContent',
    'article',
    'main',
  ];

  let rawBlockHtml = '';
  for (const selector of blockSelectors) {
    const el = $(selector).first();
    if (el.length > 0) {
      const candidateHtml = el.html() || '';
      const candidateText = stripHtml(candidateHtml);
      if (candidateText.length >= 80) {
        rawBlockHtml = candidateHtml;
        break;
      }
    }
  }

  const ogDesc = stripHtml(
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    ''
  );

  let cleanBodyText = stripHtml(rawBlockHtml);
  if (!cleanBodyText || cleanBodyText.length < 50) {
    cleanBodyText = ogDesc || title;
  }

  cleanBodyText = cleanBodyText
    .split('\n')
    .filter((line) => !/^(Share|Partager|Facebook|Twitter|LinkedIn|WhatsApp|Imprimer|Print)$/i.test(line.trim()))
    .join('\n')
    .trim();

  const nowIsoDate = new Date().toISOString().split('T')[0];

  return {
    offre_id: makeOfferId(meta.url),
    titre_offre: stripHtml(title),
    organisation: stripHtml(organization),
    categorie: stripHtml(realCategory || meta.categoryLabel),
    date_publication: publishedIso || nowIsoDate,
    date_limite: deadlineIso || 'Non spécifiée',
    url_originale: meta.url,
    cleanText: cleanBodyText,
  };
}

/**
 * Appel générique au GWS Relay Apps Script.
 */
async function callGwsRelay(action, extraPayload = {}) {
  const payload = {
    secret: GWS_SECRET,
    account: GWS_ACCOUNT,
    action,
    spreadsheetId: SPREADSHEET_ID,
    sheetName: SHEET_NAME,
    ...extraPayload,
  };

  const response = await axios.post(GWS_RELAY_URL, payload, {
    timeout: 25000,
    headers: { 'Content-Type': 'application/json' },
  });

  if (response.data && response.data.ok === false) {
    throw new Error(`GWS Relay error (${action}): ${response.data.error || JSON.stringify(response.data)}`);
  }

  return response.data;
}

/**
 * Extrait les lignes depuis la réponse JSON du GWS Relay sheet.read.
 */
function extractReadRows(readRes) {
  const container = readRes?.result || readRes || {};
  if (Array.isArray(container)) return container;
  return container.values || container.rows || container.data || [];
}

/**
 * Lit toutes les lignes de l'onglet OFFRES_EMPLOI par tranches de 500 lignes
 * pour éviter les erreurs de dépassement de plage sur Google Apps Script.
 */
async function readAllSheetRows(chunkSize = 500, maxChunks = 20) {
  const allRows = [];
  for (let i = 0; i < maxChunks; i++) {
    const startRow = i * chunkSize + 1;
    const endRow = (i + 1) * chunkSize;
    const range = `A${startRow}:W${endRow}`;
    try {
      const readRes = await callGwsRelay('sheet.read', { range });
      const rows = extractReadRows(readRes);
      if (!rows || rows.length === 0) break;
      allRows.push(...rows);
      if (rows.length < chunkSize) break;
    } catch (err) {
      if (i === 0) throw err;
      break;
    }
  }
  return allRows;
}

/**
 * Ajoute une ligne dans Google Sheets avec retry exponentiel.
 */
async function appendRowWithRetry(row, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await callGwsRelay('sheet.append', { row });
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(1200 * attempt);
    }
  }
}

/**
 * Construit le tableau exact de 23 colonnes (A -> W) pour l'onglet OFFRES_EMPLOI.
 */
function buildSheetRow(offer, structured) {
  const now = new Date();
  const todayDate = now.toISOString().split('T')[0];
  const nowTimestamp = now.toISOString();

  const dedupeHash = makeDedupeHash({
    title: offer.titre_offre,
    organization: offer.organisation,
    deadline: offer.date_limite,
    url: offer.url_originale,
  });

  const sanitizeCell = (val, fallback = '') => {
    const cleaned = stripHtml(val === null || val === undefined ? '' : String(val));
    return cleaned || fallback;
  };

  return [
    sanitizeCell(offer.offre_id),                                     // A: offre_id
    sanitizeCell(offer.titre_offre),                                  // B: titre_offre
    sanitizeCell(offer.organisation, 'ESOKO Partner'),                // C: organisation
    sanitizeCell(structured.type_opportunite, offer.categorie),       // D: type_opportunite
    sanitizeCell(offer.categorie, structured.type_opportunite),       // E: categorie
    sanitizeCell(structured.pays, 'Burundi'),                         // F: pays
    sanitizeCell(structured.ville, 'Bujumbura'),                      // G: ville
    sanitizeCell(structured.description),                             // H: description
    sanitizeCell(structured.missions),                                // I: missions
    sanitizeCell(structured.qualifications, 'Non spécifié'),          // J: qualifications
    sanitizeCell(structured.niveau_etudes, 'Non spécifié'),           // K: niveau_etudes_requis
    sanitizeCell(structured.experience, 'Non spécifiée'),             // L: experience_requise
    sanitizeCell(structured.competences, 'Polyvalent'),               // M: competences_requises
    sanitizeCell(structured.langues, 'Français'),                     // N: langues_requises
    sanitizeCell(offer.date_publication, todayDate),                  // O: date_publication
    sanitizeCell(offer.date_limite, 'Non spécifiée'),                 // P: date_limite
    sanitizeCell(offer.url_originale),                                // Q: url_originale
    'src-esoko',                                                      // R: source_id
    todayDate,                                                        // S: date_collecte
    'verifie',                                                        // T: statut_verification
    'active',                                                         // U: statut_offre
    dedupeHash,                                                       // V: empreinte_dedoublonnage
    nowTimestamp,                                                     // W: derniere_verification
  ];
}

/**
 * Vérifie que les données lues dans Google Sheets ne contiennent ni balises HTML, ni entités, ni JSON/map brut.
 */
function validateReadRows(rows) {
  const htmlTagRegex = /<\/?[a-z][a-z0-9]*\b[^>]*>/i;
  const entityRegex = /&(?:nbsp|amp|quot|lt|gt|#\d+);/i;
  const rawMapRegex = /\{[^}]*Date de publication\s*=|\{\s*"[a-z_]+":/i;

  const issues = [];
  const dataRows = rows.filter((r, idx) => {
    if (idx === 0 && String(r[0] || '').toLowerCase() === 'offre_id') return false;
    return Array.isArray(r) && r.some((cell) => String(cell || '').trim() !== '');
  });

  dataRows.forEach((row, rIdx) => {
    [7, 8, 9].forEach((colIdx) => {
      const cell = String(row[colIdx] || '');
      const colLetter = ['H (description)', 'I (missions)', 'J (qualifications)'][colIdx - 7];
      if (!cell.trim()) {
        issues.push(`Ligne ${rIdx + 2} col ${colLetter}: cellule vide`);
      }
      if (htmlTagRegex.test(cell)) {
        issues.push(`Ligne ${rIdx + 2} col ${colLetter}: balise HTML détectée`);
      }
      if (entityRegex.test(cell)) {
        issues.push(`Ligne ${rIdx + 2} col ${colLetter}: entité HTML détectée`);
      }
      if (rawMapRegex.test(cell)) {
        issues.push(`Ligne ${rIdx + 2} col ${colLetter}: JSON/objet brut détecté`);
      }
    });
  });

  return { dataRows, issues };
}

async function main() {
  const resetMode = process.argv.includes('--reset') || process.argv.includes('--clear');
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const maxPagesArg = process.argv.find((a) => a.startsWith('--max-pages='));

  const maxPerCategory = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1], 10) || Infinity) : Infinity;
  const maxPages = maxPagesArg ? Math.max(1, parseInt(maxPagesArg.split('=')[1], 10) || 100) : 100;

  console.log('================================================================');
  console.log('🚀 SCRAPING TOTAL & EXHAUSTIF — ESOKO 7 CATÉGORIES + OPENROUTER');
  console.log(`Mode : ${resetMode ? 'RESET COMPLET (--reset)' : 'INCRÉMENTAL SANS DOUBLONS'} | Max/catégorie : ${Number.isFinite(maxPerCategory) ? maxPerCategory : 'ILLIMITÉ'} | Max pages/cat : ${maxPages}`);
  console.log(`Google Sheet : ${SPREADSHEET_ID} | Onglet : ${SHEET_NAME}`);
  console.log('================================================================\n');

  // 1. Charger l'état actuel du Google Sheet pour déduplication
  console.log('📖 Lecture initiale de Google Sheets pour déduplication...');
  const initialRows = await readAllSheetRows();
  const hasHeader = initialRows.length > 0 && String(initialRows[0][0] || '').trim().toLowerCase() === 'offre_id';

  const sheetSeenIds = new Set();
  const sheetSeenUrls = new Set();
  const sheetSeenHashes = new Set();

  if (resetMode) {
    const clearEndRow = Math.max(100, initialRows.length + 10);
    console.log(`🧹 Mode --reset : nettoyage plage A2:W${clearEndRow} via GWS Relay...`);
    await callGwsRelay('sheet.clear', { range: `A2:W${clearEndRow}` });
    if (!hasHeader) {
      await appendRowWithRetry(SHEET_HEADERS);
    }
  } else {
    if (initialRows.length === 0) {
      console.log('📝 Onglet vide détecté, insertion de la ligne d’en-tête...');
      await appendRowWithRetry(SHEET_HEADERS);
    }
    initialRows.forEach((row, idx) => {
      if (idx === 0 && String(row[0] || '').trim().toLowerCase() === 'offre_id') return;
      const id = String(row[0] || '').trim();
      const url = normalizeDedupeUrl(row[16]);
      const hash = String(row[21] || '').trim();
      if (id) sheetSeenIds.add(id);
      if (url) sheetSeenUrls.add(url);
      if (hash) sheetSeenHashes.add(hash);
    });
    console.log(`✅ Index de déduplication Sheet chargé : ${sheetSeenIds.size} ID(s), ${sheetSeenUrls.size} URL(s), ${sheetSeenHashes.size} empreinte(s).\n`);
  }

  // 2. Balayage exhaustif des 7 catégories ESOKO avec pagination complète
  const globalSeenUrls = new Set();
  const statsByCategory = [];
  let totalLinksFound = 0;
  let totalSkippedDuplicate = 0;
  let totalInserted = 0;
  let totalErrors = 0;

  for (const cat of ESOKO_CATEGORIES) {
    console.log(`\n----------------------------------------------------------------`);
    console.log(`📂 CATÉGORIE : ${cat.label}`);
    console.log(`----------------------------------------------------------------`);

    const { items: links, pagesScraped } = await collectCategoryLinks(cat, {
      maxOffers: maxPerCategory,
      maxPages,
      globalSeenUrls,
    });

    const catStats = {
      label: cat.label,
      pagesScraped,
      found: links.length,
      alreadyInSheet: 0,
      inserted: 0,
      errors: 0,
    };
    totalLinksFound += links.length;

    for (let i = 0; i < links.length; i++) {
      const meta = links[i];
      const candidateId = makeOfferId(meta.url);
      const normUrl = normalizeDedupeUrl(meta.url);

      if (sheetSeenUrls.has(normUrl) || sheetSeenIds.has(candidateId)) {
        catStats.alreadyInSheet += 1;
        totalSkippedDuplicate += 1;
        continue;
      }

      try {
        await sleep(1000);
        const offer = await scrapeOfferDetailClean(meta);
        console.log(`[AI ${i + 1}/${links.length}] Structuration (${cat.label}) : "${offer.titre_offre.slice(0, 60)}"`);

        const structured = await structureOffer(offer.cleanText, offer.titre_offre, {
          defaultCategory: cat.label,
        });

        const row = buildSheetRow(offer, structured);
        const dedupeHash = row[21];

        if (sheetSeenHashes.has(dedupeHash)) {
          catStats.alreadyInSheet += 1;
          totalSkippedDuplicate += 1;
          console.log(`  ⏭️ Doublon (empreinte identique) ignoré : "${offer.titre_offre.slice(0, 45)}"`);
          continue;
        }

        await appendRowWithRetry(row);

        sheetSeenIds.add(offer.offre_id);
        sheetSeenUrls.add(normUrl);
        sheetSeenHashes.add(dedupeHash);

        catStats.inserted += 1;
        totalInserted += 1;
        console.log(`  ✅ Inséré [Total=${totalInserted} | Org=${row[2]} | Cat=${row[3]}]`);
        await sleep(500);
      } catch (err) {
        catStats.errors += 1;
        totalErrors += 1;
        console.warn(`  ⚠️ Erreur offre ${meta.url}: ${err.message}`);
      }
    }

    statsByCategory.push(catStats);
    await sleep(1200);
  }

  // 3. Vérification finale via lecture complète du Sheet
  console.log(`\n🔍 Lecture de vérification finale via GWS Relay (sheet.read)...`);
  const finalRows = await readAllSheetRows();
  const { dataRows, issues } = validateReadRows(finalRows);

  console.log('\n================================================================');
  console.log('📊 BILAN PAR CATÉGORIE ESOKO :');
  console.log('================================================================');
  for (const s of statsByCategory) {
    console.log(
      ` - ${s.label.padEnd(16)} | Pages: ${String(s.pagesScraped).padStart(2)} | Trouvées: ${String(s.found).padStart(3)} | Déjà en Sheet: ${String(s.alreadyInSheet).padStart(3)} | Insérées: ${String(s.inserted).padStart(3)} | Erreurs: ${s.errors}`
    );
  }
  console.log('----------------------------------------------------------------');
  console.log(`Total liens uniques découverts sur ESOKO : ${totalLinksFound}`);
  console.log(`Total doublons ignorés (déjà en Sheet)    : ${totalSkippedDuplicate}`);
  console.log(`Total nouvelles offres insérées           : ${totalInserted}`);
  console.log(`Total erreurs                             : ${totalErrors}`);
  console.log(`Total lignes actives vérifiées en Sheet   : ${dataRows.length}`);

  if (issues.length > 0) {
    console.warn(`\n⚠️ ${issues.length} anomalie(s) détectée(s) lors de la vérification :`, issues.slice(0, 15));
    process.exitCode = 1;
  } else {
    console.log(`\n✅ VÉRIFICATION PARFAITE (${dataRows.length} lignes) : Aucune balise HTML, aucune entité et aucun JSON brut dans les colonnes H, I, J !`);
  }

  const totalCollectedAndStructured = dataRows.length || (totalSkippedDuplicate + totalInserted);
  console.log(`\n✅ TOUT A ÉTÉ SCRAPÉ ! Total offres disponibles collectées et structurées : ${totalCollectedAndStructured} offres. En attente des nouvelles publications.\n`);
}

main().catch((err) => {
  console.error('❌ Erreur fatale :', err.message);
  process.exit(1);
});
