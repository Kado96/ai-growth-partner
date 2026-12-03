const nodemailer = require('nodemailer');
const { sendWhatsAppTo } = require('./whatsappService');
const { HireMeNotification } = require('../models/hiremeAssociations');

function getTransporter() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

/**
 * Vérifie si une notification a déjà été envoyée avec succès pour cet utilisateur, cette offre et ce canal.
 */
async function hasAlreadyNotified(userId, jobOfferId, channel) {
  if (!userId || !jobOfferId || !channel) return false;
  const existing = await HireMeNotification.findOne({
    where: {
      userId,
      jobOfferId,
      channel,
      status: 'sent',
    },
  });
  return Boolean(existing);
}

/**
 * Envoie un email de matching après vérification anti-doublon dans HireMeNotification.
 * Dès l'envoi réussi, enregistre l'entrée correspondante dans HireMeNotification.
 */
async function sendMatchEmail(user, offer, score, matchId = null) {
  if (!user?.email || !user.emailNotifConsent) {
    return false;
  }

  // Vérification anti-doublon en base de données
  const alreadySent = await hasAlreadyNotified(user.id, offer.id, 'email');
  if (alreadySent) {
    console.log(`[HIREME_EMAIL_DEDUP] Notification email déjà envoyée à ${user.id} pour l'offre ${offer.id}`);
    return false;
  }

  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[HIREME_EMAIL] EMAIL_USER/PASS manquants — email non envoyé');
    return false;
  }

  const subject = `Opportunité Burundi : ${offer.title}`;
  const html = `
    <p>Bonjour ${user.firstName || ''},</p>
    <p>Une opportunité correspond à ton profil (score <strong>${Math.round(score)}</strong>).</p>
    <ul>
      <li><strong>Poste :</strong> ${offer.title}</li>
      <li><strong>Organisation :</strong> ${offer.organization || '—'}</li>
      <li><strong>Lieu :</strong> ${offer.location || 'Burundi'}</li>
      <li><strong>Type :</strong> ${offer.contractType || offer.category || '—'}</li>
      ${offer.deadlineAt ? `<li><strong>Deadline :</strong> ${new Date(offer.deadlineAt).toLocaleDateString('fr-BI')}</li>` : ''}
    </ul>
    ${offer.applyUrl ? `<p><a href="${offer.applyUrl}">Voir l'annonce originale</a></p>` : ''}
    <p style="color:#666;font-size:12px">Opportunités Burundi — Kora Agency</p>
  `;

  try {
    await transporter.sendMail({
      from: `"Opportunités Burundi" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject,
      html,
    });

    // Enregistrement immédiat dans HireMeNotification avec canal et offerId
    await HireMeNotification.create({
      userId: user.id,
      jobOfferId: offer.id,
      matchId: matchId || null,
      channel: 'email',
      title: offer.title,
      body: `${offer.organization || ''} — score ${Math.round(score)}`,
      payload: { score, applyUrl: offer.applyUrl },
      sentAt: new Date(),
      status: 'sent',
    });

    return true;
  } catch (err) {
    console.error('[HIREME_EMAIL]', err.message);
    return false;
  }
}

/**
 * Envoie une notification WhatsApp après vérification anti-doublon dans HireMeNotification.
 * Dès l'envoi réussi, enregistre l'entrée correspondante dans HireMeNotification.
 */
async function sendMatchWhatsApp(user, offer, score, matchId = null) {
  if (!user?.phone || !user.whatsappNotifConsent) {
    return false;
  }

  // Vérification anti-doublon en base de données
  const alreadySent = await hasAlreadyNotified(user.id, offer.id, 'whatsapp');
  if (alreadySent) {
    console.log(`[HIREME_WA_DEDUP] Notification WhatsApp déjà envoyée à ${user.id} pour l'offre ${offer.id}`);
    return false;
  }

  const lines = [
    `Opportunités Burundi — score ${Math.round(score)}`,
    `${offer.title}`,
    offer.organization ? `Org: ${offer.organization}` : null,
    offer.location ? `Lieu: ${offer.location}` : null,
    offer.deadlineAt
      ? `Deadline: ${new Date(offer.deadlineAt).toLocaleDateString('fr-BI')}`
      : null,
    offer.applyUrl || null,
  ].filter(Boolean);

  const sent = await sendWhatsAppTo(user.phone, lines.join('\n'));
  if (sent) {
    // Enregistrement immédiat dans HireMeNotification avec canal et offerId
    await HireMeNotification.create({
      userId: user.id,
      jobOfferId: offer.id,
      matchId: matchId || null,
      channel: 'whatsapp',
      title: offer.title,
      body: `${offer.organization || ''} — score ${Math.round(score)}`,
      payload: { score, applyUrl: offer.applyUrl },
      sentAt: new Date(),
      status: 'sent',
    });
    return true;
  }

  return false;
}

/**
 * Fonction unifiée de notification automatique pour un match qualifié (score >= 70).
 * Déclenche WhatsApp et/ou Email selon les consentements et coordonnées de l'utilisateur.
 */
async function notifyQualifiedMatch(user, offer, score, matchId = null) {
  if (score < 70) {
    return { email: false, whatsapp: false, skipped: 'Score < 70' };
  }

  const results = { email: false, whatsapp: false };

  // 1. WhatsApp si user.whatsappNotifConsent et user.phone
  if (user?.whatsappNotifConsent && user?.phone) {
    results.whatsapp = await sendMatchWhatsApp(user, offer, score, matchId);
  }

  // 2. Email si user.emailNotifConsent et user.email
  if (user?.emailNotifConsent && user?.email) {
    results.email = await sendMatchEmail(user, offer, score, matchId);
  }

  return results;
}

module.exports = {
  sendMatchEmail,
  sendMatchWhatsApp,
  notifyQualifiedMatch,
  hasAlreadyNotified,
};

