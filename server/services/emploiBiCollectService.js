/**
 * emploiBiCollectService.js
 * Collecteur d'offres Emploi.bi via API AfricaWork (réseau panafricain)
 *
 * emploi.bi est alimenté par AfricaWork (africawork.com) — réseau 37 pays.
 * Stratégie : utiliser l'API JSON officielle d'AfricaWork avec filtre Burundi.
 * Fallback : flux RSS Drupal du site si API indisponible.
 *
 * Mode furtif : rotation User-Agents, jitter, retries exponentiels.
 */

const axios = require('axios');
const crypto = require('crypto');
const { JobOffer, JobSource } = require('../models/hiremeAssociations');
const { syncSingleOfferToGoogleSheets } = require('./googleSheetsSyncService');

// ─── Configuration ─────────────────────────────────────────────────────────
const SOURCE_NAME = 'Emploi.bi';
const BASE_URL = 'https://www.emploi.bi';

// API AfricaWork (réseau qui alimente emploi.bi)
// country_id=14 = Burundi dans la base AfricaWork
const AFRICAWORK_API = 'https://www.africawork.com';

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function jitter(min = 1200, max = 2800) {
  return new Promise((r) => setTimeout(r, Math.floor(Math.random() * (max - min) + min)));
}

function makeHash(str) {
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 32);
}

// ─── Collecte via API AfricaWork JSON ────────────────────────────────────
async function fetchAfricaWorkBurundi({ page = 1, limit = 20 } = {}) {
  const offers = [];
  try {
    // Endpoints connus d'AfricaWork
    const endpoints = [
      `${AFRICAWORK_API}/api/job-offer/search?country_id=14&lang=fr&limit=${limit}&page=${page}`,
      `${AFRICAWORK_API}/en/job-offer/search?country=burundi&format=json&limit=${limit}&page=${page}`,
      `${BASE_URL}/api/v1/jobs?country=burundi&per_page=${limit}&page=${page}`,
    ];

    for (const endpoint of endpoints) {
      try {
        const { data } = await axios.get(endpoint, {
          timeout: 12000,
          headers: {
            'User-Agent': randomUA(),
            Accept: 'application/json',
            'Accept-Language': 'fr-FR,fr;q=0.9',
            Referer: `${BASE_URL}/recherche-jobs-burundi`,
          },
        });

        // Parser la réponse JSON selon le format retourné
        const items = data?.data || data?.jobs || data?.results || data?.items || [];
        if (Array.isArray(items) && items.length > 0) {
          console.log(`[EmploiBi] API ${endpoint} → ${items.length} offres`);
          return items;
        }
      } catch (e) {
        console.warn(`[EmploiBi] API endpoint failed: ${endpoint}: ${e.message}`);
      }
    }
  } catch (err) {
    console.warn(`[EmploiBi] fetchAfricaWorkBurundi error: ${err.message}`);
  }
  return offers;
}

// ─── Fallback : flux RSS Drupal emploi.bi ────────────────────────────────
async function fetchEmploiBiRss() {
  const collected = [];
  const rssUrls = [
    `${BASE_URL}/rss.xml`,
    `${BASE_URL}/jobs/rss.xml`,
    `${BASE_URL}/offres/feed`,
  ];

  for (const rssUrl of rssUrls) {
    try {
      const { data: xml } = await axios.get(rssUrl, {
        timeout: 10000,
        headers: {
          'User-Agent': randomUA(),
          Accept: 'application/rss+xml,application/xml,text/xml',
        },
      });

      // Parser RSS basique avec regex
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      let match;
      while ((match = itemRegex.exec(xml)) !== null) {
        const content = match[1];
        const title = (content.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/i) ||
          content.match(/<title>(.*?)<\/title>/i) || [])[1] || '';
        const link = (content.match(/<link>(.*?)<\/link>/i) ||
          content.match(/<guid>(.*?)<\/guid>/i) || [])[1] || '';
        const description = (content.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/i) ||
          content.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || '';
        const pubDate = (content.match(/<pubDate>(.*?)<\/pubDate>/i) || [])[1] || null;

        if (!title || title.length < 5) continue;

        const hashInput = `${title}|emploi.bi|${link}`;
        const dedupeHash = makeHash(hashInput);

        collected.push({
          externalId: `emploibi-rss-${dedupeHash}`,
          sourceName: SOURCE_NAME,
          title: title.trim(),
          organization: 'Emploi.bi',
          description: description.replace(/<[^>]+>/g, ' ').trim().slice(0, 3000),
          location: 'Burundi',
          country: 'Burundi',
          contractType: null,
          category: 'emploi',
          deadlineAt: null,
          applyUrl: link.trim() || BASE_URL,
          dedupeHash,
          isActive: true,
          publishedAt: pubDate ? new Date(pubDate) : null,
        });
      }

      if (collected.length > 0) {
        console.log(`[EmploiBi] RSS ${rssUrl} → ${collected.length} offres`);
        break;
      }
    } catch (err) {
      console.warn(`[EmploiBi] RSS ${rssUrl} failed: ${err.message}`);
    }
  }

  return collected;
}

// ─── Collecteur principal ────────────────────────────────────────────────
async function collectAllEmploiBiJobs({ maxOffers = 50 } = {}) {
  console.log(`[EmploiBi] Démarrage collecte...`);

  // Enregistrer la source
  const [source] = await JobSource.findOrCreate({
    where: { name: SOURCE_NAME },
    defaults: { type: 'api', isActive: true },
  });

  let allOffers = [];

  // Tentative 1 : API AfricaWork
  const apiOffers = await fetchAfricaWorkBurundi({ page: 1, limit: 25 });
  if (apiOffers.length > 0) {
    // Mapper le format API → format JobOffer
    for (const item of apiOffers.slice(0, maxOffers)) {
      const title = item.title || item.name || item.job_title || '';
      const organization = item.company || item.organization || item.employer || 'Emploi.bi';
      const description = item.description || item.body || item.content || '';
      const location = item.location || item.city || item.place || 'Burundi';
      const contractType = item.contract_type || item.type || null;
      const category = item.function || item.sector || item.category || 'emploi';
      const deadlineAt = item.closing_date || item.deadline || item.expire_date || null;
      const applyUrl = item.url || item.apply_url || item.link || `${BASE_URL}/offre/${item.id}`;

      if (!title) continue;

      const hashInput = `${title}|${organization}|${deadlineAt || ''}|${applyUrl}`;
      const dedupeHash = makeHash(hashInput);

      allOffers.push({
        externalId: `emploibi-api-${item.id || dedupeHash}`,
        sourceName: SOURCE_NAME,
        title: title.trim(),
        organization: organization.trim(),
        description: String(description).slice(0, 5000),
        location,
        country: 'Burundi',
        contractType,
        category,
        deadlineAt,
        applyUrl,
        dedupeHash,
        isActive: true,
      });
    }
  }

  // Tentative 2 (fallback) : RSS
  if (allOffers.length === 0) {
    console.log(`[EmploiBi] API indisponible → fallback RSS`);
    await jitter(1000, 2000);
    const rssOffers = await fetchEmploiBiRss();
    allOffers = rssOffers.slice(0, maxOffers);
  }

  // Persistence en base
  let savedCount = 0;
  let skippedCount = 0;

  for (const offer of allOffers) {
    try {
      const [savedInstance, created] = await JobOffer.findOrCreate({
        where: { dedupeHash: offer.dedupeHash },
        defaults: offer,
      });
      if (created) {
        savedCount++;
        console.log(`[EmploiBi] ✅ Nouvelle offre: "${offer.title}" (${offer.organization})`);
        try {
          await syncSingleOfferToGoogleSheets(savedInstance);
        } catch (syncErr) {
          console.warn('[EmploiBi] Erreur sync Google Sheets:', syncErr.message);
        }
      } else {
        skippedCount++;
      }
    } catch (err) {
      console.warn(`[EmploiBi] Upsert error: ${err.message}`);
      skippedCount++;
    }
  }

  await source.update({ lastRunAt: new Date(), lastRunSuccess: true });

  const result = {
    source: SOURCE_NAME,
    apiFound: apiOffers.length,
    processed: allOffers.length,
    savedCount,
    skippedCount,
  };
  console.log(`[EmploiBi] Collecte terminée:`, result);
  return result;
}

module.exports = { collectAllEmploiBiJobs, fetchEmploiBiRss };
