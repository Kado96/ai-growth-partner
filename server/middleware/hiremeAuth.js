const jwt = require('jsonwebtoken');
const { User } = require('../models/hiremeAssociations');

const JWT_SECRET = process.env.JWT_SECRET || process.env.HIREME_JWT_SECRET || 'hireme_dev_secret_change_me';
const GRACE_DAYS = 3;

function signCandidateToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role || 'candidate' },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

function getMonthKey(date = new Date()) {
  // Africa/Bujumbura = UTC+2 (no DST)
  const shifted = new Date(date.getTime() + 2 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function resolveEffectivePlan(user) {
  const now = new Date();
  const plan = user.planCode;
  const isPremiumPlan = plan === 'PREMIUM_STUDENT' || plan === 'PREMIUM_STANDARD' || plan === 'PREMIUM';

  if (isPremiumPlan) {
    if (user.planEndsAt && now <= new Date(user.planEndsAt)) {
      return { code: plan, status: 'active' };
    }
    if (user.planGraceEndsAt && now <= new Date(user.planGraceEndsAt)) {
      return { code: plan, status: 'grace' };
    }
  }
  return { code: 'FREE', status: 'active' };
}

const PLAN_FEATURES = {
  FREE: {
    maxMonthlyOpportunities: 1,
    cvTailoring: 1,
    cvUpload: true,
    inAppMatches: true,
    whatsapp: false,
    tracking: 'basic',
    matchedOffersPerMonth: 1,
    cvBuilder: false,
    aiCvParse: 0,
  },
  PREMIUM_STUDENT: {
    maxMonthlyOpportunities: -1,
    cvTailoring: -1,
    cvUpload: true,
    inAppMatches: true,
    whatsapp: true,
    tracking: 'full',
    price: 2000,
    matchedOffersPerMonth: -1,
    cvBuilder: true,
    aiCvParse: -1,
  },
  PREMIUM_STANDARD: {
    maxMonthlyOpportunities: -1,
    cvTailoring: -1,
    cvUpload: true,
    inAppMatches: true,
    whatsapp: true,
    tracking: 'full',
    price: 5000,
    matchedOffersPerMonth: -1,
    cvBuilder: true,
    aiCvParse: -1,
  },
  // Rétro-compatibilité pour l'ancien code PREMIUM (équivalent à PREMIUM_STUDENT / plein accès)
  PREMIUM: {
    maxMonthlyOpportunities: -1,
    cvTailoring: -1,
    cvUpload: true,
    inAppMatches: true,
    whatsapp: true,
    tracking: 'full',
    price: 2000,
    matchedOffersPerMonth: -1,
    cvBuilder: true,
    aiCvParse: -1,
  },
};

async function requireCandidate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Token manquant' });
    }
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findByPk(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Compte invalide' });
    }

    const effective = resolveEffectivePlan(user);
    if (user.planCode !== 'FREE' && effective.code === 'FREE') {
      user.planCode = 'FREE';
      await user.save();
    }

    const monthKey = getMonthKey();
    if (user.matchedOffersMonthKey !== monthKey) {
      user.matchedOffersMonthKey = monthKey;
      user.matchedOffersUsedMonth = 0;
      await user.save();
    }

    req.candidate = user;
    req.hiremePlan = {
      code: effective.code,
      status: effective.status,
      features: PLAN_FEATURES[effective.code],
      endsAt: user.planEndsAt,
      graceEndsAt: user.planGraceEndsAt,
      matchedOffersUsedMonth: user.matchedOffersUsedMonth,
      matchedOffersMonthKey: user.matchedOffersMonthKey,
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token invalide ou expiré' });
  }
}

function requirePremiumFeature(featureKey) {
  return (req, res, next) => {
    const features = req.hiremePlan?.features || PLAN_FEATURES.FREE;
    const value = features[featureKey];
    if (value === false || value === 0 || value === 'none') {
      return res.status(403).json({
        error: 'Fonctionnalité Premium',
        feature: featureKey,
        upgradeOfferId: 'plan_premium',
      });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  GRACE_DAYS,
  signCandidateToken,
  getMonthKey,
  resolveEffectivePlan,
  PLAN_FEATURES,
  requireCandidate,
  requirePremiumFeature,
};
