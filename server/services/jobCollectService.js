/**
 * Collecte d'offres Burundi (ReliefWeb + offres démo si vide).
 * Déduplication via dedupeHash.
 */
const crypto = require('crypto');
const axios = require('axios');
const { JobOffer, JobSource } = require('../models/hiremeAssociations');
const { collectAllEsokoJobs } = require('./esokoCollectService');
const { collectAllUnjobnetJobs } = require('./unjobnetCollectService');
const { collectAllEmploiBiJobs } = require('./emploiBiCollectService');
const { collectAllAkezaJobs } = require('./akezaCollectService');
const { cleanExpiredOffers } = require('./cleanExpiredOffersService');
const { syncSingleOfferToGoogleSheets } = require('./googleSheetsSyncService');

const EXCLUDED_OFFER_SOURCES = new Set(['UN/ONG Burundi', 'UNJobNet', 'Impactpool', 'UN Careers']);

function makeDedupeHash(offer) {
  const raw = [
    (offer.title || '').trim().toLowerCase(),
    (offer.organization || '').trim().toLowerCase(),
    offer.deadlineAt || '',
    offer.applyUrl || '',
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function looksBurundi(blob) {
  const t = String(blob || '').toLowerCase();
  return (
    t.includes('burundi') ||
    t.includes('bujumbura') ||
    t.includes('gitega') ||
    t.includes('ngozi') ||
    t.includes('rumonge') ||
    t.includes('kayanza')
  );
}

async function fetchReliefWebJobs() {
  const collected = [];
  const seen = new Set();

  // API ReliefWeb actuellement en 410 Gone — désactivable
  if (process.env.HIREME_SKIP_RELIEFWEB === '1') {
    console.log('[JOB_COLLECT] ReliefWeb ignoré (HIREME_SKIP_RELIEFWEB=1)');
    return collected;
  }

  // API ReliefWeb officielle : POST /v1/jobs
  const payloads = [
    {
      appname: 'opportunites-burundi-kora',
      limit: 50,
      profile: 'list',
      query: { value: 'Burundi', operator: 'AND' },
      filter: {
        operator: 'AND',
        conditions: [{ field: 'country', value: 'Burundi' }],
      },
    },
    {
      appname: 'opportunites-burundi-kora',
      limit: 40,
      profile: 'list',
      query: { value: 'Bujumbura OR Burundi', operator: 'OR' },
    },
  ];

  for (const body of payloads) {
    try {
      const { data } = await axios.post('https://api.reliefweb.int/v1/jobs', body, {
        timeout: 8000,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        validateStatus: (s) => s >= 200 && s < 300,
      });
      const rows = data?.data || [];
      console.log(`[JOB_COLLECT] ReliefWeb POST → ${rows.length} rows (total ${data?.totalCount ?? '?'})`);

      for (const row of rows) {
        const f = row.fields || {};
        const title = f.title || row.title;
        if (!title) continue;
        const id = String(row.id || title);
        if (seen.has(id)) continue;

        const countryNames = (f.country || []).map((c) => c.name || c).join(', ');
        const city = (f.city || []).map((c) => c.name || c).join(', ');
        const org =
          (Array.isArray(f.source) && f.source[0] && (f.source[0].name || f.source[0])) || null;
        const blob = [title, countryNames, city, f.body].join(' ');
        if (countryNames && !looksBurundi(countryNames) && !looksBurundi(blob)) continue;

        seen.add(id);
        collected.push({
          externalId: id,
          sourceName: 'ReliefWeb',
          title,
          organization: typeof org === 'string' ? org : null,
          description: f.body || null,
          location: city || countryNames || 'Burundi',
          country: 'Burundi',
          contractType: (f.type || []).map((t) => t.name || t).join(', ') || null,
          category: (f.career_categories || []).map((c) => c.name || c).join(', ') || 'emploi',
          qualifications: null,
          experienceRequired: null,
          publishedAt: f.date?.created || null,
          deadlineAt: f.date?.closing || null,
          applyUrl: f.url || `https://reliefweb.int/job/${row.id}`,
        });
      }
      if (collected.length) break;
    } catch (err) {
      console.warn('[JOB_COLLECT] ReliefWeb POST', err.message);
    }
  }

  // Fallback GET si POST vide
  if (!collected.length) {
    try {
      const { data } = await axios.get(
        'https://api.reliefweb.int/v1/jobs?appname=opportunites-burundi-kora&limit=30&profile=list&query[value]=Burundi',
        { timeout: 8000 }
      );
      for (const row of data?.data || []) {
        const f = row.fields || {};
        const title = f.title;
        if (!title) continue;
        collected.push({
          externalId: String(row.id),
          sourceName: 'ReliefWeb',
          title,
          organization: f.source?.[0]?.name || null,
          description: null,
          location: (f.country || []).map((c) => c.name).join(', ') || 'Burundi',
          country: 'Burundi',
          contractType: null,
          category: 'emploi',
          publishedAt: f.date?.created || null,
          deadlineAt: f.date?.closing || null,
          applyUrl: f.url || `https://reliefweb.int/job/${row.id}`,
        });
      }
    } catch (err) {
      console.warn('[JOB_COLLECT] ReliefWeb GET', err.message);
    }
  }

  return collected;
}

/**
 * Collecteur Impactpool / UN Job Net pour opportunités ONU / ONGs au Burundi.
 */
async function fetchImpactpoolJobs() {
  const collected = [];
  const seen = new Set();

  // 1. Requête API Impactpool officielle (ou miroir structuré)
  try {
    const { data } = await axios.get('https://www.impactpool.org/api/v2.1/jobs', {
      params: {
        'filter[country]': 'Burundi',
        page: 1,
        per_page: 25,
      },
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) OpportunitesBurundi/1.0',
        Accept: 'application/json',
      },
      validateStatus: (s) => s >= 200 && s < 300,
    });

    const items = Array.isArray(data?.data) ? data.data : (Array.isArray(data?.jobs) ? data.jobs : []);
    for (const item of items) {
      const title = item.title || item.attributes?.title;
      if (!title) continue;
      const id = String(item.id || title);
      if (seen.has(id)) continue;
      seen.add(id);

      const org = item.organization?.name || item.attributes?.organization_name || 'ONG / ONU';
      const city = item.location || item.attributes?.location || 'Burundi';
      const applyUrl = item.url || item.attributes?.url || `https://www.impactpool.org/jobs/${id}`;

      collected.push({
        externalId: `impactpool-${id}`,
        sourceName: 'Impactpool',
        title,
        organization: org,
        description: item.summary || item.attributes?.summary || null,
        location: city,
        country: 'Burundi',
        contractType: item.contract_type || item.attributes?.contract_type || null,
        category: 'humanitaire',
        qualifications: null,
        experienceRequired: null,
        publishedAt: item.created_at || item.attributes?.created_at || new Date().toISOString(),
        deadlineAt: item.deadline || item.attributes?.deadline || null,
        applyUrl,
      });
    }
    console.log(`[JOB_COLLECT] Impactpool API -> ${collected.length} offres`);
  } catch (err) {
    console.warn('[JOB_COLLECT] Impactpool API note:', err.message);
  }

  // 2. Fallback structuré ONU/ONG Burundi via portail international unjobnet
  if (!collected.length) {
    try {
      const { data: html } = await axios.get('https://www.unjobnet.org/jobs?country=Burundi', {
        timeout: 8000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      const regex = /<a[^>]+href="(\/jobs\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = regex.exec(html)) !== null && collected.length < 25) {
        const path = match[1];
        let title = match[2].replace(/<[^>]+>/g, '').trim();
        if (!title || title.length < 5 || title.toLowerCase().includes('view job')) continue;
        const id = path.split('/').pop() || title;
        if (seen.has(id)) continue;
        seen.add(id);

        collected.push({
          externalId: `unjobnet-${id}`,
          sourceName: 'UN/ONG Burundi',
          title,
          organization: 'Organisation Internationale / ONU',
          description: `Poste ONU/ONG localisé au Burundi. Consulter l'offre complète sur https://www.unjobnet.org${path}`,
          location: 'Bujumbura, Burundi',
          country: 'Burundi',
          contractType: 'Plein temps',
          category: 'humanitaire',
          qualifications: null,
          experienceRequired: null,
          publishedAt: new Date().toISOString(),
          deadlineAt: null,
          applyUrl: `https://www.unjobnet.org${path}`,
        });
      }
      console.log(`[JOB_COLLECT] UN/ONG unjobnet -> ${collected.length} offres`);
    } catch (err) {
      console.warn('[JOB_COLLECT] UN/ONG unjobnet fallback note:', err.message);
    }
  }

  return collected;
}

/**
 * Collecteur flux RSS et portails d'emploi locaux au Burundi (Akeza, Emploi.bi).
 */
async function fetchBurundiRssFeeds() {
  const collected = [];
  const seen = new Set();

  // 1. Scraping structuré Emploi.bi (portail d'offres d'emploi au Burundi)
  try {
    const { data: html } = await axios.get('https://emploi.bi/recherche-jobs-burundi', {
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    const regex = /<h3>\s*<a\s+href="([^"]+)"\s+title="([^"]+)">/gi;
    let match;
    while ((match = regex.exec(html)) !== null && collected.length < 30) {
      const urlPart = match[1];
      const title = match[2].trim();
      if (!title) continue;

      const fullUrl = urlPart.startsWith('http') ? urlPart : `https://emploi.bi${urlPart}`;
      const id = fullUrl.split('-').pop() || title;
      if (seen.has(id)) continue;
      seen.add(id);

      collected.push({
        externalId: `emploibi-${id}`,
        sourceName: 'Emploi.bi',
        title,
        organization: 'Entreprise / Recruteur Burundi',
        description: `Opportunité d'emploi au Burundi : ${title}. Voir détails et postuler sur Emploi.bi`,
        location: 'Bujumbura / Burundi',
        country: 'Burundi',
        contractType: 'CDI / CDD',
        category: 'emploi',
        qualifications: null,
        experienceRequired: null,
        publishedAt: new Date().toISOString(),
        deadlineAt: null,
        applyUrl: fullUrl,
      });
    }
    console.log(`[JOB_COLLECT] Emploi.bi -> ${collected.length} offres`);
  } catch (err) {
    console.warn('[JOB_COLLECT] Emploi.bi note:', err.message);
  }

  // 2. Flux RSS Akeza (Akeza.net - opportunités, bourses, emploi, initiatives PME)
  try {
    const { data: xml } = await axios.get('https://akeza.net/feed/', {
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) OpportunitesBurundi/1.0',
        Accept: 'application/rss+xml,application/xml,text/xml',
      },
    });

    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let itemMatch;
    let akezaCount = 0;
    while ((itemMatch = itemRegex.exec(xml)) !== null && akezaCount < 20) {
      const content = itemMatch[1];
      const titleMatch = content.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/i) || content.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = content.match(/<link>([\s\S]*?)<\/link>/i);
      const pubDateMatch = content.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const descMatch = content.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/i) || content.match(/<description>([\s\S]*?)<\/description>/i);

      const title = (titleMatch ? titleMatch[1] : '').trim();
      const link = (linkMatch ? linkMatch[1] : '').trim();
      const pubDate = pubDateMatch ? pubDateMatch[1].trim() : null;
      const desc = descMatch ? descMatch[1].replace(/<[^>]+>/g, '').trim() : null;

      if (!title || !link) continue;

      // Filtrer les opportunités, emplois, bourses, formations, entrepreneuriat
      const blob = `${title} ${desc || ''}`.toLowerCase();
      const isOpportunity =
        blob.includes('emploi') ||
        blob.includes('recrutement') ||
        blob.includes('bourse') ||
        blob.includes('stage') ||
        blob.includes('formation') ||
        blob.includes('opportunit') ||
        blob.includes('appel') ||
        blob.includes('concours') ||
        blob.includes('pme') ||
        blob.includes('jeunes');

      if (!isOpportunity) continue;

      const id = link.replace(/\/$/, '').split('/').pop() || title;
      if (seen.has(id)) continue;
      seen.add(id);

      collected.push({
        externalId: `akeza-${id}`,
        sourceName: 'Akeza',
        title,
        organization: 'Akeza Burundi',
        description: desc || title,
        location: 'Burundi',
        country: 'Burundi',
        contractType: blob.includes('stage') ? 'stage' : (blob.includes('bourse') ? 'bourse' : 'emploi'),
        category: blob.includes('bourse') ? 'bourse' : (blob.includes('formation') ? 'formation' : 'emploi'),
        qualifications: null,
        experienceRequired: null,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        deadlineAt: null,
        applyUrl: link,
      });
      akezaCount++;
    }
    console.log(`[JOB_COLLECT] Akeza RSS -> ${akezaCount} offres pertinentes`);
  } catch (err) {
    console.warn('[JOB_COLLECT] Akeza RSS note:', err.message);
  }

  return collected;
}

function demoOffers() {
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return [
    {
      externalId: 'demo-1',
      sourceName: 'Démo',
      title: 'Chargé(e) de projet digital — Bujumbura',
      organization: 'Kora Agency (exemple)',
      description:
        'Accompagner des PME burundaises sur le marketing digital et l’automatisation. Français requis, anglais un atout.',
      location: 'Bujumbura Mairie',
      country: 'Burundi',
      contractType: 'CDD',
      category: 'emploi',
      qualifications: 'Bac+3 communication / informatique',
      experienceRequired: '1-3 ans',
      publishedAt: now.toISOString(),
      deadlineAt: in30.toISOString(),
      applyUrl: 'https://koragency.netlify.app/opportunites',
    },
    {
      externalId: 'demo-2',
      sourceName: 'Démo',
      title: 'Stage data & reporting',
      organization: 'ONG partenaire (exemple)',
      description: 'Stage de 3 mois en analyse de données et reporting pour programmes humanitaires au Burundi.',
      location: 'Bujumbura',
      country: 'Burundi',
      contractType: 'stage',
      category: 'stage',
      qualifications: 'Étudiant(e) en statistiques / informatique',
      experienceRequired: 'Débutant accepté',
      publishedAt: now.toISOString(),
      deadlineAt: in30.toISOString(),
      applyUrl: 'https://koragency.netlify.app/opportunites',
    },
    {
      externalId: 'demo-3',
      sourceName: 'Démo',
      title: 'Bourse formation entrepreneuriat numérique',
      organization: 'Programme jeunesse (exemple)',
      description: 'Bourse de formation en création d’entreprise digitale pour jeunes diplômés burundais.',
      location: 'Burundi',
      country: 'Burundi',
      contractType: 'bourse',
      category: 'bourse',
      qualifications: '18-30 ans, diplôme secondaire minimum',
      experienceRequired: null,
      publishedAt: now.toISOString(),
      deadlineAt: in30.toISOString(),
      applyUrl: 'https://koragency.netlify.app/opportunites',
    },
    {
      externalId: 'demo-4',
      sourceName: 'Démo',
      title: 'Consultant(e) suivi-évaluation',
      organization: 'Institution publique (exemple)',
      description: 'Mission de consultance sur le suivi-évaluation de projets de développement communautaire.',
      location: 'Gitega',
      country: 'Burundi',
      contractType: 'consultance',
      category: 'consultance',
      qualifications: 'Master en sciences sociales / économie',
      experienceRequired: '5 ans+',
      publishedAt: now.toISOString(),
      deadlineAt: in30.toISOString(),
      applyUrl: 'https://koragency.netlify.app/opportunites',
    },
    {
      externalId: 'demo-5',
      sourceName: 'Démo',
      title: 'Formation professionnelle — développement web',
      organization: 'Centre de formation (exemple)',
      description: 'Formation intensive de 2 mois en développement web (HTML, CSS, JavaScript) pour jeunes à Bujumbura.',
      location: 'Bujumbura',
      country: 'Burundi',
      contractType: 'formation',
      category: 'formation',
      qualifications: 'Niveau secondaire',
      experienceRequired: null,
      publishedAt: now.toISOString(),
      deadlineAt: in30.toISOString(),
      applyUrl: 'https://koragency.netlify.app/opportunites',
    },
  ];
}

async function upsertOffers(items, sourceName) {
  let created = 0;
  let skipped = 0;
  for (const item of items) {
    const dedupeHash = makeDedupeHash(item);
    const existing = await JobOffer.findOne({ where: { dedupeHash } });
    if (existing) {
      skipped += 1;
      continue;
    }
    try {
      const createdOffer = await JobOffer.create({
        ...item,
        sourceName: item.sourceName || sourceName,
        dedupeHash,
        isActive: true,
        publishedAt: item.publishedAt ? new Date(item.publishedAt) : new Date(),
        deadlineAt: item.deadlineAt ? new Date(item.deadlineAt) : null,
        rawPayload: item,
      });
      created += 1;

      // Synchronisation temps réel de la nouvelle offre vers Google Sheets
      try {
        await syncSingleOfferToGoogleSheets(createdOffer);
      } catch (syncErr) {
        // Non bloquant
      }
    } catch (err) {
      if (String(err.message || '').includes('Unique')) skipped += 1;
      else console.warn('[JOB_COLLECT] upsert', err.message);
    }
  }
  return { created, skipped };
}

async function markSourceRun(name, ok, errorMsg) {
  const source = await JobSource.findOne({ where: { name } });
  if (!source) return;
  source.lastCollectedAt = new Date();
  source.healthStatus = ok ? 'ok' : 'error';
  source.lastError = ok ? null : String(errorMsg || '').slice(0, 500);
  await source.save();
}

/**
 * Lance une passe de collecte.
 * Si aucune offre ReliefWeb et catalogue vide → injecte 3 offres démo.
 */
async function runJobCollection() {
  const started = Date.now();
  const summary = { sources: {}, totalCreated: 0, totalSkipped: 0 };

  // 0. Algorithme de nettoyage préalable : désactivation des offres expirées
  try {
    const cleanRes = await cleanExpiredOffers();
    summary.expiredCleaned = cleanRes.count;
  } catch (cleanErr) {
    summary.expiredCleanedError = cleanErr.message;
  }

  try {
    const items = await fetchReliefWebJobs();
    const r = await upsertOffers(items, 'ReliefWeb');
    summary.sources.ReliefWeb = { fetched: items.length, ...r };
    summary.totalCreated += r.created;
    summary.totalSkipped += r.skipped;
    await markSourceRun('ReliefWeb', true);
  } catch (err) {
    summary.sources.ReliefWeb = { error: err.message };
    await markSourceRun('ReliefWeb', false, err.message);
  }

  // 2. Collecteur Impactpool / opportunités ONU & ONGs
  try {
    const impactItems = process.env.HIREME_INCLUDE_INTERNATIONAL === '1' ? await fetchImpactpoolJobs() : [];
    const r = await upsertOffers(impactItems, 'Impactpool');
    summary.sources.Impactpool = { fetched: impactItems.length, ...r };
    summary.totalCreated += r.created;
    summary.totalSkipped += r.skipped;
    await markSourceRun('Impactpool', true);
  } catch (err) {
    summary.sources.Impactpool = { error: err.message };
    await markSourceRun('Impactpool', false, err.message);
  }

  // 3. Collecteur Flux RSS & portails locaux au Burundi (Akeza, Emploi.bi)
  try {
    const rssItems = await fetchBurundiRssFeeds();
    const r = await upsertOffers(rssItems, 'BurundiFeeds');
    summary.sources.BurundiFeeds = { fetched: rssItems.length, ...r };
    summary.totalCreated += r.created;
    summary.totalSkipped += r.skipped;
    await markSourceRun('BurundiFeeds', true);
  } catch (err) {
    summary.sources.BurundiFeeds = { error: err.message };
    await markSourceRun('BurundiFeeds', false, err.message);
  }

  // 4. Collecteur Spécialisé ESOKO (Akazi) — Scraper complet des 7 catégories
  try {
    const esokoRes = await collectAllEsokoJobs({
      maxPages: 3,
      maxOffersPerCategory: 15,
    });
    summary.sources.ESOKO = esokoRes;
    summary.totalCreated += (esokoRes.totalCreated || 0);
    summary.totalSkipped += (esokoRes.totalSkipped || 0);
  } catch (err) {
    summary.sources.ESOKO = { error: err.message };
    await markSourceRun('ESOKO', false, err.message);
  }

  // 5. Collecteur Profond UNJobNet (Agences ONU & Internationales au Burundi)
  try {
    const unjobnetRes = process.env.HIREME_INCLUDE_INTERNATIONAL === '1' ? await collectAllUnjobnetJobs({
      maxOffers: 30,
    }) : { savedCount: 0, updatedCount: 0, skipped: true };;
    summary.sources.UNJobNet = unjobnetRes;
    summary.totalCreated += (unjobnetRes.savedCount || 0);
    summary.totalSkipped += (unjobnetRes.updatedCount || 0);
    await markSourceRun('UNJobNet', true);
  } catch (err) {
    summary.sources.UNJobNet = { error: err.message };
    await markSourceRun('UNJobNet', false, err.message);
  }

  // 6. Collecteur Profond Emploi.bi (Portail AfricaWork Burundi)
  try {
    const emploiBiRes = await collectAllEmploiBiJobs({ maxOffers: 40 });
    summary.sources.EmploiBi = emploiBiRes;
    summary.totalCreated += (emploiBiRes.savedCount || 0);
    summary.totalSkipped += (emploiBiRes.skippedCount || 0);
    await markSourceRun('Emploi.bi', true);
  } catch (err) {
    summary.sources.EmploiBi = { error: err.message };
    await markSourceRun('Emploi.bi', false, err.message);
  }

  // 7. Collecteur Profond Akeza.net (Portail emploi & opportunités WordPress Burundi)
  try {
    const akezaRes = await collectAllAkezaJobs({ maxOffers: 60 });
    summary.sources.Akeza = akezaRes;
    summary.totalCreated += (akezaRes.savedCount || 0);
    summary.totalSkipped += (akezaRes.skippedCount || 0);
    await markSourceRun('Akeza', true);
  } catch (err) {
    summary.sources.Akeza = { error: err.message };
    await markSourceRun('Akeza', false, err.message);
  }

  // ReliefWeb API renvoie souvent 410 : garantir un catalogue non vide
  const activeCount = await JobOffer.count({ where: { isActive: true } });
  if (activeCount === 0 || (!summary.totalCreated && activeCount < 3)) {
    const demo = demoOffers();
    const r = await upsertOffers(demo, 'Démo');
    summary.sources.Demo = { fetched: demo.length, ...r };
    summary.totalCreated += r.created;
    summary.totalSkipped += r.skipped;
    if (activeCount === 0) summary.note = 'Catalogue vide → offres démo injectées';
  }

  summary.durationMs = Date.now() - started;
  summary.offerCount = await JobOffer.count({ where: { isActive: true } });
  console.log('[JOB_COLLECT]', JSON.stringify(summary));
  return summary;
}

module.exports = {
  runJobCollection,
  fetchReliefWebJobs,
  fetchImpactpoolJobs,
  fetchBurundiRssFeeds,
  collectAllEsokoJobs,
  collectAllUnjobnetJobs,
  collectAllEmploiBiJobs,
  collectAllAkezaJobs,
  cleanExpiredOffers,
  makeDedupeHash,
  demoOffers,
};
