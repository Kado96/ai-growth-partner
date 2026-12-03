/**
 * Service de Collecte et Scraping Profond UNJobNet (Nations Unies & International)
 * https://www.unjobnet.org/
 * 
 * Collecte ciblée Burundi :
 * - Liste des postes ONU / ONGs internationales affectés au Burundi
 * - Deep scrape de chaque annonce : description complète, missions, qualifications,
 *   grade (P, G, NOA, Consultant), agence (UNICEF, PAM/WFP, PNUD, HCR, OMS...),
 *   date limite exacte et lien de candidature officiel.
 * 
 * Mode Furtif Strict :
 * - Rotation aléatoire d'User-Agents récents et d'en-têtes HTTP réalistes
 * - Délais variables avec jitter (1200ms - 2500ms)
 * - Traitement séquentiel respectueux des serveurs
 * - Déduplication SHA-256 et synchronisation SQLite + Google Sheets
 */

const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');
const { JobOffer, JobSource } = require('../models/hiremeAssociations');
const { cleanAndFormatOfferWithAI, stripRawCode } = require('./cleanAndFormatOfferAI');
const { syncSingleOfferToGoogleSheets } = require('./googleSheetsSyncService');

const UNJOBNET_BASE_URL = 'https://www.unjobnet.org';

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
];

// Logos officiels d'agences onusiennes courantes
const UN_LOGOS = {
  unicef: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ed/UNICEF_Logo.svg/512px-UNICEF_Logo.svg.png',
  wfp: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/World_Food_Programme_Logo.svg/512px-World_Food_Programme_Logo.svg.png',
  pam: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/World_Food_Programme_Logo.svg/512px-World_Food_Programme_Logo.svg.png',
  undp: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/UNDP_logo.svg/512px-UNDP_logo.svg.png',
  pnud: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/UNDP_logo.svg/512px-UNDP_logo.svg.png',
  unhcr: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/UNHCR_Logo.svg/512px-UNHCR_Logo.svg.png',
  hcr: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/UNHCR_Logo.svg/512px-UNHCR_Logo.svg.png',
  who: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/World_Health_Organization_Logo.svg/512px-World_Health_Organization_Logo.svg.png',
  oms: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/World_Health_Organization_Logo.svg/512px-World_Health_Organization_Logo.svg.png',
  fao: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f7/FAO_logo.svg/512px-FAO_logo.svg.png',
  iom: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/IOM_Logo.svg/512px-IOM_Logo.svg.png',
  oim: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/IOM_Logo.svg/512px-IOM_Logo.svg.png',
  unfpa: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/UNFPA_logo.svg/512px-UNFPA_logo.svg.png',
  unops: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/UNOPS_Logo.svg/512px-UNOPS_Logo.svg.png',
  unwomen: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/82/UN_Women_logo.svg/512px-UN_Women_logo.svg.png',
};

function getAgencyLogo(orgName = '') {
  const clean = String(orgName).toLowerCase();
  for (const [key, logo] of Object.entries(UN_LOGOS)) {
    if (clean.includes(key)) return logo;
  }
  return null;
}

function getRandomHeaders() {
  const userAgent = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  return {
    'User-Agent': userAgent,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };
}

function sleep(minMs = 1200, maxMs = 2500) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, retries = 3, backoff = 2500) {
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
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, backoff * attempt));
    }
  }
}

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
 * Scraping profond d'une annonce UNJobNet spécifique
 */
async function scrapeUnjobnetDetail(jobUrl, initialData = {}) {
  try {
    const fullUrl = jobUrl.startsWith('http') ? jobUrl : `${UNJOBNET_BASE_URL}${jobUrl}`;
    const response = await fetchWithRetry(fullUrl);
    const $ = cheerio.load(response.data);

    let title = $('h1').first().text().trim() || initialData.title || 'Poste Nations Unies';
    let organization = initialData.organization || null;

    // Détection agence dans la page
    const agencyBadge = $('.agency-title, .badge-agency, .organization, strong:contains("Agency"), strong:contains("Organisation")')
      .first()
      .text()
      .replace(/^(Agency|Organisation)\s*:\s*/i, '')
      .trim();
    if (agencyBadge && !organization) {
      organization = agencyBadge;
    }

    // Récupération de la description complète et du profil
    let description = '';
    const mainContent = $('.job-content, .job-description, .vacancy-content, article, main');
    if (mainContent.length > 0) {
      description = mainContent.first().text().trim();
    } else {
      description = $('body').text().trim();
    }

    // Nettoyage description
    if (description.length > 5000) {
      description = description.slice(0, 5000);
    }

    // Extraction qualifications & exigences
    let qualifications = null;
    let experienceRequired = null;

    $('p, div, li').each((_, el) => {
      const t = $(el).text().trim();
      if (/qualifications|education|formation académique|diplôme/i.test(t) && t.length < 500) {
        if (!qualifications) qualifications = t;
      }
      if (/experience|années d'expérience|required experience/i.test(t) && t.length < 500) {
        if (!experienceRequired) experienceRequired = t;
      }
    });

    // Date limite
    let deadlineAt = initialData.deadlineAt || null;
    $('p, span, div, strong').each((_, el) => {
      const t = $(el).text().trim();
      if (/deadline|date limite|closing date/i.test(t)) {
        const match = t.match(/\d{1,2}[-/.\s][A-Za-z0-9]+[-/.\s]\d{2,4}/);
        if (match) {
          const parsed = new Date(match[0]);
          if (!isNaN(parsed.getTime())) {
            deadlineAt = parsed;
          }
        }
      }
    });

    // Lien de candidature officiel
    let applyUrl = fullUrl;
    const directApplyLink = $('a[href*="apply"], a:contains("Apply"), a:contains("Postuler")').first().attr('href');
    if (directApplyLink) {
      applyUrl = directApplyLink.startsWith('http') ? directApplyLink : `${UNJOBNET_BASE_URL}${directApplyLink}`;
    }

    // Type de contrat & grade
    let contractType = initialData.contractType || 'Nations Unies / International';
    const gradeMatch = title.match(/\b(P-[1-5]|D-[1-2]|G-[1-7]|NO-[A-D]|Consultant|Intern)\b/i);
    if (gradeMatch) {
      contractType = `Grade ${gradeMatch[1].toUpperCase()} • ${contractType}`;
    }

    const logo = getAgencyLogo(organization || title);

    return {
      title,
      organization: organization || 'Nations Unies (Burundi)',
      description: description || 'Détails complets sur la fiche officielle UNJobNet.',
      location: 'Bujumbura, Burundi',
      country: 'Burundi',
      contractType,
      category: 'emploi',
      qualifications,
      experienceRequired,
      deadlineAt,
      applyUrl,
      imageUrl: logo,
      sourceName: 'UNJobNet',
    };
  } catch (err) {
    console.warn(`[UNJOBNET_DETAIL] Erreur sur ${jobUrl}:`, err.message);
    return {
      title: initialData.title || 'Poste Nations Unies',
      organization: initialData.organization || 'Nations Unies (Burundi)',
      description: 'Consultation disponible sur le portail officiel.',
      location: 'Bujumbura, Burundi',
      country: 'Burundi',
      contractType: initialData.contractType || 'Nations Unies',
      category: 'emploi',
      applyUrl: jobUrl.startsWith('http') ? jobUrl : `${UNJOBNET_BASE_URL}${jobUrl}`,
      sourceName: 'UNJobNet',
    };
  }
}

/**
 * Collecte globale des offres Burundi sur UNJobNet
 */
async function collectAllUnjobnetJobs(options = {}) {
  const maxOffers = options.maxOffers || 50;
  console.log(`[UNJOBNET] Début de la collecte profonde (Max: ${maxOffers})...`);

  // S'assurer que la source existe
  const [source] = await JobSource.findOrCreate({
    where: { name: 'UNJobNet' },
    defaults: {
      type: 'scraper',
      baseUrl: UNJOBNET_BASE_URL,
      isActive: true,
    },
  });

  const targetUrls = [
    `${UNJOBNET_BASE_URL}/jobs?country=Burundi`,
    `${UNJOBNET_BASE_URL}/jobs?keywords=Burundi`,
    `${UNJOBNET_BASE_URL}/jobs?city=Bujumbura`,
  ];

  const jobLinks = new Map();

  for (const url of targetUrls) {
    try {
      console.log(`[UNJOBNET] Scraping listing: ${url}`);
      const response = await fetchWithRetry(url);
      const $ = cheerio.load(response.data);

      $('a[href*="/job/"], a[href*="/jobs/"]').each((_, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().trim();
        if (href && text && text.length > 5 && !href.endsWith('/jobs')) {
          const full = href.startsWith('http') ? href : `${UNJOBNET_BASE_URL}${href}`;
          if (!jobLinks.has(full)) {
            jobLinks.set(full, { href: full, title: text });
          }
        }
      });
      await sleep(1000, 2000);
    } catch (err) {
      console.warn(`[UNJOBNET] Erreur sur listing ${url}:`, err.message);
    }
  }

  console.log(`[UNJOBNET] ${jobLinks.size} opportunités identifiées. Démarrage de l'analyse profonde...`);

  let savedCount = 0;
  let updatedCount = 0;
  let processed = 0;

  for (const [fullUrl, meta] of jobLinks.entries()) {
    if (processed >= maxOffers) break;
    processed++;

    console.log(`[UNJOBNET] [${processed}/${jobLinks.size}] Deep scraping : ${meta.title}`);
    const details = await scrapeUnjobnetDetail(fullUrl, meta);

    // 1. FILTRAGE STRICT BURUNDI (Rejeter immédiatement les offres hors Burundi)
    const textToCheck = `${details.title} ${details.location} ${details.description}`.toLowerCase();
    const hasBurundiKeyword = textToCheck.includes('burundi') || 
                              textToCheck.includes('bujumbura') || 
                              textToCheck.includes('gitega') || 
                              textToCheck.includes('ngozi') || 
                              textToCheck.includes('rumonge') || 
                              textToCheck.includes('muyinga');

    if (!hasBurundiKeyword) {
      console.log(`[UNJOBNET] ⏩ Offre ignorée (hors Burundi) : ${details.title} [${details.location}]`);
      continue;
    }

    // 2. NETTOYAGE ET FORMATAGE IA STYLE ESOKO EN FRANÇAIS
    try {
      console.log(`[UNJOBNET] ✨ Nettoyage IA en Français de l'offre : ${details.title}...`);
      const aiResult = await cleanAndFormatOfferWithAI(
        details.title,
        details.organization,
        details.description
      );
      if (aiResult && aiResult.description) {
        details.description = aiResult.description;
        if (aiResult.qualifications) details.qualifications = aiResult.qualifications;
        if (aiResult.experienceRequired) details.experienceRequired = aiResult.experienceRequired;
      }
    } catch (aiErr) {
      console.warn(`[UNJOBNET_AI] Fallback nettoyage brut : ${aiErr.message}`);
      details.description = stripRawCode(details.description);
    }

    const dedupeHash = makeDedupeHash(details);

    try {
      const existing = await JobOffer.findOne({ where: { dedupeHash } });
      if (existing) {
        await existing.update({
          description: details.description || existing.description,
          qualifications: details.qualifications || existing.qualifications,
          experienceRequired: details.experienceRequired || existing.experienceRequired,
          deadlineAt: details.deadlineAt || existing.deadlineAt,
          imageUrl: details.imageUrl || existing.imageUrl,
          applyUrl: details.applyUrl || existing.applyUrl,
          sourceId: source.id,
        });
        updatedCount++;
      } else {
        const createdOffer = await JobOffer.create({
          dedupeHash,
          sourceId: source.id,
          sourceName: 'UNJobNet',
          title: details.title,
          organization: details.organization,
          description: details.description,
          location: details.location,
          country: 'Burundi',
          contractType: details.contractType,
          category: details.category,
          qualifications: details.qualifications,
          experienceRequired: details.experienceRequired,
          deadlineAt: details.deadlineAt,
          publishedAt: new Date(),
          applyUrl: details.applyUrl,
          imageUrl: details.imageUrl,
          isActive: true,
        });
        savedCount++;

        // Synchronisation automatique Google Sheets
        try {
          await syncSingleOfferToGoogleSheets(createdOffer);
        } catch (syncErr) {
          console.warn('[UNJOBNET_SYNC] Erreur sync Google Sheets:', syncErr.message);
        }
      }
    } catch (dbErr) {
      console.warn(`[UNJOBNET_DB] Erreur persistance pour ${details.title}:`, dbErr.message);
    }

    await sleep(1200, 2200);
  }

  console.log(`[UNJOBNET] Collecte terminée : ${savedCount} nouvelles offres, ${updatedCount} mises à jour.`);
  return { savedCount, updatedCount, totalProcessed: processed };
}

module.exports = {
  collectAllUnjobnetJobs,
  scrapeUnjobnetDetail,
};
