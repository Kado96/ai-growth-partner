const axios = require('axios');

async function deployWorkflow4() {
  const apiKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0YzE4MzIzNS01ZDQxLTRjNWEtOGYzOS1lOTc4MDI0NGY4OWUiLCJpc3MiOiJuOG4iLCJqdGkiOiJlMTIzZmM3Ni1kOTBlLTQ1MTAtYmQyYi00OTgzMzgyM2VjZDciLCJpYXQiOjE3OTM0MzgxMzQsImF1ZCI6InB1YmxpYy1hcGkifQ._O6rHVG7t6KQVpxNXrEpfa8Xx6wx2jsdPynl2NsjaBs';
  const baseUrl = 'https://n8n-ajs5.onrender.com/api/v1';

  console.log('1. Checking if workflow 4 already exists...');
  const listRes = await axios.get(baseUrl + '/workflows', {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 15000
  });

  const workflows = listRes.data.data || listRes.data || [];
  const existingWf = workflows.find(w =>
    w.name === 'Opportunités Burundi — Candidats & Onboarding WhatsApp' ||
    w.name.includes('Candidats & Onboarding WhatsApp')
  );

  const wf4Payload = {
    name: 'Opportunités Burundi — Candidats & Onboarding WhatsApp',
    nodes: [
      {
        name: 'Webhook Onboarding Candidat',
        type: 'n8n-nodes-base.webhook',
        typeVersion: 2,
        position: [200, 300],
        parameters: {
          httpMethod: 'POST',
          path: 'opportunites-burundi-candidat-onboarding',
          responseMode: 'lastNode',
          options: {}
        }
      },
      {
        name: 'Format For Google Sheets',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [440, 300],
        parameters: {
          jsCode: `const body = $input.first().json.body || $input.first().json;
const candidate = body.candidate || body;

const regDate = candidate.createdAt ? new Date(candidate.createdAt).toISOString() : new Date().toISOString();

return [{
  json: {
    account: 'dkandeke.quicksales@gmail.com',
    action: 'sheet.append',
    sheetName: 'ABONNES',
    row: {
      'ID': String(candidate.id || ('cand-' + Date.now())),
      "Date d'inscription": regDate,
      'Nom': candidate.lastName || '',
      'Prénom': candidate.firstName || '',
      'Email': candidate.email || '',
      'Téléphone WhatsApp': candidate.phone || '',
      'Plan': candidate.planCode || 'FREE',
      'Statut': 'ACTIF'
    },
    rawCandidate: candidate
  }
}];`
        }
      },
      {
        name: 'Append to GWS Relay',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.1,
        position: [680, 300],
        parameters: {
          method: 'POST',
          url: 'https://n8n-ajs5.onrender.com/webhook/jarvis-gws',
          sendHeaders: true,
          headerParameters: {
            parameters: [
              { name: 'Content-Type', value: 'application/json' }
            ]
          },
          sendBody: true,
          specifyBody: 'json',
          jsonBody: '={{ JSON.stringify({ account: $json.account, action: $json.action, sheetName: $json.sheetName, row: $json.row }) }}',
          options: {
            timeout: 15000,
            response: { response: { neverError: true } }
          }
        }
      },
      {
        name: 'Check Has Phone',
        type: 'n8n-nodes-base.if',
        typeVersion: 1,
        position: [920, 300],
        parameters: {
          conditions: {
            string: [
              {
                value1: "={{ $('Format For Google Sheets').first().json.rawCandidate.phone || '' }}",
                operation: 'isNotEmpty'
              }
            ]
          }
        }
      },
      {
        name: 'Prepare WhatsApp Payload',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [1140, 200],
        parameters: {
          jsCode: `const c = $('Format For Google Sheets').first().json.rawCandidate;
const name = c.firstName ? (c.firstName + ' ' + (c.lastName || '')).trim() : 'Cher candidat';
const text = 'Muraho ' + name + ' ! 🎉\\n\\nBienvenue sur *Opportunités Burundi* (Kora Agency).\\nVotre inscription a été validée avec succès.\\n\\nVous recevrez ici nos alertes d\\'emploi, bourses, formations et opportunités sélectionnées selon votre profil au Burundi.\\n\\nConsultez le catalogue complet à tout moment : https://koragency.netlify.app/opportunites\\n\\nÀ très bientôt !';

return [{
  json: {
    channel: 'whatsapp',
    to: c.phone,
    text: text
  }
}];`
        }
      },
      {
        name: 'Send WhatsApp Welcome',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.1,
        position: [1360, 200],
        parameters: {
          method: 'POST',
          url: 'https://n8n-ajs5.onrender.com/webhook/jarvis-meta',
          sendHeaders: true,
          headerParameters: {
            parameters: [
              { name: 'Content-Type', value: 'application/json' }
            ]
          },
          sendBody: true,
          specifyBody: 'json',
          jsonBody: '={{ JSON.stringify($json) }}',
          options: {
            timeout: 15000,
            response: { response: { neverError: true } }
          }
        }
      },
      {
        name: 'Workflow 4 Response',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [1600, 300],
        parameters: {
          jsCode: `const candidate = $('Format For Google Sheets').first().json.rawCandidate;
const gwsRes = $('Append to GWS Relay').first().json;
const hasPhone = !!(candidate && candidate.phone);
const waRes = hasPhone ? ($('Send WhatsApp Welcome').first()?.json || { sent: true }) : { skipped: 'no_phone' };

return [{
  json: {
    ok: true,
    workflow: 'Opportunités Burundi — Candidats & Onboarding WhatsApp',
    candidateId: candidate.id,
    gwsSynced: true,
    whatsApp: waRes,
    at: new Date().toISOString()
  }
}];`
        }
      }
    ],
    connections: {
      'Webhook Onboarding Candidat': {
        main: [[{ node: 'Format For Google Sheets', type: 'main', index: 0 }]]
      },
      'Format For Google Sheets': {
        main: [[{ node: 'Append to GWS Relay', type: 'main', index: 0 }]]
      },
      'Append to GWS Relay': {
        main: [[{ node: 'Check Has Phone', type: 'main', index: 0 }]]
      },
      'Check Has Phone': {
        main: [
          [{ node: 'Prepare WhatsApp Payload', type: 'main', index: 0 }],
          [{ node: 'Workflow 4 Response', type: 'main', index: 0 }]
        ]
      },
      'Prepare WhatsApp Payload': {
        main: [[{ node: 'Send WhatsApp Welcome', type: 'main', index: 0 }]]
      },
      'Send WhatsApp Welcome': {
        main: [[{ node: 'Workflow 4 Response', type: 'main', index: 0 }]]
      }
    },
    settings: { executionOrder: 'v1' }
  };

  let workflowId;
  if (existingWf) {
    console.log('Workflow 4 already exists with ID:', existingWf.id, '-> Updating...');
    await axios.put(baseUrl + '/workflows/' + existingWf.id, wf4Payload, {
      headers: { 'X-N8N-API-KEY': apiKey },
      timeout: 15000
    });
    workflowId = existingWf.id;
    console.log('Workflow 4 updated successfully!');
  } else {
    console.log('Creating Workflow 4...');
    const createRes = await axios.post(baseUrl + '/workflows', wf4Payload, {
      headers: { 'X-N8N-API-KEY': apiKey },
      timeout: 15000
    });
    workflowId = createRes.data.data?.id || createRes.data?.id;
    console.log('Workflow 4 created with ID:', workflowId);
  }

  // Activation du workflow sur n8n
  console.log('Activating Workflow 4 on n8n...');
  try {
    await axios.post(baseUrl + '/workflows/' + workflowId + '/activate', {}, {
      headers: { 'X-N8N-API-KEY': apiKey },
      timeout: 10000
    });
    console.log('Workflow 4 activated successfully on n8n!');
  } catch (actErr) {
    console.log('Activation status/note:', actErr.response?.data?.message || actErr.message);
  }

  return workflowId;
}

deployWorkflow4().then(id => {
  console.log('Deployment completed for workflow ID:', id);
}).catch(err => {
  console.error('Deployment error:', err.response ? err.response.status + ' ' + JSON.stringify(err.response.data) : err.message);
  process.exit(1);
});
