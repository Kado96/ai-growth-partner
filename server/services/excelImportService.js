const path = require('path');
const fs = require('fs');
const { JobOffer } = require('../models/hiremeAssociations');
const { makeDedupeHash } = require('./jobCollectService');

/**
 * Chemin par défaut vers le fichier Excel modèle
 */
const DEFAULT_EXCEL_PATH = path.resolve(
  __dirname,
  '../../Modele_Google_Sheets_Emploi_Burundi.xlsx'
);

/**
 * Normalise une clé d'en-tête (minuscules, sans accents, sans caractères spéciaux)
 */
function normalizeKey(str) {
  if (!str) return '';
  return String(str)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parse une valeur de date potentielle issue d'Excel (numéro de série, chaîne, ou objet Date)
 */
function parseExcelDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number') {
    // Excel date serial number (base 1900-01-01)
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const ms = val * 86400000;
    const d = new Date(excelEpoch.getTime() + ms);
    return isNaN(d.getTime()) ? null : d;
  }
  const str = String(val).trim();
  if (!str) return null;

  // Format DD/MM/YYYY ou DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Mappe une ligne Excel (objet clé-valeur) vers les champs attendus par JobOffer.
 * Supporte les variations de noms de colonnes courantes.
 */
function mapExcelRowToJobOffer(row) {
  const normalized = {};
  for (const [k, v] of Object.entries(row)) {
    normalized[normalizeKey(k)] = v;
  }

  const getVal = (...keys) => {
    for (const key of keys) {
      const normKey = normalizeKey(key);
      if (normalized[normKey] !== undefined && normalized[normKey] !== null) {
        const val = String(normalized[normKey]).trim();
        if (val) return val;
      }
    }
    return null;
  };

  const getRawVal = (...keys) => {
    for (const key of keys) {
      const normKey = normalizeKey(key);
      if (normalized[normKey] !== undefined && normalized[normKey] !== null) {
        return normalized[normKey];
      }
    }
    return null;
  };

  const title = getVal('title', 'titre', 'poste', 'intitule', 'intituleduposte', 'jobtitle', 'nomduposte');
  if (!title) {
    return null; // Titre obligatoire
  }

  const organization = getVal('organization', 'organisation', 'entreprise', 'employeur', 'recruteur', 'company', 'structure');
  const description = getVal('description', 'details', 'detail', 'missions', 'taches', 'corps');
  const location = getVal('location', 'lieu', 'ville', 'localite', 'zone', 'province') || 'Burundi';
  const country = getVal('country', 'pays') || 'Burundi';
  const contractType = getVal('contractType', 'contract_type', 'type', 'typedecontrat', 'contrat', 'nature');
  const category = getVal('category', 'categorie', 'domaine', 'secteur', 'typeoffre') || 'emploi';
  const qualifications = getVal('qualifications', 'exigences', 'profil', 'diplome', 'etudes');
  const experienceRequired = getVal('experienceRequired', 'experience', 'experiencerequise', 'anneesexperience');
  const applyUrl = getVal('applyUrl', 'apply_url', 'lien', 'url', 'lienpostuler', 'postuler', 'sourceurl', 'contact');
  const externalId = getVal('externalId', 'id', 'reference', 'ref', 'code');
  const sourceName = getVal('sourceName', 'source', 'sourcename', 'origine') || 'Excel Import';

  const rawPub = getRawVal('publishedAt', 'datepublication', 'publication', 'datepub', 'date');
  const rawDead = getRawVal('deadlineAt', 'deadline', 'datelimite', 'datecloture', 'expiration', 'cloture');

  const publishedAt = parseExcelDate(rawPub) || new Date();
  const deadlineAt = parseExcelDate(rawDead);

  return {
    externalId,
    sourceName,
    title,
    organization,
    description,
    location,
    country,
    contractType,
    category,
    qualifications,
    experienceRequired,
    publishedAt,
    deadlineAt,
    applyUrl,
    isActive: true,
    rawPayload: row,
  };
}

/**
 * Importe les offres depuis un fichier Excel (.xlsx, .xls).
 * 
 * @param {string} [filePath] Chemin optionnel du fichier Excel
 * @returns {Promise<{ totalRows: number, imported: number, skipped: number, errors: string[] }>}
 */
async function importOffersFromExcel(filePath = DEFAULT_EXCEL_PATH) {
  let xlsx;
  try {
    xlsx = require('xlsx');
  } catch (err) {
    throw new Error("Le module 'xlsx' n'est pas encore installé. Veuillez exécuter 'npm install xlsx'.");
  }

  const resolvedPath = path.resolve(filePath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Fichier Excel introuvable à l'emplacement : ${resolvedPath}`);
  }

  console.log(`[EXCEL_IMPORT] Lecture du classeur : ${resolvedPath}`);
  const workbook = xlsx.readFile(resolvedPath, { cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Le classeur Excel ne contient aucune feuille.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: null });
  console.log(`[EXCEL_IMPORT] ${rows.length} ligne(s) trouvée(s) dans la feuille "${sheetName}"`);

  let imported = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const rawRow = rows[i];
    try {
      const offerData = mapExcelRowToJobOffer(rawRow);
      if (!offerData) {
        skipped++;
        continue;
      }

      const dedupeHash = makeDedupeHash(offerData);
      offerData.dedupeHash = dedupeHash;

      // Déduplication par dedupeHash
      const existing = await JobOffer.findOne({ where: { dedupeHash } });
      if (existing) {
        skipped++;
        continue;
      }

      await JobOffer.create(offerData);
      imported++;
    } catch (err) {
      if (String(err.message || '').includes('Unique') || String(err.message || '').includes('unique')) {
        skipped++;
      } else {
        const msg = `Ligne ${i + 2}: ${err.message}`;
        console.warn(`[EXCEL_IMPORT] Erreur ${msg}`);
        errors.push(msg);
      }
    }
  }

  const result = {
    filePath: resolvedPath,
    totalRows: rows.length,
    imported,
    skipped,
    errors,
  };

  console.log(`[EXCEL_IMPORT] Terminé : ${imported} importée(s), ${skipped} ignorée(s)/dédupliquée(s), ${errors.length} erreur(s)`);
  return result;
}

module.exports = {
  DEFAULT_EXCEL_PATH,
  normalizeKey,
  parseExcelDate,
  mapExcelRowToJobOffer,
  importOffersFromExcel,
};
