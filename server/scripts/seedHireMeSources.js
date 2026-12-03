/**
 * Seed des sources HireMe initiales (idempotent).
 * node server/scripts/seedHireMeSources.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { JobSource } = require('../models/hiremeAssociations');
const sequelize = require('../config/database');

const SOURCES = [
  { name: 'ReliefWeb', url: 'https://reliefweb.int/jobs', type: 'api', collectMethod: 'n8n', isActive: true },
  { name: 'Impactpool', url: 'https://www.impactpool.org', type: 'api', collectMethod: 'n8n', isActive: true },
  { name: 'UN Careers', url: 'https://careers.un.org', type: 'api', collectMethod: 'n8n', isActive: true },
  { name: 'Facebook pages officielles', url: null, type: 'facebook', collectMethod: 'n8n-meta', isActive: false },
];

async function main() {
  await sequelize.sync();
  for (const s of SOURCES) {
    const existing = await JobSource.findOne({ where: { name: s.name } });
    if (existing) {
      console.log('[skip]', s.name);
      continue;
    }
    await JobSource.create(s);
    console.log('[created]', s.name);
  }
  await sequelize.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
