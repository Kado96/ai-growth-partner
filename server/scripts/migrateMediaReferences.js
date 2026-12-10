const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { Sequelize, QueryTypes } = require('sequelize');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.production') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const databaseUrl = process.env.DATABASE_URL;
if (!supabaseUrl || !supabaseKey || !databaseUrl) throw new Error('Variables Supabase/DATABASE_URL manquantes.');

const bucket = 'media';
const supabase = createClient(supabaseUrl, supabaseKey);
const database = new Sequelize(databaseUrl, { dialect: 'postgres', dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }, logging: false });
const root = path.join(__dirname, '..', '..');
const configPath = path.join(__dirname, '..', 'config.json');
const backupPath = `${configPath}.backup-media-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const sourceDirs = [path.join(__dirname, '..', 'media'), path.join(root, 'client', 'public', 'media'), path.join(root, 'client', 'public')];
const mimeTypes = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' };

const files = new Map();
for (const dir of sourceDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) {
    const filePath = path.join(dir, name);
    if (fs.statSync(filePath).isFile() && mimeTypes[path.extname(name).toLowerCase()]) files.set(name, filePath);
  }
}

const publicUrl = (name) => `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodeURIComponent(name)}`;
const replaceMediaPaths = (value, mapping) => {
  if (typeof value === 'string') return value.replace(/\/media\/([^\s)\]"']+)/g, (match, name) => mapping.get(name) || match);
  if (Array.isArray(value)) return value.map((item) => replaceMediaPaths(item, mapping));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceMediaPaths(item, mapping)]));
  return value;
};

async function main() {
  const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
  if (bucketError) throw bucketError;
  if (!buckets.some((item) => item.name === bucket)) throw new Error(`Le bucket Supabase "${bucket}" n'existe pas.`);

  const mapping = new Map();
  for (const [name, filePath] of files) {
    const extension = path.extname(name).toLowerCase();
    const { error } = await supabase.storage.from(bucket).upload(name, fs.readFileSync(filePath), { contentType: mimeTypes[extension], upsert: true });
    if (error) throw new Error(`${name}: ${error.message}`);
    mapping.set(name, publicUrl(name));
    console.log(`[MEDIA_SYNC] ${name}`);
  }

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  fs.copyFileSync(configPath, backupPath);
  fs.writeFileSync(configPath, JSON.stringify(replaceMediaPaths(config, mapping), null, 2));

  await database.authenticate();
  const blogs = await database.query('SELECT "id", "content" FROM "Blogs" WHERE "content" IS NOT NULL', { type: QueryTypes.SELECT });
  for (const blog of blogs) {
    const content = replaceMediaPaths(blog.content, mapping);
    if (content !== blog.content) await database.query('UPDATE "Blogs" SET "content" = :content WHERE "id" = :id', { replacements: { content, id: blog.id }, type: QueryTypes.UPDATE });
  }
  const mediaRows = await database.query('SELECT "id", "path" FROM "Media" WHERE "path" LIKE \'/media/%\'', { type: QueryTypes.SELECT });
  for (const media of mediaRows) {
    const nextPath = replaceMediaPaths(media.path, mapping);
    if (nextPath !== media.path) await database.query('UPDATE "Media" SET "path" = :path WHERE "id" = :id', { replacements: { path: nextPath, id: media.id }, type: QueryTypes.UPDATE });
  }
  console.log(`[MEDIA_SYNC] ${mapping.size} média(s) transféré(s), configuration sauvegardée : ${backupPath}`);
}

main().catch((error) => { console.error('[MEDIA_SYNC] Échec :', error.message); process.exitCode = 1; }).finally(() => database.close());
