/**
 * Point d'entrée en ligne de commande pour le Scraping Universel Multi-Sites
 * Usage :
 *   node scripts/runScraper.js --site=esoko
 *   node scripts/runScraper.js --site=esoko --reset
 *   node scripts/runScraper.js --all
 *   node scripts/runScraper.js --limit=5
 */

const path = require('path');
const fs = require('fs');

const envPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  require('dotenv').config({ path: envPath });
}

const UniversalScraper = require('../services/scraper/universalScraper');

// Répertoire des configs de sites
const CONFIGS_DIR = path.resolve(__dirname, '..', 'services', 'scraper', 'siteConfigs');

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    site: null,
    all: false,
    reset: false,
    limit: Infinity,
    maxPages: 50
  };

  for (const arg of args) {
    if (arg === '--all') options.all = true;
    if (arg === '--reset') options.reset = true;
    if (arg.startsWith('--site=')) options.site = arg.split('=')[1];
    if (arg.startsWith('--limit=')) options.limit = parseInt(arg.split('=')[1], 10);
    if (arg.startsWith('--max-pages=')) options.maxPages = parseInt(arg.split('=')[1], 10);
  }

  return options;
}

async function main() {
  const options = parseArgs();
  const scraper = new UniversalScraper();

  const availableConfigs = fs.readdirSync(CONFIGS_DIR)
    .filter(file => file.endsWith('.js'))
    .map(file => path.basename(file, '.js'));

  console.log(`[UniversalRunner] Configs disponibles : ${availableConfigs.join(', ')}`);

  const sitesToScrape = [];

  if (options.all) {
    for (const siteName of availableConfigs) {
      sitesToScrape.push(require(path.join(CONFIGS_DIR, siteName)));
    }
  } else {
    const target = options.site || 'esoko';
    const configPath = path.join(CONFIGS_DIR, `${target}.js`);
    if (!fs.existsSync(configPath)) {
      console.error(`❌ Configuration introuvable pour le site "${target}".`);
      process.exit(1);
    }
    sitesToScrape.push(require(configPath));
  }

  const globalSummary = [];

  for (const siteConfig of sitesToScrape) {
    console.log(`\n▶️ Démarrage pour : ${siteConfig.name}`);
    const stats = await scraper.scrapeSite(siteConfig, {
      reset: options.reset,
      limitPerCategory: options.limit,
      maxPagesPerCategory: options.maxPages
    });
    globalSummary.push(stats);
  }

  console.log(`\n================================================================`);
  console.log(`🏁 BILAN GLOBAL DU RUN`);
  console.log(`================================================================`);
  for (const s of globalSummary) {
    console.log(`- ${s.site} : ${s.totalInserted} insérées (${s.totalDiscovered} découvertes, ${s.totalSkipped} ignorées/doublons)`);
  }
  console.log(`✅ Fin d'exécution.`);
}

main().catch(err => {
  console.error('Erreur fatale UniversalScraper Runner:', err);
  process.exit(1);
});
