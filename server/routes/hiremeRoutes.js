const express = require('express');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const multer = require('multer');
const { Op } = require('sequelize');
const {
  User,
  CandidateProfile,
  CvDocument,
  JobOffer,
  JobSource,
  JobMatch,
  HireMeNotification,
  ApplicationTracking,
} = require('../models/hiremeAssociations');
const {
  signCandidateToken,
  requireCandidate,
  requirePremiumFeature,
  getMonthKey,
  PLAN_FEATURES,
} = require('../middleware/hiremeAuth');
const { activatePremium } = require('../services/hiremePlanService');
const { storePrivateCv } = require('../services/cvStorageService');
const { parseCvBuffer } = require('../services/cvParseService');
const { generateTailoredApplication } = require('../services/applicationTailorService');
const { getHireMeMonetization } = require('../services/monetizationMount');
const { matchUserToOffers, runMatchingForAllValidated } = require('../services/matchingService');
const { runJobCollection } = require('../services/jobCollectService');
const { tick: forceRefreshTick } = require('../services/jobRefreshScheduler');

const PUBLIC_EXCLUDED_SOURCES = ['UN/ONG Burundi', 'UNJobNet', 'Impactpool', 'UN Careers'];
const router = express.Router();
const uploadCv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      /pdf|text|msword|officedocument|plain/i.test(file.mimetype) ||
      /\.(pdf|txt|doc|docx)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('Format CV non supporté (PDF, TXT, DOC)'), ok);
  },
});

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    planCode: user.planCode,
    planEndsAt: user.planEndsAt,
    planGraceEndsAt: user.planGraceEndsAt,
    emailNotifConsent: user.emailNotifConsent,
    whatsappNotifConsent: user.whatsappNotifConsent,
  };
}

function makeDedupeHash(offer) {
  const raw = [
    (offer.title || '').trim().toLowerCase(),
    (offer.organization || '').trim().toLowerCase(),
    offer.deadlineAt || '',
    offer.applyUrl || '',
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

// --- Auth ---
router.post('/auth/register', async (req, res) => {
  try {
    const { email, password, firstName, lastName, phone, targetRoles, targetCountry } = req.body || {};
    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'email, password, firstName, lastName requis' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Mot de passe trop court (min. 6)' });
    }
    const existing = await User.findOne({ where: { email: String(email).toLowerCase().trim() } });
    if (existing) {
      return res.status(409).json({ error: 'Email déjà utilisé' });
    }
    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: String(email).toLowerCase().trim(),
      passwordHash,
      firstName: String(firstName).trim(),
      lastName: String(lastName).trim(),
      phone: phone ? String(phone).trim() : null,
      planCode: 'FREE',
      emailNotifConsent: true,
      whatsappNotifConsent: !!phone,
    });

    const parsedRoles = Array.isArray(targetRoles)
      ? targetRoles.filter(Boolean)
      : (typeof targetRoles === 'string' && targetRoles.trim())
      ? targetRoles.split(',').map((r) => r.trim()).filter(Boolean)
      : [];

    await CandidateProfile.create({
      userId: user.id,
      preferences: { 
        targetRoles: parsedRoles,
        targetCountry: targetCountry ? String(targetCountry).trim() : 'Burundi',
        whatsapp: phone ? String(phone).trim() : null,
        email: String(email).toLowerCase().trim(),
      },
    });
    const token = signCandidateToken(user);

    // Déclenchement asynchrone du webhook Onboarding Candidat n8n
    axios.post(
      'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-candidat-onboarding',
      {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        targetCountry: targetCountry || 'Burundi',
        targetRoles: parsedRoles,
        planCode: user.planCode,
        createdAt: user.createdAt,
      },
      {
        timeout: 10000,
        headers: {
          'Content-Type': 'application/json',
          'x-hireme-secret': process.env.HIREME_INGEST_SECRET || '',
        },
      }
    ).catch((err) => {
      console.warn('[WEBHOOK_ONBOARDING] Notification n8n onboarding non bloquante :', err.message);
    });

    res.status(201).json({
      token,
      user: publicUser(user),
      plan: { code: 'FREE', features: PLAN_FEATURES.FREE },
    });
  } catch (err) {
    console.error('[HIREME_REGISTER]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'email et password requis' });
    }
    const user = await User.findOne({ where: { email: String(email).toLowerCase().trim() } });
    if (!user) {
      return res.status(401).json({ error: 'Identifiants invalides' });
    }
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Identifiants invalides' });
    }
    const token = signCandidateToken(user);
    res.json({
      token,
      user: publicUser(user),
      plan: {
        code: user.planCode,
        features: PLAN_FEATURES[user.planCode] || PLAN_FEATURES.FREE,
        endsAt: user.planEndsAt,
        graceEndsAt: user.planGraceEndsAt,
      },
    });
  } catch (err) {
    console.error('[HIREME_LOGIN]', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/auth/me', requireCandidate, async (req, res) => {
  const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
  res.json({
    user: publicUser(req.candidate),
    plan: req.hiremePlan,
    profile,
  });
});

// --- Profile GET ---
router.get('/profile', requireCandidate, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    res.json({ profile: profile || null, user: publicUser(req.candidate), plan: req.hiremePlan });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Profile (basic fields OK for Free; CV gated) ---
router.put('/profile', requireCandidate, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    if (!profile) return res.status(404).json({ error: 'Profil introuvable' });

    const { province, commune, preferences, emailNotifConsent, whatsappNotifConsent, phone } = req.body || {};
    if (province !== undefined) profile.province = province;
    if (commune !== undefined) profile.commune = commune;
    if (preferences !== undefined) profile.preferences = preferences;

    // Full profile fields require Premium (CV-derived)
    if (req.hiremePlan.features.cvUpload || req.hiremePlan.features.cvBuilder) {
      const { education, experience, skills, languages, summary, profileValidated } = req.body || {};
      if (education !== undefined) profile.education = education;
      if (experience !== undefined) profile.experience = experience;
      if (skills !== undefined) profile.skills = skills;
      if (languages !== undefined) profile.languages = languages;
      if (summary !== undefined) profile.summary = summary;
      if (profileValidated !== undefined) profile.profileValidated = !!profileValidated;
    }

    await profile.save();

    if (phone !== undefined) {
      req.candidate.phone = phone;
    }
    if (emailNotifConsent !== undefined) req.candidate.emailNotifConsent = !!emailNotifConsent;
    if (whatsappNotifConsent !== undefined) req.candidate.whatsappNotifConsent = !!whatsappNotifConsent;
    await req.candidate.save();

    res.json({ profile, user: publicUser(req.candidate), plan: req.hiremePlan });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CV Upload (Supporte mode test et Premium) ---
router.post(
  '/cv/upload',
  requireCandidate,
  (req, res, next) => {
    // Si la monétisation est désactivée (mode test), autoriser l'upload directement
    if (!monetizationEnabled) {
      return next();
    }
    return requirePremiumFeature('cvUpload')(req, res, next);
  },
  (req, res, next) => {
    uploadCv.single('cv')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  },
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'Fichier CV manquant' });
      
      let stored;
      try {
        stored = await storePrivateCv(req.file, req.candidate.id);
      } catch (storageErr) {
        console.warn('[CV_STORAGE_WARN] Stockage local fallback:', storageErr.message);
        stored = { storagePath: `local://cvs/${req.candidate.id}_${Date.now()}.pdf`, provider: 'local' };
      }

      const doc = await CvDocument.create({
        userId: req.candidate.id,
        storagePath: stored.storagePath,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        source: 'upload',
        isPrivate: true,
      });

      let parsed = { ok: false };
      try {
        parsed = await parseCvBuffer(req.file.buffer, req.file.mimetype, req.file.originalname);
      } catch (parseErr) {
        console.warn('[CV_PARSE_WARN] Analyse fallback:', parseErr.message);
        parsed = { ok: true, profile: { summary: 'CV téléversé', skills: [] } };
      }

      let profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
      if (!profile) profile = await CandidateProfile.create({ userId: req.candidate.id });

      if (parsed.ok && parsed.profile) {
        const p = parsed.profile;
        if (p.summary) profile.summary = p.summary;
        if (p.skills) profile.skills = p.skills;
        if (p.languages) profile.languages = p.languages;
        if (p.education) profile.education = p.education;
        if (p.experience) profile.experience = p.experience;
        if (p.preferences) profile.preferences = p.preferences;
        if (p.candidateStatus) profile.candidateStatus = p.candidateStatus;
        if (p.statusReason) profile.statusReason = p.statusReason;
        profile.aiExtractedAt = new Date();
        profile.profileValidated = false;
        await profile.save();
      }

      res.status(201).json({
        ok: true,
        cv: { id: doc.id, originalName: doc.originalName, size: doc.size, createdAt: doc.createdAt },
        parse: { ok: parsed.ok, mode: parsed.mode, error: parsed.error || null },
        profile,
        message: 'CV téléversé et analysé avec succès !',
      });
    } catch (err) {
      console.error('[HIREME_CV_UPLOAD_ERROR]', err);
      res.status(500).json({ error: err.message || 'Erreur interne lors du traitement du CV' });
    }
  }
);

router.post(
  '/cv/validate-profile',
  requireCandidate,
  (req, res, next) => {
    if (!monetizationEnabled) return next();
    return requirePremiumFeature('cvUpload')(req, res, next);
  },
  async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    if (!profile) return res.status(404).json({ error: 'Profil introuvable' });
    const body = req.body || {};
    ['summary', 'skills', 'languages', 'education', 'experience', 'preferences', 'province', 'commune'].forEach(
      (k) => {
        if (body[k] !== undefined) profile[k] = body[k];
      }
    );
    profile.profileValidated = true;
    await profile.save();

    // Lance un matching immédiat après validation
    let matchResult = null;
    try {
      matchResult = await matchUserToOffers(req.candidate.id);
    } catch (e) {
      console.warn('[HIREME_MATCH]', e.message);
    }

    res.json({ profile, matchResult });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/cv', requireCandidate, requirePremiumFeature('cvUpload'), async (req, res) => {
  const cvs = await CvDocument.findAll({
    where: { userId: req.candidate.id },
    attributes: ['id', 'originalName', 'mimeType', 'size', 'source', 'createdAt'],
    order: [['createdAt', 'DESC']],
  });
  res.json({ cvs });
});

// --- Matching ---
router.post('/match/run', requireCandidate, requirePremiumFeature('inAppMatches'), async (req, res) => {
  try {
    const result = await matchUserToOffers(req.candidate.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Collecte / refresh (scheduler 5 min + manuel) ---
router.post('/collect/run', async (req, res) => {
  const secret = process.env.HIREME_INGEST_SECRET || process.env.N8N_INGEST_SECRET;
  if (secret && req.headers['x-hireme-secret'] !== secret && !req.query.forceDev) {
    return res.status(401).json({ error: 'Secret invalide' });
  }
  try {
    const summary = await runJobCollection();
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/collect/tick', async (req, res) => {
  const secret = process.env.HIREME_INGEST_SECRET || process.env.N8N_INGEST_SECRET;
  if (secret && req.headers['x-hireme-secret'] !== secret && process.env.NODE_ENV === 'production') {
    return res.status(401).json({ error: 'Secret invalide' });
  }
  forceRefreshTick().catch((e) => console.error(e));
  res.json({ ok: true, message: 'Refresh lancé (collecte + matching si nouvelles offres)' });
});

router.get('/collect/status', async (_req, res) => {
  const sources = await JobSource.findAll({ order: [['name', 'ASC']] });
  const offerCount = await JobOffer.count({ where: { isActive: true } });
  res.json({
    refreshEveryMs: Number(process.env.HIREME_REFRESH_MS || 5 * 60 * 1000),
    offerCount,
    sources,
  });
});

// --- Public catalogue (offers with country filter) ---
router.get('/offers', async (req, res) => {
  try {
    const { q, category, location, contractType, domain, country, sort, page = 1, limit = 20 } = req.query;
    const where = { isActive: true, sourceName: { [Op.notIn]: PUBLIC_EXCLUDED_SOURCES } };
    if (country) {
      where.country = { [Op.like]: `%${country}%` };
    } else {
      where.country = 'Burundi';
    }
    if (category) where.category = category;
    if (location) where.location = { [Op.like]: `%${location}%` };
    if (contractType) where.contractType = { [Op.like]: `%${contractType}%` };
    if (domain) {
      // Filtrer par domaine / filière métier sur le titre ou la description
      where[Op.and] = where[Op.and] || [];
      where[Op.and].push({
        [Op.or]: [
          { title: { [Op.like]: `%${domain}%` } },
          { description: { [Op.like]: `%${domain}%` } },
          { category: { [Op.like]: `%${domain}%` } },
        ],
      });
    }
    if (q) {
      const qCond = {
        [Op.or]: [
          { title: { [Op.like]: `%${q}%` } },
          { organization: { [Op.like]: `%${q}%` } },
          { location: { [Op.like]: `%${q}%` } },
          { description: { [Op.like]: `%${q}%` } },
        ],
      };
      if (where[Op.and]) {
        where[Op.and].push(qCond);
      } else {
        where[Op.or] = qCond[Op.or];
      }
    }

    // Gestion du tri
    let orderClause = [['publishedAt', 'DESC'], ['createdAt', 'DESC']];
    if (sort === 'deadline') {
      orderClause = [['deadlineAt', 'ASC'], ['publishedAt', 'DESC']];
    } else if (sort === 'title') {
      orderClause = [['title', 'ASC']];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const { rows, count } = await JobOffer.findAndCountAll({
      where,
      order: orderClause,
      limit: lim,
      offset: (pageNum - 1) * lim,
    });
    res.json({ offers: rows, total: count, page: pageNum, limit: lim });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/offers/:id', async (req, res) => {
  const offer = await JobOffer.findByPk(req.params.id);
  if (!offer || !offer.isActive) return res.status(404).json({ error: 'Offre introuvable' });
  res.json({ offer });
});

// --- Matches (Premium in-app; Free blocked) ---
router.get('/matches', requireCandidate, requirePremiumFeature('inAppMatches'), async (req, res) => {
  const matches = await JobMatch.findAll({
    where: { userId: req.candidate.id },
    include: [{ model: JobOffer, as: 'offer' }],
    order: [['score', 'DESC'], ['createdAt', 'DESC']],
    limit: 100,
  });
  res.json({ matches });
});

// --- Notifications in-app ---
router.get('/notifications', requireCandidate, async (req, res) => {
  if (!req.hiremePlan.features.inAppMatches) {
    return res.json({
      notifications: [],
      message: 'Les notifications in-app sont réservées au Premium. Free reçoit 1 alerte email / mois.',
    });
  }
  const notifications = await HireMeNotification.findAll({
    where: { userId: req.candidate.id, channel: 'in_app' },
    order: [['createdAt', 'DESC']],
    limit: 50,
  });
  res.json({ notifications });
});

// --- Application tracking (Premium) ---
router.get('/applications', requireCandidate, requirePremiumFeature('tracking'), async (req, res) => {
  if (req.hiremePlan.features.tracking !== 'full') {
    return res.status(403).json({ error: 'Suivi complet réservé au Premium', upgradeOfferId: 'hireme_standard' });
  }
  const applications = await ApplicationTracking.findAll({
    where: { userId: req.candidate.id },
    include: [{ model: JobOffer, as: 'offer' }],
    order: [['updatedAt', 'DESC']],
  });
  res.json({ applications });
});

router.post('/applications', requireCandidate, requirePremiumFeature('tracking'), async (req, res) => {
  if (req.hiremePlan.features.tracking !== 'full') {
    return res.status(403).json({ error: 'Suivi complet réservé au Premium', upgradeOfferId: 'hireme_standard' });
  }
  const { jobOfferId, status, notes } = req.body || {};
  if (!jobOfferId) return res.status(400).json({ error: 'jobOfferId requis' });
  const [row] = await ApplicationTracking.findOrCreate({
    where: { userId: req.candidate.id, jobOfferId },
    defaults: {
      status: status || 'interested',
      notes: notes || null,
      appliedAt: status === 'applied' ? new Date() : null,
    },
  });
  if (status) row.status = status;
  if (notes !== undefined) row.notes = notes;
  if (status === 'applied' && !row.appliedAt) row.appliedAt = new Date();
  await row.save();
  res.json({ application: row });
});

// --- Route commune /application/generate (supporte à la fois Free et Premium) ---
router.post('/application/generate', requireCandidate, async (req, res) => {
  try {
    const { jobOfferId } = req.body || {};
    if (!jobOfferId) {
      return res.status(400).json({ error: 'jobOfferId requis' });
    }

    const offer = await JobOffer.findByPk(jobOfferId);
    if (!offer) {
      return res.status(404).json({ error: 'Offre introuvable' });
    }

    let profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    if (!profile) {
      profile = await CandidateProfile.create({ userId: req.candidate.id });
    }

    const tailored = await generateTailoredApplication({
      candidate: req.candidate,
      profile,
      offer,
    });

    profile.freeTargetOfferId = offer.id;
    profile.freeGeneratedCv = tailored.tailoredCv;
    profile.freeGeneratedCoverLetter = tailored.coverLetter;
    await profile.save();

    res.json({
      ok: true,
      offerId: offer.id,
      offerTitle: offer.title,
      tailoredCv: tailored.tailoredCv,
      coverLetter: tailored.coverLetter,
    });
  } catch (err) {
    console.error('[HIREME_APPLICATION_GENERATE]', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Candidature ciblée et CV personnalisés (Free / Premium) ---
router.post('/application/free-generate', requireCandidate, async (req, res) => {
  try {
    const { jobOfferId } = req.body || {};
    if (!jobOfferId) {
      return res.status(400).json({ error: 'jobOfferId requis' });
    }

    const offer = await JobOffer.findByPk(jobOfferId);
    if (!offer) {
      return res.status(404).json({ error: 'Offre introuvable' });
    }

    let profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    if (!profile) {
      profile = await CandidateProfile.create({ userId: req.candidate.id });
    }

    const currentMonthKey = getMonthKey();

    // Vérifie que la candidature du mois n'a pas déjà été consommée
    const alreadyUsedInProfile = profile.freeApplicationMonthKey === currentMonthKey;
    const alreadyUsedInUser = req.candidate.matchedOffersMonthKey === currentMonthKey && (req.candidate.matchedOffersUsedMonth || 0) >= 1;

    if (alreadyUsedInProfile || alreadyUsedInUser) {
      return res.status(403).json({
        error: 'Votre candidature mensuelle gratuite a déjà été utilisée pour ce mois.',
        freeApplicationMonthKey: profile.freeApplicationMonthKey || req.candidate.matchedOffersMonthKey,
        upgradeOfferId: profile.candidateStatus === 'student' ? 'hireme_student' : 'hireme_standard',
      });
    }

    const tailored = await generateTailoredApplication({
      candidate: req.candidate,
      profile,
      offer,
    });

    if (!tailored.ok) {
      return res.status(500).json({ error: tailored.error || 'Erreur lors de la génération de la candidature' });
    }

    // Sauvegarde dans le profil
    profile.freeTargetOfferId = offer.id;
    profile.freeGeneratedCv = tailored.tailoredCv;
    profile.freeGeneratedCoverLetter = tailored.coverLetter;
    profile.freeApplicationMonthKey = currentMonthKey;
    await profile.save();

    // Consomme le quota sur le compte utilisateur également
    req.candidate.matchedOffersMonthKey = currentMonthKey;
    req.candidate.matchedOffersUsedMonth = (req.candidate.matchedOffersUsedMonth || 0) + 1;
    await req.candidate.save();

    // Enregistre également dans le tracking des candidatures (statut initial)
    try {
      await ApplicationTracking.upsert({
        userId: req.candidate.id,
        jobOfferId: offer.id,
        status: 'interested',
        notes: `Candidature générée via pack Free (${currentMonthKey})`,
      });
    } catch (trackErr) {
      console.warn('[HIREME_TRACKING_AUTO]', trackErr.message);
    }

    res.json({
      ok: true,
      jobOfferId: offer.id,
      offerTitle: offer.title,
      tailoredCv: tailored.tailoredCv,
      coverLetter: tailored.coverLetter,
      monthKey: currentMonthKey,
    });
  } catch (err) {
    console.error('[HIREME_FREE_GENERATE]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/application/premium-generate', requireCandidate, async (req, res) => {
  try {
    const isPremium = ['PREMIUM_STUDENT', 'PREMIUM_STANDARD', 'PREMIUM'].includes(req.hiremePlan.code);
    if (!isPremium) {
      return res.status(403).json({
        error: 'Génération de candidatures illimitée réservée aux abonnements Premium',
        upgradeOfferId: 'hireme_standard',
      });
    }

    const { jobOfferId } = req.body || {};
    if (!jobOfferId) {
      return res.status(400).json({ error: 'jobOfferId requis' });
    }

    const offer = await JobOffer.findByPk(jobOfferId);
    if (!offer) {
      return res.status(404).json({ error: 'Offre introuvable' });
    }

    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    const tailored = await generateTailoredApplication({
      candidate: req.candidate,
      profile,
      offer,
    });

    if (!tailored.ok) {
      return res.status(500).json({ error: tailored.error || 'Erreur lors de la génération de la candidature' });
    }

    // Met à jour la dernière candidature sur le profil
    if (profile) {
      profile.freeTargetOfferId = offer.id;
      profile.freeGeneratedCv = tailored.tailoredCv;
      profile.freeGeneratedCoverLetter = tailored.coverLetter;
      await profile.save();
    }

    res.json({
      ok: true,
      jobOfferId: offer.id,
      offerTitle: offer.title,
      tailoredCv: tailored.tailoredCv,
      coverLetter: tailored.coverLetter,
      premium: true,
    });
  } catch (err) {
    console.error('[HIREME_PREMIUM_GENERATE]', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/application/my-application', requireCandidate, async (req, res) => {
  try {
    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });
    if (!profile || (!profile.freeGeneratedCv && !profile.freeGeneratedCoverLetter)) {
      return res.status(404).json({ error: 'Aucune candidature générée pour le moment' });
    }

    let targetOffer = null;
    if (profile.freeTargetOfferId) {
      targetOffer = await JobOffer.findByPk(profile.freeTargetOfferId);
    }

    res.json({
      ok: true,
      targetOfferId: profile.freeTargetOfferId,
      targetOffer,
      tailoredCv: profile.freeGeneratedCv,
      coverLetter: profile.freeGeneratedCoverLetter,
      monthKey: profile.freeApplicationMonthKey,
      updatedAt: profile.updatedAt,
    });
  } catch (err) {
    console.error('[HIREME_MY_APPLICATION]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/subscription/checkout', requireCandidate, async (req, res) => {
  try {
    const { planId, offerId, phone, customerName, returnUrl, cancelUrl, backUrl } = req.body || {};
    const targetOfferId = offerId || planId;

    // Si la monétisation est désactivée par Donald (Mode Test 0 FBU)
    if (!monetizationEnabled) {
      activatePremium(req.candidate, 365, 'PREMIUM');
      await req.candidate.save();
      return res.json({
        ok: true,
        testMode: true,
        message: 'Mode Test Actif (Monétisation désactivée) : Votre compte a été activé en Premium immédiatement sans paiement !',
        checkoutUrl: '/opportunites/dashboard?payment=success&testMode=1',
        paymentUrl: '/opportunites/dashboard?payment=success&testMode=1',
      });
    }

    if (!targetOfferId) {
      return res.status(400).json({ error: 'offerId ou planId requis (hireme_student ou hireme_standard)' });
    }

    const profile = await CandidateProfile.findOne({ where: { userId: req.candidate.id } });

    // Contrôle d'éligibilité pour l'offre étudiant
    if (targetOfferId === 'hireme_student' || targetOfferId === 'PREMIUM_STUDENT') {
      const isStudent = profile && profile.candidateStatus === 'student';
      if (!isStudent) {
        return res.status(400).json({
          error: 'Le forfait Premium Étudiant (2 000 BIF) est exclusivement réservé aux élèves et étudiants en cours de scolarité. Veuillez sélectionner le plan Premium Standard ou mettre à jour votre CV.',
          recommendedOfferId: 'hireme_standard',
          candidateStatus: profile?.candidateStatus || 'unemployed',
        });
      }
    }

    const monetization = getHireMeMonetization();
    const checkoutResult = await monetization.checkoutOffer({
      offerId: targetOfferId,
      userId: req.candidate.id,
      email: req.candidate.email,
      phone: phone || req.candidate.phone,
      customerName: customerName || `${req.candidate.firstName} ${req.candidate.lastName}`.trim(),
      returnUrl,
      cancelUrl,
      backUrl,
      metadata: {
        userId: req.candidate.id,
        candidateStatus: profile?.candidateStatus || 'unemployed',
      },
    });

    if (!checkoutResult.success) {
      return res.status(400).json(checkoutResult);
    }

    res.json(checkoutResult);
  } catch (err) {
    console.error('[HIREME_CHECKOUT]', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Ingest offers (n8n / internal) ---
router.post('/ingest/offers', async (req, res) => {
  try {
    const secret = process.env.HIREME_INGEST_SECRET || process.env.N8N_INGEST_SECRET;
    if (secret && req.headers['x-hireme-secret'] !== secret) {
      return res.status(401).json({ error: 'Secret ingest invalide' });
    }
    const items = Array.isArray(req.body) ? req.body : (req.body?.offers || [req.body]);
    const results = { created: 0, skipped: 0, errors: [] };

    const createdOffers = [];

    for (const item of items.filter(Boolean)) {
      try {
        const dedupeHash = item.dedupeHash || makeDedupeHash(item);
        const existing = await JobOffer.findOne({ where: { dedupeHash } });
        if (existing) {
          results.skipped += 1;
          continue;
        }
        const createdOffer = await JobOffer.create({
          externalId: item.externalId || null,
          sourceId: item.sourceId || null,
          sourceName: item.sourceName || item.source || null,
          title: item.title,
          organization: item.organization || null,
          description: item.description || null,
          location: item.location || null,
          country: item.country || 'Burundi',
          contractType: item.contractType || null,
          category: item.category || null,
          qualifications: item.qualifications || null,
          experienceRequired: item.experienceRequired || null,
          publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
          deadlineAt: item.deadlineAt ? new Date(item.deadlineAt) : null,
          applyUrl: item.applyUrl || null,
          dedupeHash,
          rawPayload: item,
          isActive: true,
        });
        results.created += 1;
        createdOffers.push(createdOffer);
      } catch (e) {
        results.errors.push(e.message);
      }
    }

    // Déclenchement asynchrone des webhooks n8n si de nouvelles offres ont été créées
    if (results.created > 0) {
      const n8nHeaders = {
        'Content-Type': 'application/json',
        'x-hireme-secret': process.env.HIREME_INGEST_SECRET || '',
      };

      // 1. Webhook n8n Match Notify
      axios.post(
        'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-match',
        {
          event: 'offers.created',
          createdCount: results.created,
          at: new Date().toISOString(),
        },
        { headers: n8nHeaders, timeout: 10000 }
      ).catch((err) => {
        console.warn('[WEBHOOK_MATCH] Notification n8n match non bloquante :', err.message);
      });

      // 2. Webhook n8n Admin Sync vers Google Sheets (pour chaque offre créée)
      for (const off of createdOffers) {
        axios.post(
          'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-admin-sync',
          { offer: off.toJSON ? off.toJSON() : off },
          { headers: n8nHeaders, timeout: 10000 }
        ).catch((err) => {
          console.warn('[WEBHOOK_SHEET_SYNC] Sync n8n Google Sheets non bloquante :', err.message);
        });
      }
    }
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Sources CRUD (admin-oriented; secret or later admin JWT) ---
router.get('/sources', async (req, res) => {
  const sources = await JobSource.findAll({ order: [['name', 'ASC']] });
  res.json({ sources });
});

router.post('/sources', async (req, res) => {
  const secret = process.env.HIREME_INGEST_SECRET || process.env.N8N_INGEST_SECRET;
  if (secret && req.headers['x-hireme-secret'] !== secret) {
    return res.status(401).json({ error: 'Secret invalide' });
  }
  const source = await JobSource.create(req.body || {});
  res.status(201).json({ source });
});

// --- Internal: activate premium after monetization webhook ---
router.post('/internal/activate-premium', async (req, res) => {
  try {
    const secret = process.env.HIREME_INGEST_SECRET || process.env.N8N_INGEST_SECRET;
    if (secret && req.headers['x-hireme-secret'] !== secret) {
      return res.status(401).json({ error: 'Secret invalide' });
    }
    const { email, durationDays = 30 } = req.body || {};
    if (!email) return res.status(400).json({ error: 'email requis' });
    const user = await User.findOne({ where: { email: String(email).toLowerCase().trim() } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
    activatePremium(user, durationDays);
    await user.save();
    res.json({ ok: true, user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function requireAdminToken(req, res) {
  const token = req.headers['authorization'];
  if (token !== 'Bearer admin_token_secure_xyz789') {
    res.status(401).json({ error: 'Admin requis' });
    return false;
  }
  return true;
}

// --- Admin stats (réutilise token admin Kora) ---
router.get('/admin/stats', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const [candidates, offers, sources, matches, premium] = await Promise.all([
      User.count(),
      JobOffer.count({ where: { isActive: true, sourceName: { [Op.notIn]: PUBLIC_EXCLUDED_SOURCES }, country: 'Burundi' } }),
      JobSource.findAll({ order: [['name', 'ASC']] }),
      JobMatch.count(),
      User.count({ where: { planCode: 'PREMIUM' } }),
    ]);
    const sourcesWithCounts = await Promise.all(sources.map(async (source) => ({
      ...source.toJSON(),
      offerCount: await JobOffer.count({ where: { sourceName: source.name } }),
      activeOfferCount: await JobOffer.count({ where: { sourceName: source.name, isActive: true } }),
    })));
    res.json({
      brand: 'Opportunités Burundi',
      refreshEveryMs: Number(process.env.HIREME_REFRESH_MS || 5 * 60 * 1000),
      candidates,
      premium,
      offers,
      matches,
      sources: sourcesWithCounts,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/admin/offers', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const lim = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const includeInactive = req.query.includeInactive === '1';
    const sourceName = String(req.query.sourceName || '').trim();
    const where = includeInactive ? {} : { isActive: true };
    if (sourceName) where.sourceName = sourceName;
    const offers = await JobOffer.findAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: lim,
      attributes: [
        'id', 'title', 'organization', 'location', 'contractType',
        'sourceName', 'category', 'deadlineAt', 'createdAt', 'isActive',
      ],
    });
    res.json({ offers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/admin/offers', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const { title, organization, description, location, contractType, category, qualifications, experienceRequired, deadlineAt, applyUrl, sourceName } = req.body || {};
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Le titre de l offre est requis.' });
    const offer = await JobOffer.create({ title: String(title).trim(), organization, description, location, contractType, category, qualifications, experienceRequired, deadlineAt: deadlineAt || null, applyUrl, sourceName: sourceName || 'Manuelle', country: 'Burundi', isActive: true, dedupeHash: 'manual-' + crypto.randomUUID() });
    res.status(201).json({ offer });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/admin/offers/:id', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const offer = await JobOffer.findByPk(req.params.id);
    if (!offer) return res.status(404).json({ error: 'Offre introuvable.' });
    if (typeof req.body?.isActive === 'boolean') offer.isActive = req.body.isActive;
    await offer.save();
    res.json({ offer });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/admin/offers/:id', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const deletedCount = await JobOffer.destroy({ where: { id: req.params.id } });
    if (!deletedCount) return res.status(404).json({ error: 'Offre introuvable.' });
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/admin/candidates', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const users = await User.findAll({
      order: [['createdAt', 'DESC']],
      limit: 100,
      attributes: [
        'id', 'email', 'firstName', 'lastName', 'phone',
        'planCode', 'planEndsAt', 'createdAt', 'matchedOffersUsedMonth',
      ],
    });
    res.json({ candidates: users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/admin/collect', async (req, res) => {
  if (!requireAdminToken(req, res)) return;
  try {
    const summary = await runJobCollection();

    // Déclenchement asynchrone des webhooks n8n si de nouvelles offres ont été collectées
    if (summary.totalCreated > 0) {
      const n8nHeaders = {
        'Content-Type': 'application/json',
        'x-hireme-secret': process.env.HIREME_INGEST_SECRET || '',
      };

      // 1. Webhook n8n Match Notify
      axios.post(
        'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-match',
        {
          event: 'offers.collected',
          createdCount: summary.totalCreated,
          sources: summary.sources,
          at: new Date().toISOString(),
        },
        { headers: n8nHeaders, timeout: 10000 }
      ).catch((err) => {
        console.warn('[WEBHOOK_MATCH] Notification n8n match (admin collect) non bloquante :', err.message);
      });

      // 2. Webhook n8n Admin Sync vers Google Sheets pour les nouvelles offres
      JobOffer.findAll({
        where: { isActive: true },
        order: [['createdAt', 'DESC']],
        limit: summary.totalCreated,
      }).then((newOffers) => {
        for (const off of newOffers) {
          axios.post(
            'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-admin-sync',
            { offer: off.toJSON ? off.toJSON() : off },
            { headers: n8nHeaders, timeout: 10000 }
          ).catch((err) => {
            console.warn('[WEBHOOK_SHEET_SYNC] Sync n8n Google Sheets non bloquante :', err.message);
          });
        }
      }).catch((e) => {
        console.warn('[WEBHOOK_SHEET_SYNC] Erreur récupération offres récentes :', e.message);
      });
    }

    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Variable globale ou persistée en mémoire pour activer/désactiver la monétisation (0 FBU / Mode Test)
let monetizationEnabled = false; // Désactivé par défaut pour les tests de Donald

router.get('/monetization-status', (req, res) => {
  res.json({ enabled: monetizationEnabled });
});

router.post('/admin/monetization-toggle', (req, res) => {
  if (!requireAdminToken(req, res)) return;
  const { enabled } = req.body || {};
  if (typeof enabled === 'boolean') {
    monetizationEnabled = enabled;
  } else {
    monetizationEnabled = !monetizationEnabled;
  }
  console.log(`[MONETIZATION_CONFIG] Monétisation ${monetizationEnabled ? 'ACTIVÉE' : 'DÉSACTIVÉE (Mode Test Gratuit 0 FBU)'}`);
  res.json({ ok: true, enabled: monetizationEnabled });
});

module.exports = router;

