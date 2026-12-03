const axios = require('axios');

async function deployWorkflow3() {
  const apiKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0YzE4MzIzNS01ZDQxLTRjNWEtOGYzOS1lOTc4MDI0NGY4OWUiLCJpc3MiOiJuOG4iLCJqdGkiOiJlMTIzZmM3Ni1kOTBlLTQ1MTAtYmQyYi00OTgzMzgyM2VjZDciLCJpYXQiOjE3OTM0MzgxMzQsImF1ZCI6InB1YmxpYy1hcGkifQ._O6rHVG7t6KQVpxNXrEpfa8Xx6wx2jsdPynl2NsjaBs';
  const baseUrl = 'https://n8n-ajs5.onrender.com/api/v1';

  console.log('1. Fetching GWS relay workflow bquV2cuL7XB0JSjv...');
  const gwsRes = await axios.get(baseUrl + '/workflows/bquV2cuL7XB0JSjv', {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 10000
  });

  const gwsWf = gwsRes.data.data || gwsRes.data;
  const relayIdx = gwsWf.nodes.findIndex(n => n.name === 'Resolve Account → Relay');
  if (relayIdx !== -1) {
    let code = gwsWf.nodes[relayIdx].parameters.jsCode;
    if (!code.includes('dkandeke.quicksales@gmail.com')) {
      code = code.replace(
        '"quicksales.bi@gmail.com": {',
        '"dkandeke.quicksales@gmail.com": {\n    "url": "https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec",\n    "secret": "jarvis-gws-relay-2026"\n  },\n  "quicksales.bi@gmail.com": {'
      );
      gwsWf.nodes[relayIdx].parameters.jsCode = code;
      await axios.put(baseUrl + '/workflows/bquV2cuL7XB0JSjv', {
        name: gwsWf.name,
        nodes: gwsWf.nodes,
        connections: gwsWf.connections,
        settings: gwsWf.settings
      }, {
        headers: { 'X-N8N-API-KEY': apiKey },
        timeout: 15000
      });
      console.log('Account dkandeke.quicksales@gmail.com successfully added to GWS relay!');
    } else {
      console.log('Account dkandeke.quicksales@gmail.com already present in GWS relay.');
    }
  }

  console.log('2. Creating Workflow 3 (Opportunités Burundi — Sync Admin vers Google Sheets)...');
  const wf3Payload = {
    name: 'Opportunités Burundi — Sync Admin vers Google Sheets',
    nodes: [
      {
        name: 'Webhook Admin Offer',
        type: 'n8n-nodes-base.webhook',
        typeVersion: 1,
        position: [250, 300],
        parameters: {
          httpMethod: 'POST',
          path: 'opportunites-burundi-admin-sync',
          responseMode: 'lastNode',
          options: {}
        }
      },
      {
        name: 'Format For Google Sheets',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [480, 300],
        parameters: {
          jsCode: `const body = $input.first().json.body || $input.first().json;
const offer = body.offer || body;

return [{
  json: {
    account: 'dkandeke.quicksales@gmail.com',
    action: 'sheet.append',
    sheetName: 'Offres',
    row: {
      'Titre du poste': offer.title || '',
      'Organisation': offer.organization || '',
      'Lieu': offer.location || 'Burundi',
      'Type de contrat': offer.contractType || '',
      'Catégorie': offer.category || 'emploi',
      'Description': offer.description || '',
      'Qualifications': offer.qualifications || '',
      'Expérience requise': offer.experienceRequired || '',
      'Date de publication': offer.publishedAt || new Date().toISOString(),
      'Date limite': offer.deadlineAt || '',
      'Lien pour postuler': offer.applyUrl || '',
      'Source': offer.sourceName || 'Kora Admin',
      'Référence': offer.id || ('kora-' + Date.now())
    }
  }
}];`
        }
      },
      {
        name: 'Append to GWS Relay',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.1,
        position: [720, 300],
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
          jsonBody: '={{ JSON.stringify($json) }}',
          options: {
            timeout: 15000,
            response: { response: { neverError: true } }
          }
        }
      },
      {
        name: 'Success Response',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [950, 300],
        parameters: {
          jsCode: 'return [{ json: { ok: true, synced: true, at: new Date().toISOString() } }];'
        }
      }
    ],
    connections: {
      'Webhook Admin Offer': {
        main: [[{ node: 'Format For Google Sheets', type: 'main', index: 0 }]]
      },
      'Format For Google Sheets': {
        main: [[{ node: 'Append to GWS Relay', type: 'main', index: 0 }]]
      },
      'Append to GWS Relay': {
        main: [[{ node: 'Success Response', type: 'main', index: 0 }]]
      }
    },
    settings: { executionOrder: 'v1' }
  };

  const createRes = await axios.post(baseUrl + '/workflows', wf3Payload, {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 15000
  });

  const createdId = createRes.data.data?.id || createRes.data?.id;
  console.log('Workflow 3 successfully created with ID:', createdId);

  // Activation du workflow
  try {
    await axios.post(baseUrl + '/workflows/' + createdId + '/activate', {}, {
      headers: { 'X-N8N-API-KEY': apiKey },
      timeout: 10000
    });
    console.log('Workflow 3 activated successfully!');
  } catch (actErr) {
    console.log('Workflow activation note:', actErr.message);
  }
}

deployWorkflow3().catch(e => {
  console.error('Error in deployWorkflow3:', e.response ? e.response.status + ' ' + JSON.stringify(e.response.data) : e.message);
});
