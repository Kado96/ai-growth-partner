/**
 * akezaCollectService.js
 * Scraper profond niveau 2 pour akeza.net (portail emploi/opportunités burundais)
 * Pattern : même architecture qu'esokoCollectService.js
 *   1. Lister les articles/offres sur les pages catégories → URLs individuelles
 *   2. Visiter chaque URL pour extraire les détails complets (description, deadline, etc.)
 * Mode furtif : rotation User-Agents, jitter 1000-2500ms, retries exponentiels
 */

const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');
const { JobOffer, JobSource } = require('../models/hiremeAssociations');
const { syncSingleOfferToGoogleSheets } = require('./googleSheetsSyncService');

// ─── Configuration ─────────────────────────────────────────────────────────
const BASE_URL = 'https://akeza.net';
const SOURCE_NAME = 'Akeza';

// Catégories réelles akeza.net (WordPress/JNews) — confirmées par analyse HTML
// Seules les URLs /economie/emploi-formation/ répondent sans 404
const LISTING_URLS = [
  `${BASE_URL}/category/economie/emploi-formation/`,
  `${BASE_URL}/category/economie/emploi-formation/page/2/`,
  `${BASE_URL}/category/economie/emploi-formation/page/3/`,
  `${BASE_URL}/category/emplois/`,
  `${BASE_URL}/category/appels-offres/`,
];

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:109.0) Gecko/20100101 Firefox/120.0',
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function jitter(min = 1000, max = 2500) {
  return new Promise((r) => setTimeout(r, Math.floor(Math.random() * (max - min) + min)));
}

function makeHash(str) {
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 32);
}

async function fetchWithRetry(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { data } = await axios.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': randomUA(),
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
          Referer: BASE_URL,
        },
        maxRedirects: 5,
      });
      return data;
    } catch (err) {
      if (attempt === retries) throw err;
      const delay = 2000 * attempt + Math.random() * 1000;
      console.warn(`[Akeza] Retry ${attempt}/${retries} for ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

// Détecter si un article est pertinent (emploi / opportunité)
function isJobRelated(title = '', content = '') {
  const blob = (title + ' ' + content).toLowerCase();
  const keywords = [
    'emploi', 'recrutement', 'offre d\'emploi', 'stage', 'opportunité',
    'poste', 'consultant', 'candidature', 'appel à candidature', 'bourse',
    'formation', 'appel d\'offre', 'avis de recrutement', 'chef de projet',
    'coordinateur', 'directeur', 'ingénieur', 'technicien', 'assistant',
    'responsable', 'chargé', 'analyste', 'expert', 'conseiller',
  ];
  return keywords.some((kw) => blob.includes(kw));
}

// ─── Niveau 1 : lister les URLs d'offres ─────────────────────────────────
async function scrapeAkezaListing(pageUrl) {
  const urls = [];
  try {
    const html = await fetchWithRetry(pageUrl);
    const $ = cheerio.load(html);

    // WordPress standard : article h2.entry-title a ou .post-title a
    $('article h2 a, article h1 a, h2.entry-title a, .entry-title a, .post-title a').each((_, el) => {
      const href = $(el).attr('href');
      const text = $(el).text().trim();
      if (href && href.includes('akeza.net') && isJobRelated(text)) {
        if (!urls.includes(href)) urls.push(href);
      }
    });

    // Fallback : tous les liens d'articles dans la zone principale
    if (urls.length === 0) {
      $('main a[href*="akeza.net"], #content a[href*="akeza.net"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (
          href &&
          !href.match(/(category|tag|page|login|author|feed|comment)/i) &&
          isJobRelated(text)
        ) {
          if (!urls.includes(href)) urls.push(href);
        }
      });
    }

    console.log(`[Akeza] Listing ${pageUrl} → ${urls.length} articles pertinents`);
  } catch (err) {
    console.warn(`[Akeza] Listing error ${pageUrl}: ${err.message}`);
  }
  return urls;
}

// ─── Niveau 2 : extraire les détails d'un article/offre ─────────────────
async function scrapeAkezaDetail(articleUrl) {
  try {
    const html = await fetchWithRetry(articleUrl);
    const $ = cheerio.load(html);

    // Titre
    const title =
      $('h1.entry-title, h1.post-title, h1').first().text().trim() ||
      $('meta[property="og:title"]').attr('content') ||
      '';

    if (!title || !isJobRelated(title)) return null;

    // Contenu complet de l'article
    const contentEl = $('.entry-content, .post-content, article .content, main .entry-content');
    const fullText = contentEl.text().trim();
    const description = fullText.slice(0, 5000);

    // Organisation : chercher dans le texte des patterns courants
    let organization = 'Akeza Burundi';
    const orgPatterns = [
      /(?:recrute|recherche|cherche|offre d['']emploi)\s*[:–-]?\s*([A-Z][^.\n]{3,50})/i,
      /(?:organisation|société|entreprise|ONG|institution)\s*[:]\s*([A-Z][^.\n]{3,50})/i,
      /([A-Z][A-Z0-9\s]{2,30}(?:ASBL|NGO|ONG|SA|SARL|SAS|SRL))/,
    ];
    for (const pat of orgPatterns) {
      const m = fullText.match(pat);
      if (m) { organization = m[1].trim(); break; }
    }

    // Deadline : chercher patterns de date
    let deadlineAt = null;
    const deadlinePatterns = [
      /(?:date limite|deadline|clôture|postuler avant|avant le|au plus tard le)\s*[:.\s]*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
      /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})/,
      /(\d{4}-\d{2}-\d{2})/,
    ];
    for (const pat of deadlinePatterns) {
      const m = fullText.match(pat);
      if (m) {
        try {
          // Convertir DD/MM/YYYY → YYYY-MM-DD
          const parts = m[1].split(/[\/\-]/);
          if (parts.length === 3) {
            if (parts[2].length === 4) {
              deadlineAt = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
            } else if (parts[0].length === 4) {
              deadlineAt = m[1];
            }
          }
        } catch {}
        break;
      }
    }

    // Localisation
    let location = 'Burundi';
    const locationPatterns = [
      /(?:lieu|localisation|ville|location)\s*[:]\s*([^\n.]{3,50})/i,
      /(Bujumbura|Gitega|Ngozi|Bururi|Muyinga|Kayanza|Makamba|Rutana)/i,
    ];
    for (const pat of locationPatterns) {
      const m = fullText.match(pat);
      if (m) { location = m[1].trim(); break; }
    }

    // Type de contrat
    let contractType = null;
    if (/stage/i.test(fullText)) contractType = 'stage';
    else if (/bourse/i.test(fullText)) contractType = 'bourse';
    else if (/consultant/i.test(fullText)) contractType = 'consultance';
    else if (/CDI/i.test(fullText)) contractType = 'CDI';
    else if (/CDD/i.test(fullText)) contractType = 'CDD';
    else if (/volontaire|bénévole/i.test(fullText)) contractType = 'volontariat';
    else contractType = 'emploi';

    // Catégorie
    let category = 'emploi';
    const catEl = $('a[rel="category tag"], .cat-links a, .post-categories a').first().text().trim();
    if (catEl) {
      category = catEl.toLowerCase().replace(/[^a-zàâäéèêëîïôùûüç\s\-]/gi, '').trim();
    } else if (/bourse/i.test(title)) category = 'bourse';
    else if (/stage/i.test(title)) category = 'stage';
    else if (/formation/i.test(title)) category = 'formation';
    else if (/appel d'offre/i.test(title)) category = 'appel d\'offres';

    // Date de publication (pour tri)
    const pubDate = $('time[datetime]').first().attr('datetime') || null;

    // URL de candidature (chercher lien "Postuler" ou "Candidater")
    let applyUrl = articleUrl;
    $('a[href]').each((_, el) => {
      const text = $(el).text().trim().toLowerCase();
      const href = $(el).attr('href') || '';
      if (['postuler', 'candidater', 'apply', 'soumettre', 'envoyer cv'].some((kw) => text.includes(kw))) {
        applyUrl = href.startsWith('http') ? href : `${BASE_URL}${href}`;
        return false; // break
      }
    });

    // Qualification : extraire section profil/qualifications si présente
    let qualification = '';
    const qualMatch = fullText.match(/(?:profil|qualifications?|exigences?|requis|compétences?)\s*[:\n]([\s\S]{50,1500}?)(?:\n\n|\d\.|•|[A-Z][A-Z])/i);
    if (qualMatch) qualification = qualMatch[1].trim().slice(0, 2000);

    if (!title || title.length < 5) return null;

    // Hash de déduplication
    const hashInput = `${title}|${organization}|${deadlineAt || ''}|${applyUrl}`;
    const dedupeHash = makeHash(hashInput);

    return {
      externalId: `akeza-${dedupeHash}`,
      sourceName: SOURCE_NAME,
      title,
      organization,
      description,
      qualifications: qualification || null,
      location,
      country: 'Burundi',
      contractType,
      category,
      deadlineAt,
      applyUrl,
      dedupeHash,
      isActive: true,
      publishedAt: pubDate ? new Date(pubDate) : new Date(),
    };
  } catch (err) {
    console.warn(`[Akeza] Detail error ${articleUrl}: ${err.message}`);
    return null;
  }
}

// ─── Collecteur principal ────────────────────────────────────────────────
async function collectAllAkezaJobs({ maxOffers = 60 } = {}) {
  console.log(`[Akeza] Démarrage collecte profonde niveau 2...`);

  // Enregistrer la source
  const [source] = await JobSource.findOrCreate({
    where: { name: SOURCE_NAME },
    defaults: { type: 'scraper', isActive: true },
  });

  // Phase 1 : collecter toutes les URLs d'offres
  const allUrls = new Set();
  for (const listUrl of LISTING_URLS) {
    const urls = await scrapeAkezaListing(listUrl);
    urls.forEach((u) => allUrls.add(u));
    if (allUrls.size >= maxOffers * 2) break;
    await jitter(1500, 3000);
  }

  console.log(`[Akeza] ${allUrls.size} URLs d'offres identifiées`);

  // Phase 2 : scraper chaque offre en détail
  let savedCount = 0;
  let skippedCount = 0;
  const urlList = [...allUrls].slice(0, maxOffers);

  for (const url of urlList) {
    const offer = await scrapeAkezaDetail(url);
    await jitter(1200, 2500);

    if (!offer) {
      skippedCount++;
      continue;
    }

    try {
      const [savedInstance, created] = await JobOffer.findOrCreate({
        where: { dedupeHash: offer.dedupeHash },
        defaults: offer,
      });
      if (created) {
        savedCount++;
        console.log(`[Akeza] ✅ Nouvelle offre: "${offer.title}" (${offer.organization})`);
        try {
          await syncSingleOfferToGoogleSheets(savedInstance);
        } catch (syncErr) {
          console.warn('[Akeza] Erreur sync Google Sheets:', syncErr.message);
        }
      } else {
        skippedCount++;
      }
    } catch (err) {
      console.warn(`[Akeza] Upsert error: ${err.message}`);
      skippedCount++;
    }
  }

  // Mise à jour du timestamp source
  await source.update({ lastRunAt: new Date(), lastRunSuccess: true });

  const result = {
    source: SOURCE_NAME,
    urlsFound: allUrls.size,
    processed: urlList.length,
    savedCount,
    skippedCount,
  };
  console.log(`[Akeza] Collecte terminée:`, result);
  return result;
}

module.exports = { collectAllAkezaJobs, scrapeAkezaDetail, scrapeAkezaListing };
