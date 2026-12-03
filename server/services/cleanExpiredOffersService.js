/**
 * cleanExpiredOffersService.js
 * Algorithme d'archivage des offres expirées (Soft Delete).
 *
 * Règle :
 * - Compare la date limite (deadlineAt) avec la date du jour.
 * - Prend la fin de journée de référence (23:59:59.999) pour ne pas invalider une offre le jour même de son échéance.
 * - Passe `isActive: false` (Soft-delete) : l'offre disparaît instantanément du frontend et des filtres
 *   tout en conservant l'historique et la traçabilité.
 */

const { Op } = require('sequelize');
const { JobOffer } = require('../models/hiremeAssociations');

async function cleanExpiredOffers() {
  const now = new Date();
  // Début de journée courante : toute deadline strictement antérieure à aujourd'hui 00:00:00 est passée
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  console.log(`[CLEAN_EXPIRED] Analyse des offres expirées antérieures au ${startOfToday.toISOString()}...`);

  try {
    // 1. Détecter les offres actives ayant une date limite dépassée
    const expiredOffers = await JobOffer.findAll({
      where: {
        isActive: true,
        deadlineAt: {
          [Op.ne]: null,
          [Op.lt]: startOfToday,
        },
      },
      attributes: ['id', 'title', 'sourceName', 'deadlineAt'],
    });

    if (expiredOffers.length === 0) {
      console.log('[CLEAN_EXPIRED] Aucune offre expirée à désactiver.');
      return { count: 0, expiredOffers: [] };
    }

    console.log(`[CLEAN_EXPIRED] ${expiredOffers.length} offre(s) expirée(s) trouvée(s). Désactivation en cours...`);

    // 2. Mise à jour groupée : passer isActive = false
    const [updatedCount] = await JobOffer.update(
      { isActive: false },
      {
        where: {
          id: {
            [Op.in]: expiredOffers.map((o) => o.id),
          },
        },
      }
    );

    console.log(`[CLEAN_EXPIRED] ✅ ${updatedCount} offre(s) archivée(s) avec succès (isActive: false).`);

    return {
      count: updatedCount,
      expiredOffers: expiredOffers.map((o) => ({
        id: o.id,
        title: o.title,
        sourceName: o.sourceName,
        deadlineAt: o.deadlineAt,
      })),
    };
  } catch (err) {
    console.error('[CLEAN_EXPIRED] Erreur lors de l\'archivage des offres expirées :', err.message);
    throw err;
  }
}

module.exports = { cleanExpiredOffers };
