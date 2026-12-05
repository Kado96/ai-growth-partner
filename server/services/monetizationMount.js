const path = require('path');
const fs = require('fs');

let createMonetization;
let mountMonetization;
try {
  const localPkg = path.resolve(__dirname, '..', '..', '..', 'jarvis-universal-monetization', 'src');
  ({ createMonetization, mountMonetization } = require(localPkg));
} catch {
  // Fallback production (Render) si le package externe n'est pas monté
  createMonetization = () => ({
    checkoutOffer: async () => ({ ok: false, error: 'Monétisation externe non configurée' }),
  });
  mountMonetization = () => {};
}
const { User } = require('../models/hiremeAssociations');
const { activatePremium } = require('./hiremePlanService');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const catalogFileCandidate = path.join(dataDir, 'monetization-catalog.json');
const catalogFile = fs.existsSync(catalogFileCandidate)
  ? catalogFileCandidate
  : path.join(__dirname, '..', '..', 'monetization', 'catalog.json');

function createHireMeMonetization() {
  return createMonetization({
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:8080',
    catalogFile,
    transactionsFile: path.join(dataDir, 'afripay-transactions.json'),
    subscriptionsFile: path.join(dataDir, 'monetization-subscriptions.json'),
    getDownloadUrl: async () => null,
    onSuccess: async (txn) => {
      console.log('[HireMe Monetization] SUCCESS', txn.id, txn.mode, txn.email);
    },
    onSubscriptionActivated: async (sub, offer) => {
      console.log('[HireMe Monetization] SUB ACTIVE', sub?.id, offer?.code, sub?.email);
      try {
        const email = (sub?.email || sub?.customerEmail || '').toLowerCase().trim();
        if (!email) return;
        const user = await User.findOne({ where: { email } });
        if (!user) {
          console.warn('[HireMe Monetization] User not found for', email);
          return;
        }
        const planCode = offer?.code || (offer?.id === 'hireme_student' ? 'PREMIUM_STUDENT' : (offer?.id === 'hireme_standard' ? 'PREMIUM_STANDARD' : 'PREMIUM'));
        if (['PREMIUM', 'PREMIUM_STUDENT', 'PREMIUM_STANDARD'].includes(planCode) || offer?.id === 'plan_premium' || offer?.id === 'hireme_student' || offer?.id === 'hireme_standard') {
          activatePremium(user, offer.durationDays || 30, planCode);
          await user.save();
          console.log('[HireMe Monetization] Plan', planCode, 'activated for', email, 'until', user.planEndsAt);
        }
      } catch (err) {
        console.error('[HireMe Monetization] onSubscriptionActivated error', err.message);
      }
    },
    sendEmailNotification: async (email, txnId, status) => {
      console.log('[HireMe Monetization] email notify', email, txnId, status);
      return { success: true };
    },
  });
}

let sharedMonetization = null;

function getHireMeMonetization() {
  if (!sharedMonetization) {
    sharedMonetization = createHireMeMonetization();
  }
  return sharedMonetization;
}

function mountHireMeMonetization(app) {
  const express = require('express');
  const monetization = getHireMeMonetization();

  // Patch sandbox : si l'appId est un credential de test, on wrappe le checkout
  // pour retourner un fallback manuel au lieu de rediriger vers AfriPay.
  const isSandbox = (process.env.AFRIPAY_APP_ID || '').startsWith('test_');
  if (isSandbox) {
    const originalCheckout = monetization.checkoutOffer.bind(monetization);
    monetization.checkoutOffer = async (body) => {
      try {
        return await originalCheckout(body);
      } catch (err) {
        console.warn('[HireMe Monetization] Sandbox fallback déclenché :', err.message);
        return {
          success: true,
          message: 'Paiement manuel en cours. Notre équipe vous contactera sous 24h.',
          orderId: 'MANUAL-' + Date.now(),
        };
      }
    };
  }

  // On passe explicitement le Router pour garantir la compatibilité
  mountMonetization(app, monetization, { prefix: '/api', ensureBodyParsers: false, Router: express.Router });
  console.log('[INIT] HireMe monetization montée (/api/monetization + /api/payment)');
  return monetization;
}

module.exports = { createHireMeMonetization, mountHireMeMonetization, getHireMeMonetization };
