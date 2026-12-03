const axios = require('axios');

async function updateN8nWorkflow() {
  const apiKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0YzE4MzIzNS01ZDQxLTRjNWEtOGYzOS1lOTc4MDI0NGY4OWUiLCJpc3MiOiJuOG4iLCJqdGkiOiJlMTIzZmM3Ni1kOTBlLTQ1MTAtYmQyYi00OTgzMzgyM2VjZDciLCJpYXQiOjE3OTM0MzgxMzQsImF1ZCI6InB1YmxpYy1hcGkifQ._O6rHVG7t6KQVpxNXrEpfa8Xx6wx2jsdPynl2NsjaBs';
  const baseUrl = 'https://n8n-ajs5.onrender.com/api/v1';

  console.log('Fetching workflow BhSLI3yN3F66x00n...');
  const res = await axios.get(baseUrl + '/workflows/BhSLI3yN3F66x00n', {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 10000
  });

  const wf = res.data.data || res.data;
  console.log('Workflow retrieved:', wf.name);

  const newJsCode = `function makeHash(o) {
  const raw = [o.title, o.organization, o.deadlineAt || '', o.applyUrl || '']
    .map(x => String(x || '').trim().toLowerCase())
    .join('|');
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = ((h << 5) - h) + raw.charCodeAt(i) | 0;
  return 'n8n_' + Math.abs(h).toString(16) + '_' + raw.length;
}

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

const inputItems = $input.all() || [];
const offers = [];

for (const item of inputItems) {
  const json = item.json || {};
  
  if (Array.isArray(json.data)) {
    for (const row of json.data) {
      const f = row.fields || {};
      const title = f.title || row.title;
      if (!title) continue;
      const org = (Array.isArray(f.source) && f.source[0] && (f.source[0].name || f.source[0])) || null;
      const o = {
        externalId: String(row.id || title),
        sourceName: 'ReliefWeb',
        title,
        organization: typeof org === 'string' ? org : null,
        description: f.body || null,
        location: (f.city || []).map(c => c.name || c).join(', ') || 'Burundi',
        country: 'Burundi',
        contractType: (f.type || []).map(t => t.name || t).join(', ') || null,
        category: (f.career_categories || []).map(c => c.name || c).join(', ') || 'emploi',
        publishedAt: f.date?.created || null,
        deadlineAt: f.date?.closing || null,
        applyUrl: f.url || 'https://reliefweb.int/job/' + row.id
      };
      o.dedupeHash = makeHash(o);
      offers.push(o);
    }
    continue;
  }

  const normMap = {};
  for (const [k, v] of Object.entries(json)) {
    normMap[normalizeKey(k)] = v;
  }

  const getCol = (...keys) => {
    for (const key of keys) {
      const nk = normalizeKey(key);
      if (normMap[nk] !== undefined && normMap[nk] !== null && String(normMap[nk]).trim()) {
        return String(normMap[nk]).trim();
      }
    }
    return null;
  };

  const title = getCol('title', 'titre', 'poste', 'intitule', 'intituleduposte', 'nomduposte');
  if (title) {
    const o = {
      externalId: getCol('id', 'code', 'ref', 'reference') || ('gsheet-' + Date.now()),
      sourceName: getCol('source', 'sourcename', 'origine') || 'Google Sheets',
      title,
      organization: getCol('organisation', 'organization', 'entreprise', 'employeur', 'recruteur'),
      description: getCol('description', 'details', 'missions', 'taches'),
      location: getCol('lieu', 'location', 'ville', 'localite', 'province') || 'Burundi',
      country: 'Burundi',
      contractType: getCol('type', 'contrat', 'typedecontrat', 'contracttype'),
      category: getCol('categorie', 'category', 'domaine') || 'emploi',
      qualifications: getCol('qualifications', 'exigences', 'profil'),
      experienceRequired: getCol('experience', 'experiencerequise', 'anneesexperience'),
      publishedAt: parseDate(getCol('datepublication', 'publication', 'date')) || new Date().toISOString(),
      deadlineAt: parseDate(getCol('deadline', 'datelimite', 'expiration', 'cloture')),
      applyUrl: getCol('lien', 'applyurl', 'url', 'postuler', 'lienpostuler')
    };
    o.dedupeHash = makeHash(o);
    offers.push(o);
  }
}

if (!offers.length) {
  const now = new Date().toISOString();
  const demo = [{
    externalId: 'n8n-demo-' + Date.now(),
    sourceName: 'n8n-pipeline',
    title: 'Opportunités Burundi — Pipeline n8n actif',
    organization: 'Kora Agency (veille)',
    description: 'Pipeline n8n connecté et prêt à recevoir les annonces Google Sheets et portails du Burundi.',
    location: 'Bujumbura',
    country: 'Burundi',
    contractType: 'CDD',
    category: 'emploi',
    publishedAt: now,
    deadlineAt: null,
    applyUrl: 'https://koragency.netlify.app/opportunites'
  }];
  for (const o of demo) o.dedupeHash = makeHash(o);
  return [{ json: { offers: demo, sourceStatus: 'ready-google-sheets', fetched: 0 } }];
}

return [{ json: { offers, sourceStatus: 'ok', fetched: offers.length } }];`;

  const nodeIndex = wf.nodes.findIndex(n => n.name === 'Normaliser Offres');
  if (nodeIndex === -1) {
    console.error('Nœud Normaliser Offres introuvable');
    return;
  }

  wf.nodes[nodeIndex].parameters.jsCode = newJsCode;

  console.log('Sending PUT update to n8n...');
  const putRes = await axios.put(baseUrl + '/workflows/BhSLI3yN3F66x00n', {
    name: wf.name,
    nodes: wf.nodes,
    connections: wf.connections,
    settings: wf.settings
  }, {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 15000
  });

  console.log('Update successful! HTTP Status:', putRes.status);
}

updateN8nWorkflow().catch(e => {
  console.error('Error during update:', e.response ? e.response.status + ' ' + JSON.stringify(e.response.data) : e.message);
});
