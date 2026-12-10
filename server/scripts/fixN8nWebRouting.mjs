import fs from 'node:fs';

const env = Object.fromEntries(
  fs.readFileSync('E:/Application/jarvis-starter-kit/.env', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=');
      return [line.slice(0, separator), line.slice(separator + 1)];
    }),
);

const baseUrl = (env.N8N_BASE_URL || 'https://n8n-ajs5.onrender.com').replace(/\/$/, '');
const headers = { 'X-N8N-API-KEY': env.N8N_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' };

const api = async (method, route, body) => {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${route} ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
};

const workflowId = 'FJgLP5okjyL2HVb5';
const result = await api('GET', `/api/v1/workflows/${workflowId}`);
const workflow = result.data || result;
const normalizeOut = workflow.nodes.find((node) => node.name === 'Normalize Out');
if (!normalizeOut) throw new Error('Nœud Normalize Out introuvable.');

normalizeOut.parameters = {
  ...(normalizeOut.parameters || {}),
  jsCode: `const item = $input.first().json || {};
let sourceChannel = 'whatsapp';
try { sourceChannel = $('Alexa Normalize').item?.json?.channel || sourceChannel; } catch {}
const output = item.response || item.output || item.reply || JSON.stringify(item);
return [{ json: { ...item, output: String(output).slice(0, 3500), channel: item.channel || sourceChannel } }];`,
};

await api('PUT', `/api/v1/workflows/${workflowId}`, {
  name: workflow.name,
  nodes: workflow.nodes,
  connections: workflow.connections,
  settings: workflow.settings || {},
  staticData: workflow.staticData || null,
});
try { await api('POST', `/api/v1/workflows/${workflowId}/activate`); } catch {}
console.log('Routage web Alexa corrigé.');
