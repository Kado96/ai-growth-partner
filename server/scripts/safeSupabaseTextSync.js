/**
 * Export, compare and safely synchronize local text content with Supabase.
 *
 * Usage:
 *   node server/scripts/safeSupabaseTextSync.js --export --compare
 *   node server/scripts/safeSupabaseTextSync.js --apply --direction=local-to-production --confirm=SAFE_TEXT_SYNC
 *   node server/scripts/safeSupabaseTextSync.js --apply --direction=production-to-local --confirm=SAFE_TEXT_SYNC_PULL
 *
 * The apply mode only upserts rows from the text tables and never deletes data.
 */
const fs = require('fs');
const path = require('path');
const { Sequelize, QueryTypes } = require('sequelize');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.production') });

const applyMode = process.argv.includes('--apply');
const exportMode = process.argv.includes('--export') || !applyMode;
const compareMode = process.argv.includes('--compare') || !applyMode;
const direction = process.argv.find((arg) => arg.startsWith('--direction='))?.split('=')[1] || 'local-to-production';
const confirmation = process.argv.find((arg) => arg.startsWith('--confirm='))?.split('=')[1];
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(__dirname, '..', 'backups', `supabase-text-sync-${timestamp}`);
const localDbPath = path.join(__dirname, '..', 'database.sqlite3');
const local = new Sequelize({ dialect: 'sqlite', storage: localDbPath, logging: false });
const productionUrl = process.env.DATABASE_URL;
if (!productionUrl) throw new Error('DATABASE_URL manquante dans server/.env.production');
const production = new Sequelize(productionUrl, {
  dialect: 'postgres',
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
  logging: false,
});

const TEXT_TABLES = ['Content', 'Blogs', 'KnowledgeBase', 'Settings'];
const TEXT_COLUMNS = {
  Content: ['section', 'name', 'title', 'description', 'metadata', 'mediaId'],
  Blogs: ['id', 'slug', 'serviceId', 'title', 'content', 'readingTime', 'tags', 'author'],
  KnowledgeBase: ['id', 'title', 'content', 'category'],
  Settings: ['id', 'key', 'value'],
};
const quote = (name) => '"' + String(name).replace(/"/g, '""') + '"';
const stable = (value) => JSON.stringify(value, Object.keys(value || {}).sort());
const normalizedRow = (table, row) => Object.fromEntries((TEXT_COLUMNS[table] || Object.keys(row)).filter((column) => column in row).map((column) => [column, safeJson(row[column])]));
const rowKey = (table, row) => table === 'Content' ? String(row.section || '') + ':' + String(row.name || '') : String(row.id ?? row.key ?? (String(row.section || '') + ':' + String(row.name || '')));
const safeJson = (value) => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
};

async function tableNames(db, dialect) {
  if (dialect === 'sqlite') {
    const rows = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", { type: QueryTypes.SELECT });
    return rows.map((row) => row.name);
  }
  const rows = await db.query("SELECT table_name AS name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'", { type: QueryTypes.SELECT });
  return rows.map((row) => row.name);
}

async function readTable(db, table, dialect) {
  const names = await tableNames(db, dialect);
  if (!names.includes(table)) return [];
  return db.query(`SELECT * FROM ${quote(table)}`, { type: QueryTypes.SELECT });
}

async function writeExport(localTables, productionTables, metadata) {
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(path.join(backupDir, 'metadata.json'), JSON.stringify(metadata, null, 2));
  fs.writeFileSync(path.join(backupDir, 'local-tables.json'), JSON.stringify(localTables, null, 2));
  fs.writeFileSync(path.join(backupDir, 'supabase-tables.json'), JSON.stringify(productionTables, null, 2));
  return backupDir;
}

function compareTable(table, localRows, productionRows) {
  const productionByKey = new Map(productionRows.map((row) => [rowKey(table, row), row]));
  let inserts = 0; let updates = 0; let unchanged = 0;
  for (const localRow of localRows) {
    const key = rowKey(table, localRow);
    const remote = productionByKey.get(key);
    if (!remote) inserts += 1;
    else if (stable(normalizedRow(table, localRow)) !== stable(normalizedRow(table, remote))) updates += 1;
    else unchanged += 1;
  }
  return { local: localRows.length, production: productionRows.length, inserts, updates, unchanged };
}

async function getColumns(db, table) {
  return db.query(`SELECT column_name AS name FROM information_schema.columns WHERE table_schema='public' AND table_name = :table ORDER BY ordinal_position`, {
    replacements: { table }, type: QueryTypes.SELECT,
  });
}

async function getLocalColumns(table) {
  const rows = await local.query(`PRAGMA table_info(${quote(table)})`, { type: QueryTypes.SELECT });
  return rows.map((row) => row.name);
}

async function upsertTable(table, localRows) {
  const columns = (await getColumns(production, table)).map((row) => row.name);
  const syncColumns = (TEXT_COLUMNS[table] || columns).filter((column) => columns.includes(column));
  if (!columns.length) return { skipped: true, reason: 'table_absente_en_production' };
  const usableRows = localRows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => syncColumns.includes(key)).map(([key, value]) => [key, table === 'Blogs' && key === 'tags' ? safeJson(value) : value])));
  const identityColumns = table === 'Content' && columns.includes('section') && columns.includes('name') ? ['section', 'name'] : (columns.includes('id') ? ['id'] : (columns.includes('key') ? ['key'] : []));
  if (!identityColumns.length) return { skipped: true, reason: 'cle_primaire_non_supportee' };
  let inserted = 0; let updated = 0;
  await production.transaction(async (transaction) => {
    for (const row of usableRows) {
      if (identityColumns.some((column) => row[column] === null || row[column] === undefined)) continue;
      const whereClause = identityColumns.map((column) => `${quote(column)} = :${column}`).join(' AND ');
      const identityValues = Object.fromEntries(identityColumns.map((column) => [column, row[column]]));
      const existing = await production.query(`SELECT ${identityColumns.map(quote).join(', ')} FROM ${quote(table)} WHERE ${whereClause} LIMIT 1`, {
        replacements: identityValues, type: QueryTypes.SELECT, transaction,
      });
      const updateColumns = Object.keys(row).filter((column) => !identityColumns.includes(column));
      if (existing.length) {
        if (updateColumns.length) {
          const setClause = updateColumns.map((column) => `${quote(column)} = :${column}`).join(', ');
          await production.query(`UPDATE ${quote(table)} SET ${setClause} WHERE ${whereClause}`, {
            replacements: { ...row, ...identityValues }, type: QueryTypes.UPDATE, transaction,
          });
        }
        updated += 1;
      } else {
        const names = Object.keys(row);
        const values = names.map((column) => `:${column}`).join(', ');
        await production.query(`INSERT INTO ${quote(table)} (${names.map(quote).join(', ')}) VALUES (${values})`, {
          replacements: row, type: QueryTypes.INSERT, transaction,
        });
        inserted += 1;
      }
    }
  });
  return { inserted, updated };
}

async function upsertLocalTable(table, productionRows) {
  const columns = await getLocalColumns(table);
  const syncColumns = (TEXT_COLUMNS[table] || columns).filter((column) => columns.includes(column));
  if (!columns.length) return { skipped: true, reason: 'table_absente_en_local' };
  const usableRows = productionRows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => syncColumns.includes(key)).map(([key, value]) => [key, table === 'Blogs' && key === 'tags' ? safeJson(value) : value])));
  const identityColumns = table === 'Content' && columns.includes('section') && columns.includes('name') ? ['section', 'name'] : (columns.includes('id') ? ['id'] : (columns.includes('key') ? ['key'] : []));
  if (!identityColumns.length) return { skipped: true, reason: 'cle_primaire_non_supportee' };
  let inserted = 0; let updated = 0;
  await local.transaction(async (transaction) => {
    for (const row of usableRows) {
      if (identityColumns.some((column) => row[column] === null || row[column] === undefined)) continue;
      const where = identityColumns.map((column) => `${quote(column)} = $${column}`).join(' AND ');
      const values = Object.fromEntries(identityColumns.map((column) => [column, row[column]]));
      const existing = await local.query(`SELECT ${identityColumns.map(quote).join(', ')} FROM ${quote(table)} WHERE ${where} LIMIT 1`, { replacements: values, type: QueryTypes.SELECT, transaction });
      const updateColumns = Object.keys(row).filter((column) => !identityColumns.includes(column));
      if (existing.length) {
        if (updateColumns.length) {
          const setClause = updateColumns.map((column) => `${quote(column)} = $${column}`).join(', ');
          await local.query(`UPDATE ${quote(table)} SET ${setClause} WHERE ${where}`, { replacements: { ...row, ...values }, type: QueryTypes.UPDATE, transaction });
        }
        updated += 1;
      } else {
        const names = Object.keys(row);
        await local.query(`INSERT INTO ${quote(table)} (${names.map(quote).join(', ')}) VALUES (${names.map((column) => `$${column}`).join(', ')})`, { replacements: row, type: QueryTypes.INSERT, transaction });
        inserted += 1;
      }
    }
  });
  return { inserted, updated };
}

async function main() {
  await local.authenticate();
  await production.authenticate();
  const localNames = await tableNames(local, 'sqlite');
  const productionNames = await tableNames(production, 'postgres');
  const localTables = {};
  const productionTables = {};
  for (const table of localNames) localTables[table] = await readTable(local, table, 'sqlite');
  for (const table of productionNames) productionTables[table] = await readTable(production, table, 'postgres');

  const metadata = {
    createdAt: new Date().toISOString(),
    localDb: localDbPath,
    localTableCount: localNames.length,
    productionTableCount: productionNames.length,
    textTables: TEXT_TABLES,
    applyMode,
    destructiveOperations: false,
    direction,
  };
  if (exportMode) {
    const dir = await writeExport(localTables, productionTables, metadata);
    console.log(`[SAFE_SYNC] Export complet créé : ${dir}`);
  }

  if (compareMode) {
    console.log('[SAFE_SYNC] Comparaison des tables textuelles :');
    for (const table of TEXT_TABLES) {
      const report = compareTable(table, localTables[table] || [], productionTables[table] || []);
      console.log(`[SAFE_SYNC] ${table}: ${JSON.stringify(report)}`);
    }
  }

  if (applyMode) {
    if (!['local-to-production', 'production-to-local'].includes(direction)) throw new Error('Direction invalide. Utilisez local-to-production ou production-to-local.');
    const expectedConfirmation = direction === 'local-to-production' ? 'SAFE_TEXT_SYNC' : 'SAFE_TEXT_SYNC_PULL';
    if (confirmation !== expectedConfirmation) throw new Error(`Confirmation requise : --confirm=${expectedConfirmation}`);
    console.log(`[SAFE_SYNC] Application ${direction}, tables textuelles uniquement, sans suppression.`);
    for (const table of TEXT_TABLES) {
      const result = direction === 'local-to-production'
        ? await upsertTable(table, localTables[table] || [])
        : await upsertLocalTable(table, productionTables[table] || []);
      console.log(`[SAFE_SYNC] ${table}: ${JSON.stringify(result)}`);
    }
  } else {
    console.log('[SAFE_SYNC] Mode lecture seule : aucune écriture Supabase.');
  }
}

main().catch((error) => {
  console.error('[SAFE_SYNC] Échec :', error.message);
  process.exitCode = 1;
}).finally(async () => {
  await Promise.allSettled([local.close(), production.close()]);
});


