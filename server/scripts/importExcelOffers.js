#!/usr/bin/env node
/**
 * Script d'importation CLI des offres d'emploi depuis un fichier Excel.
 * Usage:
 *   node scripts/importExcelOffers.js [chemin/vers/fichier.xlsx]
 * Ou via npm:
 *   npm run hireme:import-excel
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const sequelize = require('../config/database');
require('../models/hiremeAssociations');
const { importOffersFromExcel, DEFAULT_EXCEL_PATH } = require('../services/excelImportService');

async function main() {
  const targetPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_EXCEL_PATH;
  console.log(`[SCRIPT] Initialisation de la synchronisation Sequelize...`);
  await sequelize.sync();

  console.log(`[SCRIPT] Démarrage de l'importation depuis : ${targetPath}`);
  const result = await importOffersFromExcel(targetPath);

  console.log('--------------------------------------------------');
  console.log(`[RÉSULTAT IMPORTATION]`);
  console.log(`- Fichier source       : ${result.filePath}`);
  console.log(`- Total lignes lues    : ${result.totalRows}`);
  console.log(`- Offres importées     : ${result.imported}`);
  console.log(`- Ignorées (doublons)  : ${result.skipped}`);
  console.log(`- Erreurs rencontrées  : ${result.errors.length}`);
  if (result.errors.length > 0) {
    console.log(`  Détails erreurs:`);
    result.errors.forEach((e) => console.log(`  * ${e}`));
  }
  console.log('--------------------------------------------------');

  await sequelize.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(`[SCRIPT ERREUR]`, err);
  process.exit(1);
});
