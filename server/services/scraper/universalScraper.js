/**
 * Module Universel de Scraping Multi-Sites (Universal Scraper)
 * Compatible avec tout site d'offres / opportunités.
 * 
 * Pipeline complet :
 * 1. Fetching anti-blocage (Rotation User-Agents, Jitter, Retry exponentiel)
 * 2. Détection / Extraction des cartes d'offres et pagination (Query, Path, ou Auto-détecté)
 * 3. Extraction du contenu brut (DOM / Cheerio)
 * 4. Nettoyage strict HTML (stripHtml)
 * 5. Structuration automatique via IA OpenRouter (structureOffer)
 * 6. Déduplication SHA-256 (en mémoire et Google Sheets)
 * 7. Injection standardisée dans Google Sheets (colonnes A à W)
 */

const crypto = require('crypto');
const axios = require('axios');
const cheerio = require('cheerio');
const { stripHtml, structureOffer } = require('../aiOfferStructurerService');

const DEFAULT_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0'
];

// Configuration Google Sheets Apps Script Relay par défaut
const DEFAULT_GWS_CONFIG = {
  relayUrl: 'https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec',
  secret: 'jarvis-gws-relay-2026',
  account: 'dkandeke.quicksales@gmail.com',
  spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID || '1t9tP3MCTnGccDFa_BwKuOSWmUqDgWzEdxAv29SyUvu0',
  sheetName: 'OFFRES_EMPLOI'
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getRandomJitter(min = 1200, max = 2800) {
  return min + Math.floor(Math.random() * (max - min));
}

function getRandomUserAgent(userAgents = DEFAULT_USER_AGENTS) {
  return userAgents[Math.floor(Math.random() * userAgents.length)];
}

function generateOfferHash(url, title = '', org = '') {
  const norm = `${url.trim().toLowerCase()}|${title.trim().toLowerCase()}|${org.trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 16);
}

class UniversalScraper {
  constructor(options = {}) {
    this.gws = { ...DEFAULT_GWS_CONFIG, ...(options.gws || {}) };
    this.userAgents = options.userAgents || DEFAULT_USER_AGENTS;
  }

  async callGws(action, payload = {}) {
    const body = {
      secret: this.gws.secret,
      account: this.gws.account,
      action,
      spreadsheetId: this.gws.spreadsheetId,
      sheetName: this.gws.sheetName,
      ...payload
    };

    try {
      const res = await axios.post(this.gws.relayUrl, body, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000
      });
      return res.data;
    } catch (err) {
      console.error(`[UniversalScraper:GWS] Erreur sur ${action}:`, err.message);
      return null;
    }
  }

  async fetchHtml(url, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const res = await axios.get(url, {
          headers: {
            'User-Agent': getRandomUserAgent(this.userAgents),
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
            'Cache-Control': 'no-cache'
          },
          timeout: 20000
        });
        return res.data;
      } catch (err) {
        console.warn(`[UniversalScraper] Tentative ${attempt}/${maxRetries} échouée pour ${url}: ${err.message}`);
        if (attempt < maxRetries) {
          await sleep(getRandomJitter(2000, 4000) * attempt);
        }
      }
    }
    return null;
  }

  async readExistingOfferSignatures() {
    console.log(`[UniversalScraper] Lecture des signatures existantes dans ${this.gws.sheetName}...`);
    const resp = await this.callGws('sheet.read', { range: 'A2:W5000' });
    const signatures = new Set();

    if (resp && resp.result && Array.isArray(resp.result.values)) {
      for (const row of resp.result.values) {
        if (!Array.isArray(row)) continue;
        const offerId = (row[0] || '').toString().trim();
        const url = (row[16] || '').toString().trim();
        const dedupHash = (row[21] || '').toString().trim();

        if (offerId) signatures.add(offerId);
        if (url) signatures.add(url);
        if (dedupHash) signatures.add(dedupHash);
      }
    }
    console.log(`[UniversalScraper] ${signatures.size} signatures déjà indexées.`);
    return signatures;
  }

  buildPageUrl(baseUrl, page, paginationConfig = {}) {
    const { type = 'query', param = 'page' } = paginationConfig;
    if (page === 1) return baseUrl;

    if (type === 'query') {
      const separator = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${separator}${param}=${page}`;
    } else if (type === 'path') {
      const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
      return `${cleanBase}/${param}/${page}/`;
    }
    return baseUrl;
  }

  async scrapeSite(siteConfig, options = {}) {
    const {
      reset = false,
      limitPerCategory = Infinity,
      maxPagesPerCategory = 50,
      onProgress = null
    } = options;

    console.log(`\n================================================================`);
    console.log(`🚀 DÉBUT DU SCRAPING DU SITE : ${siteConfig.name} (${siteConfig.baseUrl})`);
    console.log(`================================================================`);

    if (reset) {
      console.log(`🧹 Réinitialisation de la feuille (${this.gws.sheetName})...`);
      await this.callGws('sheet.clear', { range: 'A2:W5000' });
      await sleep(1000);
    }

    const existingSignatures = reset ? new Set() : await this.readExistingOfferSignatures();
    const stats = {
      site: siteConfig.name,
      totalDiscovered: 0,
      totalInserted: 0,
      totalSkipped: 0,
      categories: {}
    };

    for (const cat of siteConfig.categories) {
      console.log(`\n📂 [${siteConfig.name}] Exploration Catégorie : ${cat.label}`);
      stats.categories[cat.label] = { discovered: 0, inserted: 0, pages: 0 };

      const seenUrlsInCat = new Set();
      let page = 1;
      let consecutiveEmptyPages = 0;

      while (page <= maxPagesPerCategory) {
        const pageUrl = this.buildPageUrl(cat.url, page, siteConfig.pagination);
        console.log(`  🔍 Page ${page} -> ${pageUrl}`);
        
        await sleep(getRandomJitter(800, 1800));
        const html = await this.fetchHtml(pageUrl);

        if (!html) {
          consecutiveEmptyPages++;
          if (consecutiveEmptyPages >= 2) break;
          page++;
          continue;
        }

        const $ = cheerio.load(html);

        // Exclure les éléments non désirés (ex: carrousels, sidebars si spécifiés)
        if (siteConfig.selectors && siteConfig.selectors.exclude) {
          $(siteConfig.selectors.exclude).remove();
        }

        // Trouver les liens vers les offres
        const discoveredLinks = [];
        if (siteConfig.extractLinks) {
          discoveredLinks.push(...siteConfig.extractLinks($, cat));
        } else {
          // Extraction standard par sélecteur CSS
          const linkSelector = (siteConfig.selectors && siteConfig.selectors.offerLink) || 'a[href]';
          $(linkSelector).each((_, el) => {
            let href = $(el).attr('href');
            if (!href) return;
            if (href.startsWith('/')) {
              href = `${siteConfig.baseUrl.replace(/\/$/, '')}${href}`;
            }
            if (siteConfig.isOfferUrl && siteConfig.isOfferUrl(href, cat)) {
              if (!discoveredLinks.includes(href)) discoveredLinks.push(href);
            }
          });
        }

        const newLinksInPage = discoveredLinks.filter(l => !seenUrlsInCat.has(l));
        console.log(`  → ${discoveredLinks.length} liens trouvés, ${newLinksInPage.length} inédits sur cette page.`);

        if (newLinksInPage.length === 0) {
          consecutiveEmptyPages++;
          if (consecutiveEmptyPages >= 2) {
            console.log(`  ⏹️ Fin de pagination atteinte pour ${cat.label}.`);
            break;
          }
        } else {
          consecutiveEmptyPages = 0;
        }

        for (const url of newLinksInPage) {
          seenUrlsInCat.add(url);
          stats.categories[cat.label].discovered++;
          stats.totalDiscovered++;

          if (existingSignatures.has(url)) {
            stats.totalSkipped++;
            continue;
          }

          if (stats.categories[cat.label].inserted >= limitPerCategory) {
            console.log(`  ⚠️ Limite atteinte pour ${cat.label} (${limitPerCategory}).`);
            break;
          }

          // Extraction de l'offre individuelle
          await sleep(getRandomJitter(1000, 2200));
          const offerData = await this.scrapeOfferDetail(url, cat, siteConfig);

          if (!offerData || !offerData.rawText || offerData.rawText.length < 30) {
            console.warn(`  ⚠️ Contenu insuffisant pour ${url}, ignoré.`);
            continue;
          }

          const offerHash = generateOfferHash(url, offerData.title, offerData.organization);
          if (existingSignatures.has(offerHash)) {
            stats.totalSkipped++;
            continue;
          }

          // Structuration par IA
          console.log(`  🤖 [IA] Structuration : "${(offerData.title || 'Sans titre').slice(0, 50)}"`);
          const structured = await structureOffer(offerData.rawText, offerData.title);

          const now = new Date().toISOString();
          const rowData = [
            `off-${offerHash.slice(0, 12)}`,                         // A: offre_id
            offerData.title || 'Sans titre',                         // B: titre_offre
            offerData.organization || structured.organisation || '', // C: organisation
            structured.type_opportunite || cat.label,               // D: type_opportunite
            cat.label,                                               // E: categorie
            structured.pays || 'Burundi',                            // F: pays
            structured.ville || 'Bujumbura',                         // G: ville
            structured.description || offerData.rawText.slice(0, 500),// H: description
            structured.missions || '',                               // I: missions
            structured.qualifications || '',                         // J: qualifications
            structured.niveau_etudes || '',                          // K: niveau_etudes_requis
            structured.experience || '',                             // L: experience_requise
            structured.competences || '',                            // M: competences_requises
            structured.langues || '',                                // N: langues_requises
            offerData.publishedAt || now,                            // O: date_publication
            offerData.deadline || '',                                // P: date_limite
            url,                                                     // Q: url_originale
            siteConfig.name,                                         // R: source_id
            now,                                                     // S: date_collecte
            'Vérifié',                                               // T: statut_verification
            'Actif',                                                 // U: statut_offre
            offerHash,                                               // V: empreinte_dedoublonnage
            now                                                      // W: derniere_verification
          ];

          // Injection dans Google Sheet
          const appendRes = await this.callGws('sheet.append', { row: rowData });
          if (appendRes && appendRes.ok) {
            existingSignatures.add(url);
            existingSignatures.add(offerHash);
            stats.categories[cat.label].inserted++;
            stats.totalInserted++;
            console.log(`  ✅ Inséré avec succès [Total: ${stats.totalInserted}]`);
          } else {
            console.error(`  ❌ Échec insertion Google Sheet pour ${url}`);
          }

          if (onProgress) onProgress(stats);
        }

        stats.categories[cat.label].pages = page;
        if (stats.categories[cat.label].inserted >= limitPerCategory) break;
        page++;
      }
    }

    console.log(`\n================================================================`);
    console.log(`🎉 SCRAPING TERMINÉ POUR : ${siteConfig.name}`);
    console.log(`📊 Total découvert: ${stats.totalDiscovered} | Total inséré: ${stats.totalInserted} | Ignorés: ${stats.totalSkipped}`);
    console.log(`================================================================\n`);

    return stats;
  }

  async scrapeOfferDetail(url, cat, siteConfig) {
    const html = await this.fetchHtml(url);
    if (!html) return null;

    const $ = cheerio.load(html);

    if (siteConfig.selectors && siteConfig.selectors.exclude) {
      $(siteConfig.selectors.exclude).remove();
    }

    let title = '';
    let organization = '';
    let deadline = '';
    let publishedAt = '';
    let rawText = '';

    if (siteConfig.extractDetail) {
      const extracted = siteConfig.extractDetail($, url, cat);
      title = extracted.title;
      organization = extracted.organization;
      deadline = extracted.deadline;
      publishedAt = extracted.publishedAt;
      rawText = extracted.rawText;
    } else {
      // Sélecteurs par défaut ou configurés
      const sel = siteConfig.selectors || {};
      title = $(sel.title || 'h1, .job-title, .entry-title').first().text().trim();
      organization = $(sel.organization || '.company, .company-name, [class*="organization"]').first().text().trim();
      deadline = $(sel.deadline || '[class*="deadline"], [class*="date-limite"], time').first().text().trim();
      
      const descEl = $(sel.description || 'article, .job-description, .entry-content, main').first();
      rawText = stripHtml(descEl.length > 0 ? descEl.html() : $('body').html());
    }

    // Nettoyage supplémentaire
    title = stripHtml(title);
    organization = stripHtml(organization);
    deadline = stripHtml(deadline);

    return {
      title,
      organization,
      deadline,
      publishedAt,
      rawText
    };
  }
}

module.exports = UniversalScraper;
