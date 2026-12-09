const crypto = require('crypto');
const Knowledge = require('../models/Knowledge');
const Blog = require('../models/Blog');
const Content = require('../models/Content');
const Setting = require('../models/Setting');
const supabase = require('../supabaseClient');

const SYNC_INTERVAL_MS = 3 * 60 * 1000;
const SNAPSHOT_PATH = 'knowledge/kora-public-knowledge.txt';
const SNAPSHOT_SETTING = 'kora_public_knowledge_snapshot';

const safeText = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value); }
};

const formatSection = (title, values) => {
  const rows = values.filter(Boolean).map((value) => safeText(value).trim()).filter(Boolean);
  return rows.length ? `\n## ${title}\n\n${rows.join('\n\n')}\n` : '';
};

const buildSnapshot = async (config) => {
  const [knowledge, blogs, contents] = await Promise.all([
    Knowledge.findAll({ order: [['updatedAt', 'DESC']] }),
    Blog.findAll({ order: [['updatedAt', 'DESC']] }),
    Content.findAll({ order: [['updatedAt', 'DESC']] }),
  ]);

  const publicConfig = {
    branding: config?.branding || {},
    hero: config?.hero || {},
    services: config?.services || {},
    about: config?.about || {},
    footer: config?.footer || {},
    news: config?.news || [],
  };

  const services = (config?.services?.items || []).map((service) => [
    `### Service: ${service.title || service.id || ''}`,
    `Description: ${service.description || ''}`,
    `Catégorie: ${service.category || ''}`,
    service.price ? `Prix indicatif: ${service.price} FBU` : 'Tarif: sur devis',
    service.questions?.length ? `Questions: ${service.questions.join(' | ')}` : '',
  ].filter(Boolean).join('\n'));

  const blogTexts = blogs.map((blog) => [
    `### Blog: ${blog.title}`,
    `Slug: ${blog.slug}`,
    `Service: ${blog.serviceId || ''}`,
    `Tags: ${Array.isArray(blog.tags) ? blog.tags.join(', ') : safeText(blog.tags)}`,
    blog.content || '',
  ].join('\n'));

  const knowledgeTexts = knowledge.map((item) => [
    `### Savoir: ${item.title}`,
    `Catégorie: ${item.category || 'général'}`,
    item.content || '',
  ].join('\n'));

  const contentTexts = contents.map((item) => [
    `### Texte: ${item.section}.${item.name}`,
    item.title || '',
    item.description || '',
    item.metadata ? safeText(item.metadata) : '',
  ].filter(Boolean).join('\n'));

  return [
    '# KORA AGENCY — BASE DE CONNAISSANCE PUBLIQUE',
    `Dernière synchronisation: ${new Date().toISOString()}`,
    'Instructions: répondre uniquement avec les informations présentes ici ou clairement signaler quand une information manque. Ne jamais inventer un prix, une adresse ou une fonctionnalité.',
    formatSection('CONFIGURATION DU SITE', [JSON.stringify(publicConfig, null, 2)]),
    formatSection('SERVICES', services),
    formatSection('TEXTES ADMINISTRABLES', contentTexts),
    formatSection('BASE DE CONNAISSANCE ALEXA', knowledgeTexts),
    formatSection('BLOGS KORA AGENCY', blogTexts),
  ].join('\n').replace(/\n{4,}/g, '\n\n').trim() + '\n';
};

const saveSnapshot = async (text) => {
  if (!supabase) throw new Error('Supabase non configuré');
  const bucket = process.env.SUPABASE_KNOWLEDGE_BUCKET || 'media';
  const hash = crypto.createHash('sha256').update(text).digest('hex');
  const previous = await Setting.findByPk(SNAPSHOT_SETTING);
  let metadata = {};
  try { metadata = previous?.value ? JSON.parse(previous.value) : {}; } catch { metadata = {}; }
  if (metadata.hash === hash) return { changed: false, hash, url: metadata.url || null };

  const { error } = await supabase.storage.from(bucket).upload(
    SNAPSHOT_PATH,
    Buffer.from(text, 'utf8'),
    { contentType: 'text/plain; charset=utf-8', upsert: true, cacheControl: '60' }
  );
  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(SNAPSHOT_PATH);
  const url = data?.publicUrl || null;
  await Setting.upsert({
    key: SNAPSHOT_SETTING,
    value: JSON.stringify({ hash, url, bucket, path: SNAPSHOT_PATH, updatedAt: new Date().toISOString() }),
  });
  return { changed: true, hash, url };
};

const syncKnowledgeSnapshot = async (getConfig) => {
  const text = await buildSnapshot(await getConfig());
  const result = await saveSnapshot(text);
  console.log(`[KNOWLEDGE_SYNC] ${result.changed ? 'Mis à jour' : 'Aucun changement'} — ${text.length} caractères`);
  return { ...result, characters: text.length };
};

const startKnowledgeSyncScheduler = ({ getConfig, onSync } = {}) => {
  if (process.env.KNOWLEDGE_SYNC_ENABLED === 'false') return null;
  let running = false;
  const run = async () => {
    if (running || !getConfig) return;
    running = true;
    try {
      const result = await syncKnowledgeSnapshot(getConfig);
      if (result.changed && onSync) onSync();
    } catch (error) {
      console.error('[KNOWLEDGE_SYNC_ERROR]', error.message);
    } finally {
      running = false;
    }
  };
  run();
  const timer = setInterval(run, SYNC_INTERVAL_MS);
  timer.unref?.();
  return timer;
};

module.exports = { buildSnapshot, syncKnowledgeSnapshot, startKnowledgeSyncScheduler, SNAPSHOT_PATH };
