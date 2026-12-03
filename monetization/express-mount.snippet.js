/**
 * Coller / adapter dans ton backend Express.
 * Module: jarvis-universal-monetization (wrappe jarvis-universal-afripay)
 */
const path = require('path');
const {
  createMonetization,
  mountMonetization,
} = require('E:/Application/jarvis-starter-kit/deliverables/application/jarvis-universal-monetization/src');

const monetization = createMonetization({
  frontendUrl: process.env.FRONTEND_URL,
  catalogFile: path.join(__dirname, 'data', 'monetization-catalog.json'),
  transactionsFile: path.join(__dirname, 'data', 'afripay-transactions.json'),
  subscriptionsFile: path.join(__dirname, 'data', 'monetization-subscriptions.json'),
  getDownloadUrl: async (txn) =>
    process.env.PRODUCT_DOWNLOAD_URL ||
    txn?.metadata?.downloadUrl ||
    null,
  onSuccess: async (txn) => {
    console.log('[Monetization] SUCCESS', txn.id, txn.mode, txn.payment_method);
  },
  onSubscriptionActivated: async (sub, offer) => {
    console.log('[Monetization] SUB ACTIVE', sub.id, offer.code);
  },
  sendEmailNotification: async (email, txnId, status) => {
    return { success: true };
  },
});

// Sur ton app Express existante :
// mountMonetization(app, monetization, { prefix: '/api' });

module.exports = { monetization, mountMonetization };
