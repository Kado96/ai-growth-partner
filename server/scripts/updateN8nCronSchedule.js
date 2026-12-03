const axios = require('axios');

async function updateN8nCronSchedule() {
  const apiKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0YzE4MzIzNS01ZDQxLTRjNWEtOGYzOS1lOTc4MDI0NGY4OWUiLCJpc3MiOiJuOG4iLCJqdGkiOiJlMTIzZmM3Ni1kOTBlLTQ1MTAtYmQyYi00OTgzMzgyM2VjZDciLCJpYXQiOjE3OTM0MzgxMzQsImF1ZCI6InB1YmxpYy1hcGkifQ._O6rHVG7t6KQVpxNXrEpfa8Xx6wx2jsdPynl2NsjaBs';
  const baseUrl = 'https://n8n-ajs5.onrender.com/api/v1';
  const workflowId = 'BhSLI3yN3F66x00n';

  console.log(`1. Récupération du workflow Master Collecte (${workflowId})...`);
  const getRes = await axios.get(`${baseUrl}/workflows/${workflowId}`, {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 15000
  });

  const wf = getRes.data.data || getRes.data;
  console.log(`Workflow trouvé : "${wf.name}"`);

  // Recherche du nœud Schedule Trigger
  const schedNodeIdx = wf.nodes.findIndex(n =>
    n.type === 'n8n-nodes-base.scheduleTrigger' ||
    n.name.toLowerCase().includes('cron')
  );

  if (schedNodeIdx === -1) {
    throw new Error('Nœud scheduleTrigger introuvable dans le workflow.');
  }

  const oldNode = wf.nodes[schedNodeIdx];
  console.log('Ancien nœud de planification :', oldNode.name, JSON.stringify(oldNode.parameters));

  // Mise à jour vers 2 déclenchements journaliers : 07h00 et 18h00 Burundi (UTC+2) -> 05:00 et 16:00 UTC
  // Cron expression: 0 5,16 * * *
  wf.nodes[schedNodeIdx] = {
    ...oldNode,
    name: 'Cron 07h et 18h Burundi (UTC+2)',
    parameters: {
      rule: {
        interval: [
          {
            field: 'cronExpression',
            expression: '0 5,16 * * *'
          }
        ]
      }
    }
  };

  // Mise à jour des connexions si le nom du nœud a changé
  if (oldNode.name !== wf.nodes[schedNodeIdx].name) {
    const oldName = oldNode.name;
    const newName = wf.nodes[schedNodeIdx].name;
    if (wf.connections[oldName]) {
      wf.connections[newName] = wf.connections[oldName];
      delete wf.connections[oldName];
    }
  }

  console.log('2. Envoi de la mise à jour à n8n...');
  const updateRes = await axios.put(`${baseUrl}/workflows/${workflowId}`, {
    name: wf.name,
    nodes: wf.nodes,
    connections: wf.connections,
    settings: wf.settings
  }, {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 15000
  });

  console.log('Workflow Master mis à jour avec succès !');

  // Réactivation / vérification de l'activation
  console.log('3. Activation du workflow Master sur n8n...');
  try {
    await axios.post(`${baseUrl}/workflows/${workflowId}/activate`, {}, {
      headers: { 'X-N8N-API-KEY': apiKey },
      timeout: 10000
    });
    console.log('Workflow Master réactivé avec succès !');
  } catch (actErr) {
    console.log('Note activation :', actErr.response?.data?.message || actErr.message);
  }

  // Vérification finale
  const verifyRes = await axios.get(`${baseUrl}/workflows/${workflowId}`, {
    headers: { 'X-N8N-API-KEY': apiKey },
    timeout: 10000
  });
  const verifiedWf = verifyRes.data.data || verifyRes.data;
  const verifiedSched = verifiedWf.nodes.find(n => n.type === 'n8n-nodes-base.scheduleTrigger');
  console.log('Vérification du cron déployé :', verifiedSched.name, JSON.stringify(verifiedSched.parameters));
  console.log('Statut actif :', verifiedWf.active);
}

updateN8nCronSchedule().then(() => {
  console.log('Mise à jour du cron n8n terminée avec succès.');
}).catch(err => {
  console.error('Erreur lors de la mise à jour du cron :', err.response ? err.response.status + ' ' + JSON.stringify(err.response.data) : err.message);
  process.exit(1);
});
