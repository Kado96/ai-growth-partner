import process from 'node:process';

const apiKey = process.env.N8N_API_KEY;
const adminCredentialId = process.env.KORA_ADMIN_CREDENTIAL_ID;
const baseUrl = (process.env.N8N_BASE_URL || 'https://n8n-ajs5.onrender.com').replace(/\/$/, '');
const workflowId = 'FJgLP5okjyL2HVb5';
if (!apiKey || !adminCredentialId) throw new Error('N8N_API_KEY et KORA_ADMIN_CREDENTIAL_ID sont requis.');

const headers = { 'X-N8N-API-KEY': apiKey, 'Content-Type': 'application/json' };
const api = async (method, path, body) => {
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} ${response.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : {};
};

const result = await api('GET', `/api/v1/workflows/${workflowId}`);
const workflow = result.data || result;
const nodes = workflow.nodes || [];
const connections = workflow.connections || {};
const agent = nodes.find((node) => node.name === 'AI Agent');
const needAi = nodes.find((node) => node.name === 'Need AI?');
const loadMemory = nodes.find((node) => node.name === 'Load Memory');
if (!agent || !needAi || !loadMemory) throw new Error('Structure du workflow principal inattendue.');

agent.parameters = {
  promptType: 'define',
  text: '={{ $json.chatInput || $json.message || $json.query }}',
  options: {
    systemMessage: `Tu es Alexa, l'agent principal de Kora Agency. Tu comprends le français naturel et tu pilotes les outils n8n connectés.

CAPACITÉS: rechercher des prospects de tout secteur avec leurs coordonnées publiques; rechercher les offres d'emploi pertinentes; préparer un CV et une lettre de motivation; préparer des emails personnalisés; gérer blogs, textes, services, médias et base de connaissance; consulter statistiques; préparer et publier du contenu.

RÈGLES: choisis l'outil adapté; transmets secteur, ville, pays, quantité et champs; ne fabrique jamais de données; réponds en français; demande confirmation avant suppression, publication ou envoi; pose une question courte si la demande est ambiguë; ne révèle jamais secrets ou tokens; les outils d'administration sont réservés à l'administrateur authentifié.

Tu peux enchaîner recherche, nettoyage, génération de contenu, validation puis publication. Réponds comme une assistante opérationnelle, concise mais utile.`
  }
};

const model = nodes.find((node) => node.name === 'OpenRouter Chat Model');
if (model) model.parameters = { model: 'openai/gpt-4o-mini', options: { temperature: 0.2 } };
const memory = nodes.find((node) => node.name === 'Simple Memory');
if (memory) memory.parameters = { sessionIdType: 'customKey', sessionKey: "={{ $json.from || 'admin-kora' }}", contextWindowLength: 40 };

const httpTool = (name, description, url, body, index, extra = {}) => ({
  parameters: {
    name, description, method: 'POST', url, sendBody: true, specifyBody: 'json', jsonBody: body,
    options: { timeout: 120000, response: { response: { neverError: true } } }, ...extra,
  },
  id: `alexa-tool-${name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
  name: `Tool ${name}`, type: '@n8n/n8n-nodes-langchain.toolHttpRequest', typeVersion: 1.1,
  position: [1100 + (index % 3) * 260, 500 + Math.floor(index / 3) * 180],
});

const workflowTool = (name, description, childWorkflowId, index) => ({
  parameters: { name, description, workflowId: childWorkflowId }, id: `alexa-workflow-tool-${name}`,
  name: `Tool ${name}`, type: '@n8n/n8n-nodes-langchain.toolWorkflow', typeVersion: 1.2,
  position: [1100 + (index % 3) * 260, 500 + Math.floor(index / 3) * 180],
});

const tools = [
  workflowTool('google_workspace', 'Gmail, Calendar, Drive, Sheets et Docs. query en français.', 'R0zLmtopBTXZnHPm', 0),
  workflowTool('cms_schedule', 'Blogs, planification et CMS. query en français.', 'NyoCm0tLVZtfZUJb', 1),
  httpTool('search_prospects', 'Recherche universelle de prospects de tout secteur.', 'https://n8n-ajs5.onrender.com/webhook/lead-gen-agent', "={{ JSON.stringify({ message: $fromAI('request','demande complète','string'), query: $fromAI('request','demande complète','string'), limit: $fromAI('limit','nombre de résultats','number') || 20, account: 'kandeke' }) }}", 2),
  httpTool('search_google_maps', 'Recherche d’entreprises sur Google Maps.', 'https://n8n-ajs5.onrender.com/webhook/lead-gen-gmaps', "={{ JSON.stringify({ query: $fromAI('query','activité et localisation','string'), location: $fromAI('location','ville ou pays','string'), limit: $fromAI('limit','nombre de résultats','number') || 20 }) }}", 3),
  httpTool('search_web', 'Recherche web pour compléter les informations publiques.', 'https://n8n-ajs5.onrender.com/webhook/lead-gen-web', "={{ JSON.stringify({ query: $fromAI('query','requête web','string'), limit: $fromAI('limit','nombre de résultats','number') || 20 }) }}", 4),
  httpTool('prepare_email_campaign', 'Prépare des emails personnalisés sans les envoyer.', 'https://n8n-ajs5.onrender.com/webhook/lead-gen-campaign', "={{ JSON.stringify({ request: $fromAI('request','objectif','string'), audience: $fromAI('audience','liste de prospects','string'), subject: $fromAI('subject','objet','string'), tone: $fromAI('tone','ton','string') || 'professionnel' }) }}", 5),
  httpTool('job_offers', 'Recherche les offres d’emploi pertinentes.', 'https://ai-growth-partner.onrender.com/api/hireme/offers', "={{ JSON.stringify({ country: $fromAI('country','pays','string') || 'Burundi', q: $fromAI('query','métier','string'), limit: $fromAI('limit','nombre','number') || 20 }) }}", 6),
  httpTool('publish_content', 'Prépare ou publie du contenu via le workflow configuré.', 'https://n8n-ajs5.onrender.com/webhook/kora-article-publish', "={{ JSON.stringify({ title: $fromAI('title','titre','string'), content: $fromAI('content','contenu','string'), platforms: $fromAI('platforms','plateformes','string'), confirm: $fromAI('confirm','confirmation','boolean') || false }) }}", 7),
];

const adminTool = httpTool('site_admin', 'Administre config, blogs, connaissances, statistiques et synchronisation.', 'https://ai-growth-partner.onrender.com/api/admin/alexa', "={{ JSON.stringify({ action: $fromAI('action','action admin','string'), payload: JSON.parse($fromAI('payload','payload JSON','string') || '{}'), confirm: $fromAI('confirm','confirmation','boolean') || false }) }}", 8, { authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth' });
adminTool.credentials = { httpHeaderAuth: { id: adminCredentialId, name: 'Kora Agency Admin API' } };
tools.push(adminTool);

for (const candidate of tools) {
  const existing = nodes.find((node) => node.name === candidate.name);
  if (existing) Object.assign(existing, candidate); else nodes.push(candidate);
  connections[candidate.name] = { ai_tool: [[{ node: 'AI Agent', type: 'ai_tool', index: 0 }]] };
}

connections['Need AI?'] = { main: [[{ node: 'AI Agent', type: 'main', index: 0 }], [{ node: 'Save Memory', type: 'main', index: 0 }]] };
connections['AI Agent'] = { main: [[{ node: 'Normalize Out', type: 'main', index: 0 }]] };
connections['OpenRouter Chat Model'] = { ai_languageModel: [[{ node: 'AI Agent', type: 'ai_languageModel', index: 0 }]] };
connections['Simple Memory'] = { ai_memory: [[{ node: 'AI Agent', type: 'ai_memory', index: 0 }]] };

await api('PUT', `/api/v1/workflows/${workflowId}`, { name: workflow.name, nodes, connections, settings: workflow.settings || {}, staticData: workflow.staticData || null });
try { await api('POST', `/api/v1/workflows/${workflowId}/activate`); } catch { await api('PATCH', `/api/v1/workflows/${workflowId}`, { active: true }); }
console.log('Agent Principal mis à jour avec AI Agent, mémoire et outils.');
