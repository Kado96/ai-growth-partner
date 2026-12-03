const { GRACE_DAYS, PLAN_FEATURES } = require('../middleware/hiremeAuth');

function activatePremium(user, durationDays = 30, planCode = 'PREMIUM') {
  const now = new Date();
  const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
  const graceEndsAt = new Date(endsAt.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
  user.planCode = planCode || 'PREMIUM';
  user.planEndsAt = endsAt;
  user.planGraceEndsAt = graceEndsAt;
  return user;
}

function downgradeToFree(user) {
  user.planCode = 'FREE';
  return user;
}

function canReceiveMatchedOffer(user, planCode) {
  const features = PLAN_FEATURES[planCode] || PLAN_FEATURES.FREE;
  if (features.matchedOffersPerMonth === -1) return true;
  return (user.matchedOffersUsedMonth || 0) < features.matchedOffersPerMonth;
}

function consumeMatchedOfferQuota(user) {
  user.matchedOffersUsedMonth = (user.matchedOffersUsedMonth || 0) + 1;
  return user;
}

module.exports = {
  activatePremium,
  downgradeToFree,
  canReceiveMatchedOffer,
  consumeMatchedOfferQuota,
};
