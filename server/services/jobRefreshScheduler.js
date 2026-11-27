const { runJobCollection } = require('./jobCollectService');
const { runMatchingForAllValidated } = require('./matchingService');

/**
 * PLANIFICATION HORAIRE BURUNDI (UTC+2) :
 * L'utilisateur a exigé que le scraping complet s'exécute tous les jours à :
 * - 06h00 pile heure locale Burundi (soit 04h00 UTC)
 * - 18h00 pile heure locale Burundi (soit 16h00 UTC)
 * Cron équivalent standard : 0 4,16 * * * (UTC) ou 0 6,18 * * * (Burundi UTC+2)
 */

let dailyTimer = null;
let intervalTimer = null;
let running = false;

async function executeCollectionRoutine(triggerSource = 'SCHEDULED') {
  if (running) {
    console.log(`[HIREME_SCHED] skip (${triggerSource}) — collecte déjà en cours`);
    return;
  }
  running = true;
  console.log(`\n======================================================`);
  console.log(`⏰ [HIREME_SCHED] DÉCLENCHEMENT COLLECTE [${triggerSource}] à ${new Date().toISOString()}`);
  console.log(`======================================================`);

  try {
    const collect = await runJobCollection();
    try {
      console.log(`[HIREME_SCHED] Lancement du matching post-collecte (nouvelles offres: ${collect?.totalCreated || 0})`);
      await runMatchingForAllValidated();
    } catch (err) {
      console.warn('[HIREME_SCHED] matching error:', err.message);
    }
  } catch (err) {
    console.error('[HIREME_SCHED] Erreur collecte:', err.message);
  } finally {
    running = false;
  }
}

/**
 * Calcule le délai en millisecondes jusqu'à la prochaine occurrence (06h00 ou 18h00 Burundi UTC+2)
 */
function getMsUntilNextBurundiTargetTime() {
  const now = new Date();
  
  // Heures cibles en UTC : 04h00 et 16h00
  const targetsUtcHours = [4, 16];
  const candidates = [];

  for (const h of targetsUtcHours) {
    const d = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      h, 0, 0, 0
    ));
    if (d.getTime() > now.getTime()) {
      candidates.push(d);
    } else {
      // Prochaine occurrence demain
      const tomorrow = new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
        h, 0, 0, 0
      ));
      candidates.push(tomorrow);
    }
  }

  candidates.sort((a, b) => a.getTime() - b.getTime());
  const nextRun = candidates[0];
  const diff = nextRun.getTime() - now.getTime();
  return { diff, nextRun };
}

/**
 * Programme la prochaine exécution quotidienne précise à 06h00 ou 18h00 Burundi
 */
function scheduleNextDailyRun() {
  const { diff, nextRun } = getMsUntilNextBurundiTargetTime();
  const burundiHour = (nextRun.getUTCHours() + 2) % 24;
  console.log(`[HIREME_SCHED] Prochaine exécution quotidienne planifiée pour ${nextRun.toISOString()} (soit ${burundiHour}h00 heure de Bujumbura / UTC+2 dans ${Math.round(diff / 60000)} minutes)`);

  dailyTimer = setTimeout(async () => {
    await executeCollectionRoutine(`BURUNDI_TIME_${burundiHour}H00`);
    scheduleNextDailyRun();
  }, diff);
}

function startJobRefreshScheduler() {
  if (process.env.HIREME_REFRESH_DISABLED === '1') {
    console.log('[HIREME_SCHED] désactivé (HIREME_REFRESH_DISABLED=1)');
    return;
  }

  // 1. Initialiser le cron quotidien 06h00 & 18h00 Burundi
  scheduleNextDailyRun();

  // 2. Rafraîchissement automatique d'actualisation toutes les 1 heure (3600s)
  const intervalMs = Number(process.env.HIREME_REFRESH_MS) || (60 * 60 * 1000);
  console.log(`[HIREME_SCHED] Rafraîchissement automatique actif toutes les 1 heure (${Math.round(intervalMs / 60000)} minutes)`);
  intervalTimer = setInterval(() => {
    executeCollectionRoutine('HOURLY_POLL');
  }, intervalMs);

  // 3. Passe rapide d'amorçage au démarrage (après 5s) si demandé ou si base vide
  setTimeout(() => {
    executeCollectionRoutine('SERVER_STARTUP');
  }, 5000);
}

function stopJobRefreshScheduler() {
  if (dailyTimer) clearTimeout(dailyTimer);
  if (intervalTimer) clearInterval(intervalTimer);
  dailyTimer = null;
  intervalTimer = null;
}

module.exports = {
  startJobRefreshScheduler,
  stopJobRefreshScheduler,
  executeCollectionRoutine,
  getMsUntilNextBurundiTargetTime,
  tick: () => executeCollectionRoutine('MANUAL_TICK'),
};
