const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const PRIVATE_DIR = path.join(__dirname, '..', 'private_cvs');
const BUCKET = process.env.HIREME_CV_BUCKET || 'hireme-cvs';

function ensureLocalDir() {
  if (!fs.existsSync(PRIVATE_DIR)) {
    fs.mkdirSync(PRIVATE_DIR, { recursive: true });
  }
}

function getSupabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_KEY;
  if (!url || !key) return null;
  if (!(process.env.DATABASE_URL || process.env.NODE_ENV === 'production')) return null;
  return createClient(url, key);
}

/**
 * Stockage CV privé (pas d'URL publique dans Sheets).
 * @returns {{ storagePath: string, provider: 'local'|'supabase' }}
 */
async function storePrivateCv(file, userId) {
  const safeName = `${userId}_${Date.now()}${path.extname(file.originalname || '.pdf')}`;
  const supabase = getSupabase();

  if (supabase) {
    const objectPath = `cvs/${userId}/${safeName}`;
    const { error } = await supabase.storage.from(BUCKET).upload(objectPath, file.buffer, {
      contentType: file.mimetype || 'application/pdf',
      upsert: true,
    });
    if (error) throw error;
    return { storagePath: `supabase://${BUCKET}/${objectPath}`, provider: 'supabase' };
  }

  ensureLocalDir();
  const userDir = path.join(PRIVATE_DIR, userId);
  if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });
  const dest = path.join(userDir, safeName);
  fs.writeFileSync(dest, file.buffer);
  return { storagePath: dest, provider: 'local' };
}

async function readPrivateCvBuffer(storagePath) {
  if (storagePath.startsWith('supabase://')) {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase non configuré pour lire le CV');
    const without = storagePath.replace('supabase://', '');
    const slash = without.indexOf('/');
    const bucket = without.slice(0, slash);
    const objectPath = without.slice(slash + 1);
    const { data, error } = await supabase.storage.from(bucket).download(objectPath);
    if (error) throw error;
    const ab = await data.arrayBuffer();
    return Buffer.from(ab);
  }
  if (!fs.existsSync(storagePath)) throw new Error('Fichier CV introuvable');
  return fs.readFileSync(storagePath);
}

module.exports = {
  storePrivateCv,
  readPrivateCvBuffer,
  PRIVATE_DIR,
};
