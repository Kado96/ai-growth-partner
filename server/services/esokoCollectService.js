/**
 * Service de Collecte et Scraping ESOKO (Akazi)
 * https://www.esoko.bi/akazi/
 * 
 * Couvre les 7 catégories :
 * - Offre d'emploi : /akazi/category/offre-d-emploi/
 * - Appel d'offre : /akazi/category/appel-d-offre/
 * - Stage : /akazi/category/stage/
 * - Consultance : /akazi/category/consultance/
 * - Bourse : /akazi/category/bourse/
 * - Formation : /akazi/category/formation/
 * - Communiqué : /akazi/category/communique/
 * 
 * Mode Furtif Strict :
 * - Rotation aléatoire d'User-Agents récents et d'en-têtes HTTP réalistes
 * - Délais variables avec jitter (1200ms - 2800ms)
 * - Traitement 100% séquentiel (pas de concurrence excessive)
 * - Gestion de retry exponentiel avec backoff
 * - Synchronisation webhook Google Sheets n8n / GWS Apps Script et persistance en base locale
 */

const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');
const { JobOffer, JobSource } = require('../models/hiremeAssociations');

// Base URL Esoko
const ESOKO_BASE_URL = 'https://www.esoko.bi';

// Webhooks de synchronisation
const N8N_SYNC_WEBHOOK = process.env.ESOKO_N8N_WEBHOOK || 'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-admin-sync';
const GWS_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec';

// Les 7 catégories officielles ESOKO
const ESOKO_CATEGORIES = [
  { slug: 'offre-d-emploi', label: "Offre d'emploi", contractType: 'emploi' },
  { slug: 'appel-d-offre', label: "Appel d'offre", contractType: 'appel-d-offre' },
  { slug: 'stage', label: 'Stage', contractType: 'stage' },
  { slug: 'consultance', label: 'Consultance', contractType: 'consultance' },
  { slug: 'bourse', label: 'Bourse', contractType: 'bourse' },
  { slug: 'formation', label: 'Formation', contractType: 'formation' },
  { slug: 'communique', label: 'Communiqué', contractType: 'communique' },
];

// Pool d'User-Agents récents (Windows & Mac) pour rotation furtive
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
];

/**
 * Génère des en-têtes HTTP réalistes avec rotation
 */
function getRandomHeaders() {
  const userAgent = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  return {
    'User-Agent': userAgent,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'gzip, deflate, br',
    'sec-ch-ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
    'Connection': 'close',
  };
}

/**
 * Pause asynchrone avec jitter aléatoire (par défaut 1200ms - 2800ms)
 */
function sleep(minMs = 1200, maxMs = 2800) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Requête HTTP avec gestion anti-blocage, retry exponentiel et fallback
 */
async function fetchWithRetry(url, options = {}, retries = 3, backoff = 3000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const headers = { ...getRandomHeaders(), ...(options.headers || {}) };
      const response = await axios.get(url, {
        ...options,
        headers,
        timeout: 15000,
        validateStatus: (status) => status >= 200 && status < 400,
      });
      return response;
    } catch (err) {
      const status = err.response?.status;
      const isRateLimit = status === 429 || status === 403;
      const isConnReset = err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' || err.message?.includes('socket hang up');

      console.warn(`[ESOKO_FETCH] Tentative ${attempt}/${retries} échouée pour ${url} (statut: ${status || err.code || err.message})`);

      if (attempt === retries) {
        throw err;
      }

      // En cas de rate limit ou erreur réseau, attendre de manière exponentielle
      const waitTime = isRateLimit ? (backoff * attempt * 2) : (backoff * attempt);
      console.log(`[ESOKO_FETCH] Attente de ${waitTime}ms avant retry...`);
      await new Promise((r) => setTimeout(r, waitTime));
    }
  }
}

/**
 * Calcul du hash de déduplication sha256
 */
function makeDedupeHash(offer) {
  const raw = [
    (offer.title || '').trim().toLowerCase(),
    (offer.organization || '').trim().toLowerCase(),
    offer.deadlineAt || '',
    offer.applyUrl || '',
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Convertit une date texte (ex: "18/12/2026" ou "18 décembre 2026 16:00") en Date JS
 */
function parseDateString(str) {
  if (!str) return null;
  const cleaned = String(str).trim();

  // Format DD/MM/YYYY
  const dmyMatch = cleaned.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const date = new Date(Date.UTC(year, month, day, 23, 59, 59));
    if (!isNaN(date.getTime())) return date;
  }

  // Format en français : ex "18 décembre 2026"
  const frenchMonths = {
    janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5,
    juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11, decembre: 11
  };
  const frMatch = cleaned.match(/(\d{1,2})\s+([a-zA-Z\u00C0-\u017F]+)\s+(\d{4})/i);
  if (frMatch) {
    const day = parseInt(frMatch[1], 10);
    const mStr = frMatch[2].toLowerCase();
    const year = parseInt(frMatch[3], 10);
    if (frenchMonths[mStr] !== undefined) {
      const date = new Date(Date.UTC(year, frenchMonths[mStr], day, 23, 59, 59));
      if (!isNaN(date.getTime())) return date;
    }
  }

  const parsed = new Date(cleaned);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Scrape la page de détail d'une offre ESOKO
 */
async function scrapeEsokoJobDetail(offerUrl, initialMeta = {}) {
  try {
    const fullUrl = offerUrl.startsWith('http') ? offerUrl : `${ESOKO_BASE_URL}${offerUrl}`;
    const response = await fetchWithRetry(fullUrl);
    const $ = cheerio.load(response.data);

    // Titre
    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const pageTitle = $('title').text().replace(/\|\s*esoko/i, '').trim();
    let title = ogTitle || pageTitle || initialMeta.title || 'Offre ESOKO';

    // Organisation & titre net
    let organization = initialMeta.organization || null;
    if (title.includes(':')) {
      const parts = title.split(':');
      if (!organization) organization = parts[0].trim();
      title = parts.slice(1).join(':').replace(/\|\s*esoko/i, '').trim();
    }

    // Catégorie réelle
    let realCategory = initialMeta.category || null;
    $('b, p, span, div').each((i, el) => {
      const text = $(el).text().trim();
      if (text.startsWith('Catégorie:')) {
        const cat = text.replace('Catégorie:', '').trim();
        if (cat) realCategory = cat;
      }
    });

    // Date limite (deadline)
    let deadlineAt = initialMeta.deadlineAt || null;
    $('b, p, span, div').each((i, el) => {
      const text = $(el).text().trim();
      if (text.startsWith('Délai:') || text.startsWith('Date limite:')) {
        const dStr = text.replace(/^(Délai:|Date limite:)/i, '').trim();
        const parsed = parseDateString(dStr);
        if (parsed) deadlineAt = parsed;
      }
    });

    // Image URL absolue
    let imageUrl = $('meta[property="og:image"]').attr('content') ||
                   $('meta[name="twitter:image"]').attr('content') ||
                   initialMeta.imageUrl || null;
    if (imageUrl && !imageUrl.startsWith('http')) {
      imageUrl = `${ESOKO_BASE_URL}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
    }

    // Description / Résumé
    const summary = $('meta[property="og:description"]').attr('content') ||
                    $('meta[name="description"]').attr('content') ||
                    initialMeta.summary || '';

    // Contenu intégral depuis #AllContent
    $('#AllContent style, #AllContent script').remove();
    let detailedContent = $('#AllContent').text().replace(/\s+/g, ' ').trim();
    if (!detailedContent || detailedContent.length < 50) {
      detailedContent = summary || title;
    }

    // Pièces jointes / PDF
    const attachments = [];
    $('a').each((i, el) => {
      const href = $(el).attr('href');
      if (href && (href.match(/\.(pdf|docx?|xlsx?|zip|rar)$/i) || href.includes('/vacancy_attachments/'))) {
        const attUrl = href.startsWith('http') ? href : `${ESOKO_BASE_URL}${href.startsWith('/') ? '' : '/'}${href}`;
        if (!attachments.includes(attUrl)) attachments.push(attUrl);
      }
    });

    return {
      externalId: `esoko-${crypto.createHash('md5').update(fullUrl).digest('hex').slice(0, 12)}`,
      sourceName: 'ESOKO',
      title,
      organization: organization || 'ESOKO Partner',
      realCategory: realCategory || initialMeta.category || "Offre d'emploi",
      category: (realCategory || initialMeta.category || 'emploi').toLowerCase(),
      contractType: initialMeta.contractType || 'CDD/CDI',
      description: summary || detailedContent.slice(0, 300),
      detailedContent,
      location: 'Burundi',
      country: 'Burundi',
      imageUrl,
      publishedAt: new Date().toISOString(),
      deadlineAt: deadlineAt ? deadlineAt.toISOString() : null,
      applyUrl: fullUrl,
      sourceUrl: fullUrl,
      attachments,
      rawPayload: {
        ogTitle,
        pageTitle,
        attachments,
        imageUrl,
        scrapedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error(`[ESOKO_DETAIL] Erreur sur ${offerUrl}:`, err.message);
    return null;
  }
}

/**
 * Parcourt les annonces d'une catégorie donnée avec pagination
 * @param {Object} categoryConfig 
 * @param {number} maxPages Nombre max de pages à inspecter (défaut: 5)
 * @param {number} maxOffers Nombre max d'offres à inspecter en détail
 */
async function scrapeCategory(categoryConfig, maxPages = 5, maxOffers = 30, globalSeenUrls = null) {
  const categorySlug = categoryConfig.slug;
  console.log(`\n======================================================`);
  console.log(`[ESOKO] Début collecte catégorie: "${categoryConfig.label}" (${categorySlug})`);
  console.log(`======================================================`);

  const categoryOffers = [];
  const seenUrls = new Set();
  let page = 1;

  while (page <= maxPages) {
    const pageUrl = `${ESOKO_BASE_URL}/akazi/category/${categorySlug}/?page=${page}`;
    console.log(`[ESOKO] Exploration ${pageUrl} (Page ${page})...`);

    try {
      const response = await fetchWithRetry(pageUrl);
      const $ = cheerio.load(response.data);
      const cards = $('.pro-1');

      if (cards.length === 0) {
        console.log(`[ESOKO] Aucune annonce (.pro-1) trouvée sur la page ${page}. Fin de la pagination.`);
        break;
      }

      console.log(`[ESOKO] ${cards.length} cartes trouvées sur la page ${page}`);
      const pageListMeta = [];

      cards.each((i, el) => {
        const card = $(el);
        const linkEl = card.find('a[href*="/akazi/job/"]').first();
        const href = linkEl.attr('href');
        if (!href) return;

        // Titre & Organisation sur la carte
        const titleText = card.find('div[style*="padding: 10px"] b a').first().text().trim();
        const orgText = card.find('div[style*="padding: 10px"] b a').eq(1).text().trim();
        const summaryText = card.find('div[style*="padding: 10px"] > a[style*="font-size: 14px"]').text().trim();

        // Date limite sur la carte
        let deadline = null;
        const deadlineText = card.text();
        const dMatch = deadlineText.match(/Date limite:\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4})/i);
        if (dMatch) {
          deadline = parseDateString(dMatch[1]);
        }

        // Image sur la carte
        let imgSrc = card.find('img').attr('src');
        if (imgSrc && !imgSrc.startsWith('http')) {
          imgSrc = `${ESOKO_BASE_URL}${imgSrc.startsWith('/') ? '' : '/'}${imgSrc}`;
        }

        pageListMeta.push({
          href,
          title: titleText,
          organization: orgText,
          summary: summaryText,
          deadlineAt: deadline,
          imageUrl: imgSrc,
          category: categoryConfig.label,
          contractType: categoryConfig.contractType,
        });
      });

      // Vérifier si cette page est un doublon exact de la précédente (cas où ?page=2 retourne la page 1)
      let newOffersOnPage = 0;
      for (const item of pageListMeta) {
        if (!seenUrls.has(item.href)) {
          seenUrls.add(item.href);
          newOffersOnPage++;
        }
      }

      if (newOffersOnPage === 0 && page > 1) {
        console.log(`[ESOKO] La page ${page} ne contient aucun nouveau lien (redirection/duplication). Arrêt pagination.`);
        break;
      }

      // Traiter les offres nouvelles de cette page en séquence stricte avec jitter
      for (const meta of pageListMeta) {
        if (globalSeenUrls && globalSeenUrls.has(meta.href)) continue;
        if (globalSeenUrls) globalSeenUrls.add(meta.href);
        if (categoryOffers.length >= maxOffers) {
          console.log(`[ESOKO] Quota max d'offres (${maxOffers}) atteint pour cette catégorie.`);
          return categoryOffers;
        }

        console.log(`[ESOKO] [${categoryOffers.length + 1}] Scraping détail: ${meta.href}`);
        await sleep(1200, 2500); // Politesse & Anti-détection

        const detail = await scrapeEsokoJobDetail(meta.href, meta);
        if (detail) {
          categoryOffers.push(detail);
        }
      }

      page++;
      // Petite pause entre les pages de liste
      await sleep(1500, 2800);
    } catch (err) {
      console.warn(`[ESOKO] Erreur lors de la récupération de la page ${page}:`, err.message);
      break;
    }
  }

  console.log(`[ESOKO] Fin catégorie "${categoryConfig.label}" : ${categoryOffers.length} annonces collectées.`);
  return categoryOffers;
}

/**
 * Synchronisation vers Google Sheets via Webhook n8n et Apps Script
 */
async function syncOfferToGoogleSheets(offer) {
  const payload = {
    action: 'sync_esoko_job',
    timestamp: new Date().toISOString(),
    source: 'ESOKO Akazi Scraper',
    data: {
      title: offer.title,
      organization: offer.organization,
      category: offer.realCategory || offer.category,
      contractType: offer.contractType,
      location: offer.location,
      country: offer.country,
      publishedAt: offer.publishedAt,
      deadlineAt: offer.deadlineAt,
      applyUrl: offer.applyUrl,
      imageUrl: offer.imageUrl,
      attachments: (offer.attachments || []).join(', '),
      description: (offer.description || '').slice(0, 1000),
      detailedContent: (offer.detailedContent || '').slice(0, 3000),
      dedupeHash: offer.dedupeHash,
    },
  };

  // 1. Envoi au webhook n8n
  try {
    await axios.post(N8N_SYNC_WEBHOOK, payload, {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });
    console.log(`[ESOKO_SYNC] Synchronisé vers n8n: "${offer.title.slice(0, 40)}..."`);
  } catch (err) {
    console.warn(`[ESOKO_SYNC] n8n webhook note:`, err.message);
  }

  // 2. Synchronisation directe Apps Script vers le classeur cible Opportunités Burundi
  try {
    const directSheetPayload = {
      secret: 'jarvis-gws-relay-2026',
      action: 'sheet.append',
      spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID || '1t9tP3MCTnGccDFa_BwKuOSWmUqDgWzEdxAv29SyUvu0',
      sheetName: 'OFFRES_EMPLOI',
      row: {
        'Titre': offer.title,
        'Organisation': offer.organization,
        'Catégorie': offer.realCategory || offer.category,
        'Date limite': offer.deadlineAt || '',
        'Date publication': offer.publishedAt || new Date().toISOString(),
        'Lien': offer.applyUrl,
        'Image': offer.imageUrl || '',
        'Pièces jointes': (offer.attachments || []).join(', '),
        'Description': (offer.description || '').slice(0, 500),
        'Contenu détaillé': (offer.detailedContent || '').slice(0, 1500),
        'Source': 'ESOKO'
      }
    };
    await axios.post(GWS_APPS_SCRIPT_URL, directSheetPayload, {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });
    console.log(`[ESOKO_SYNC] Synchronisé directement vers Google Sheets Apps Script.`);
  } catch (directErr) {
    console.warn(`[ESOKO_SYNC] Direct Apps Script note:`, directErr.message);
  }
}

/**
 * Enregistrement en base de données locale (Sequelize JobOffer) avec déduplication
 */
async function saveOfferToDatabase(offer) {
  const dedupeHash = makeDedupeHash(offer);
  offer.dedupeHash = dedupeHash;

  try {
    const existing = await JobOffer.findOne({ where: { dedupeHash } });
    if (existing) {
      return { offer: existing, isNew: false };
    }

    const created = await JobOffer.create({
      externalId: offer.externalId,
      sourceName: 'ESOKO',
      title: offer.title,
      organization: offer.organization,
      description: offer.description,
      location: offer.location || 'Burundi',
      country: 'Burundi',
      contractType: offer.contractType || 'emploi',
      category: offer.category || 'emploi',
      publishedAt: offer.publishedAt ? new Date(offer.publishedAt) : new Date(),
      deadlineAt: offer.deadlineAt ? new Date(offer.deadlineAt) : null,
      applyUrl: offer.applyUrl,
      dedupeHash,
      isActive: true,
      rawPayload: {
        realCategory: offer.realCategory,
        imageUrl: offer.imageUrl,
        attachments: offer.attachments,
        detailedContentSnippet: (offer.detailedContent || '').slice(0, 1000),
      },
    });

    return { offer: created, isNew: true };
  } catch (err) {
    if (String(err.message || '').includes('Unique') || String(err.message || '').includes('constraint')) {
      return { isNew: false };
    }
    console.error(`[ESOKO_DB] Erreur enregistrement ${offer.title}:`, err.message);
    return { error: err.message, isNew: false };
  }
}

/**
 * Fonction Principale : Scrape l'intégralité des 7 catégories ESOKO
 * @param {Object} options Options de test ou de limitation
 */
async function collectAllEsokoJobs(options = {}) {
  const started = Date.now();
  const maxPages = options.maxPages || 5;
  const maxOffersPerCategory = options.maxOffersPerCategory || 30;
  const categoriesToRun = options.categories || ESOKO_CATEGORIES;
  const globalSeenUrls = new Set();

  const summary = {
    source: 'ESOKO (Akazi)',
    categoriesScraped: 0,
    totalScraped: 0,
    totalCreated: 0,
    totalSkipped: 0,
    categoriesDetail: {},
  };

  console.log(`\n======================================================`);
  console.log(`🚀 [ESOKO COLLECT] Lancement de la collecte globale ESOKO`);
  console.log(`Catégories ciblées: ${categoriesToRun.length} | Max pages/catégorie: ${maxPages}`);
  console.log(`======================================================`);

  for (const cat of categoriesToRun) {
    try {
      const items = await scrapeCategory(cat, maxPages, maxOffersPerCategory, globalSeenUrls);
      summary.categoriesScraped++;

      let catCreated = 0;
      let catSkipped = 0;

      for (const item of items) {
        summary.totalScraped++;
        const dbResult = await saveOfferToDatabase(item);

        if (dbResult.isNew) {
          catCreated++;
          summary.totalCreated++;
          // Déclencher la synchronisation vers Google Sheets pour les nouvelles offres
          await syncOfferToGoogleSheets(item);
        } else {
          catSkipped++;
          summary.totalSkipped++;
        }
      }

      summary.categoriesDetail[cat.label] = {
        scraped: items.length,
        created: catCreated,
        skipped: catSkipped,
      };

      // Pause de sécurité entre les catégories
      await sleep(2000, 3500);
    } catch (catErr) {
      console.error(`[ESOKO] Échec sur la catégorie ${cat.label}:`, catErr.message);
      summary.categoriesDetail[cat.label] = { error: catErr.message };
    }
  }

  // Mettre à jour l'état de la source dans JobSource
  try {
    const [sourceRecord] = await JobSource.findOrCreate({
      where: { name: 'ESOKO' },
      defaults: {
        name: 'ESOKO',
        url: 'https://www.esoko.bi/akazi/',
        type: 'scrape',
        collectMethod: 'cheerio-crawler',
        isActive: true,
      },
    });
    sourceRecord.lastCollectedAt = new Date();
    sourceRecord.healthStatus = 'ok';
    sourceRecord.lastError = null;
    await sourceRecord.save();
  } catch (sErr) {
    console.warn('[ESOKO] Mise à jour JobSource note:', sErr.message);
  }

  summary.durationMs = Date.now() - started;
  console.log(`\n======================================================`);
  console.log(`✅ [ESOKO COLLECT] Collecte terminée avec succès en ${Math.round(summary.durationMs / 1000)}s`);
  console.log(`Résultats : ${summary.totalScraped} analysées, ${summary.totalCreated} nouvelles créées, ${summary.totalSkipped} déjà existantes`);
  console.log(`======================================================\n`);

  return summary;
}

module.exports = {
  collectAllEsokoJobs,
  scrapeCategory,
  scrapeEsokoJobDetail,
  saveOfferToDatabase,
  syncOfferToGoogleSheets,
  makeDedupeHash,
  ESOKO_CATEGORIES,
};
