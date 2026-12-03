const { Op } = require('sequelize');
const {
  CandidateProfile,
  JobOffer,
  JobMatch,
  HireMeNotification,
  User,
} = require('../models/hiremeAssociations');
const {
  PLAN_FEATURES,
  getMonthKey,
  resolveEffectivePlan,
} = require('../middleware/hiremeAuth');
const {
  canReceiveMatchedOffer,
  consumeMatchedOfferQuota,
} = require('./hiremePlanService');
const { sendMatchEmail, sendMatchWhatsApp } = require('./hiremeNotifyService');

const axios = require('axios');
let GoogleGenerativeAI = null;
try {
  ({ GoogleGenerativeAI } = require('@google/generative-ai'));
} catch (e) {
  // @google/generative-ai optionnel au runtime si non chargé
}

function tokenize(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9+#]+/)
    .filter((t) => t.length > 2);
}

function scoreProfileAgainstOffer(profile, offer) {
  const skills = Array.isArray(profile?.skills)
    ? profile.skills.map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean)
    : [];
  const langs = Array.isArray(profile?.languages)
    ? profile.languages.map((l) => (typeof l === 'string' ? l : l?.name || '')).filter(Boolean)
    : [];
  const prefs = profile?.preferences || {};
  const prefTypes = Array.isArray(prefs.opportunityTypes) ? prefs.opportunityTypes : [];

  const offerBlob = [
    offer.title,
    offer.description,
    offer.qualifications,
    offer.category,
    offer.contractType,
    offer.organization,
  ].join(' ');

  const offerTokens = new Set(tokenize(offerBlob));
  const skillTokens = skills.flatMap(tokenize);
  let skillHits = 0;
  for (const t of skillTokens) {
    if (offerTokens.has(t)) skillHits += 1;
  }
  const skillScore = Math.min(40, skillHits * 8);

  let langScore = 0;
  const offerLower = offerBlob.toLowerCase();
  for (const lang of langs) {
    if (offerLower.includes(String(lang).toLowerCase())) langScore += 8;
  }
  langScore = Math.min(20, langScore);

  let typeScore = 10;
  if (prefTypes.length && offer.contractType) {
    const ct = offer.contractType.toLowerCase();
    typeScore = prefTypes.some((p) => ct.includes(String(p).toLowerCase())) ? 20 : 5;
  }

  let locScore = 10;
  if (profile?.province && offer.location) {
    if (offer.location.toLowerCase().includes(String(profile.province).toLowerCase())) {
      locScore = 20;
    }
  }

  const score = Math.min(100, skillScore + langScore + typeScore + locScore);
  const reasons = [];
  if (skillScore > 0) reasons.push(`compétences (${skillHits})`);
  if (langScore > 0) reasons.push('langues');
  if (typeScore >= 20) reasons.push('type d’opportunité');
  if (locScore >= 20) reasons.push('localisation');

  return { score, reasons };
}

/**
 * Détermine le fournisseur IA disponible selon les variables d'environnement.
 * Priorité : OPENROUTER > OPENAI > GEMINI
 */
function getAvailableAiProvider() {
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  if (openRouterKey && openRouterKey !== 'votre_cle_openrouter_ici') {
    return {
      type: 'openrouter',
      apiKey: openRouterKey,
      model: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    };
  }

  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey && openAiKey !== 'votre_cle_openai_ici') {
    return {
      type: 'openai',
      apiKey: openAiKey,
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      endpoint: process.env.OPENAI_BASE_URL
        ? `${process.env.OPENAI_BASE_URL.replace(/\/+$/, '')}/chat/completions`
        : 'https://api.openai.com/v1/chat/completions',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && geminiKey !== 'votre_cle_gemini_ici' && GoogleGenerativeAI) {
    return {
      type: 'gemini',
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    };
  }

  return null;
}

/**
 * Appel à l'IA pour affiner le score et fournir une justification personnalisée.
 */
async function refineMatchWithAi(profile, offer, heuristicResult, provider) {
  const profileSummary = {
    summary: profile.summary || '',
    skills: Array.isArray(profile.skills)
      ? profile.skills.map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean)
      : [],
    languages: Array.isArray(profile.languages)
      ? profile.languages.map((l) => (typeof l === 'string' ? l : l?.name || '')).filter(Boolean)
      : [],
    province: profile.province || '',
  };

  const offerSummary = {
    title: offer.title || '',
    organization: offer.organization || '',
    location: offer.location || '',
    contractType: offer.contractType || '',
    category: offer.category || '',
    description: (offer.description || '').slice(0, 1500),
    qualifications: (offer.qualifications || '').slice(0, 1000),
  };

  const prompt = `Tu es un expert RH et matching emploi pour le Burundi.
Évalue l'adéquation entre ce candidat et cette offre d'emploi.
Le score de pré-qualification heuristique est de ${heuristicResult.score}/100 avec les critères: ${heuristicResult.reasons.join(', ') || 'aucun'}.

CANDIDAT:
${JSON.stringify(profileSummary, null, 2)}

OFFRE D'EMPLOI:
${JSON.stringify(offerSummary, null, 2)}

Réponds STRICTEMENT avec un JSON valide sous la forme exacte suivante (sans bloc markdown, juste le JSON):
{
  "score": 75,
  "reasons": ["compétences clés en X", "expérience requise en Y", "adéquation géographique"]
}

Règles:
- "score": nombre entier entre 0 et 100.
- "reasons": tableau de 1 à 4 phrases courtes ou expressions résumant la justification du matching.`;

  if (provider.type === 'openrouter' || provider.type === 'openai') {
    const headers = {
      Authorization: `Bearer ${provider.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (provider.type === 'openrouter') {
      headers['HTTP-Referer'] = process.env.PUBLIC_API_URL || 'https://koragency.com';
      headers['X-Title'] = 'Kora Agency HireMe Matching';
    }

    const response = await axios.post(
      provider.endpoint,
      {
        model: provider.model,
        messages: [
          {
            role: 'system',
            content: 'Tu es un évaluateur RH spécialisé. Tu renvoies uniquement du JSON valide.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.2,
      },
      {
        headers,
        timeout: 15000,
      }
    );

    const rawText = response.data?.choices?.[0]?.message?.content || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Aucun JSON trouvé dans la réponse IA');
    const parsed = JSON.parse(jsonMatch[0]);
    const finalScore = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || heuristicResult.score)));
    const finalReasons = Array.isArray(parsed.reasons) && parsed.reasons.length > 0
      ? parsed.reasons.map((r) => String(r).trim()).filter(Boolean)
      : (typeof parsed.reasons === 'string' ? [parsed.reasons] : heuristicResult.reasons);

    return {
      score: finalScore,
      reasons: finalReasons,
      source: `ai_${provider.type}`,
    };
  }

  if (provider.type === 'gemini') {
    const genAI = new GoogleGenerativeAI(provider.apiKey);
    const model = genAI.getGenerativeModel({ model: provider.model });
    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Aucun JSON trouvé dans la réponse Gemini');
    const parsed = JSON.parse(jsonMatch[0]);
    const finalScore = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || heuristicResult.score)));
    const finalReasons = Array.isArray(parsed.reasons) && parsed.reasons.length > 0
      ? parsed.reasons.map((r) => String(r).trim()).filter(Boolean)
      : (typeof parsed.reasons === 'string' ? [parsed.reasons] : heuristicResult.reasons);

    return {
      score: finalScore,
      reasons: finalReasons,
      source: 'ai_gemini',
    };
  }

  throw new Error(`Fournisseur IA non supporté: ${provider.type}`);
}

/**
 * Matching pour un utilisateur Premium (ou Free pour 1 email).
 */
async function matchUserToOffers(userId, { threshold = 60, limit = 50 } = {}) {
  const user = await User.findByPk(userId);
  if (!user) throw new Error('Utilisateur introuvable');
  const profile = await CandidateProfile.findOne({ where: { userId } });
  if (!profile || !profile.profileValidated) {
    return { matches: [], skipped: 'Profil non validé' };
  }

  const effective = resolveEffectivePlan(user);
  const features = PLAN_FEATURES[effective.code];

  const offers = await JobOffer.findAll({
    where: { isActive: true, country: 'Burundi' },
    order: [['publishedAt', 'DESC'], ['createdAt', 'DESC']],
    limit: 200,
  });

  // Détection du fournisseur IA
  const aiProvider = getAvailableAiProvider();

  // Étape 1 : Calcul heuristique de base et pré-qualification
  const preQualified = [];
  for (const offer of offers) {
    const heuristic = scoreProfileAgainstOffer(profile, offer);
    preQualified.push({ offer, heuristic });
  }

  // Étape 2 : Raffinement par IA pour les offres pré-qualifiées (score > 30)
  // Limiter le nombre d'appels IA aux meilleures offres pré-qualifiées pour optimiser temps et quota
  const aiCandidates = preQualified
    .filter((item) => item.heuristic.score > 30)
    .sort((a, b) => b.heuristic.score - a.heuristic.score)
    .slice(0, Math.max(limit * 2, 20));

  const refinedResultsMap = new Map();

  if (aiProvider && aiCandidates.length > 0) {
    // Raffinement asynchrone par petits lots pour ne pas bloquer ni saturer les rate limits
    const batchSize = 5;
    for (let i = 0; i < aiCandidates.length; i += batchSize) {
      const chunk = aiCandidates.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async ({ offer, heuristic }) => {
          try {
            const refined = await refineMatchWithAi(profile, offer, heuristic, aiProvider);
            refinedResultsMap.set(offer.id, refined);
          } catch (err) {
            console.warn(`[MATCHING_AI_FALLBACK] Erreur affinage offre ${offer.id}:`, err.message);
            // Fallback transparent sur le score heuristique
            refinedResultsMap.set(offer.id, heuristic);
          }
        })
      );
    }
  }

  // Étape 3 : Filtrage final selon le seuil de matching
  const created = [];
  for (const item of preQualified) {
    const effectiveMatch = refinedResultsMap.get(item.offer.id) || item.heuristic;
    const { score, reasons } = effectiveMatch;

    if (score < threshold) continue;

    const [match, wasCreated] = await JobMatch.findOrCreate({
      where: { userId, jobOfferId: item.offer.id },
      defaults: { score, reasons, status: 'new' },
    });
    if (!wasCreated) {
      if (score > match.score) {
        match.score = score;
        match.reasons = reasons;
        await match.save();
      }
    }
    created.push({ match, offer: item.offer, score, reasons, wasCreated });
    if (created.length >= limit) break;
  }

  // Notifications selon plan et qualification (score >= 70)
  const toNotify = created
    .filter((c) => c.wasCreated)
    .sort((a, b) => b.score - a.score);

  for (const item of toNotify) {
    const monthKey = getMonthKey();
    if (user.matchedOffersMonthKey !== monthKey) {
      user.matchedOffersMonthKey = monthKey;
      user.matchedOffersUsedMonth = 0;
    }
    if (!canReceiveMatchedOffer(user, effective.code)) break;

    // Free: email only si match qualifié (>= 70) ou selon quota
    if (features.matchedDelivery === 'email_only' || effective.code === 'FREE') {
      if (item.score >= 70 && user.emailNotifConsent && user.email) {
        const sent = await sendMatchEmail(user, item.offer, item.score, item.match.id);
        if (sent) {
          item.match.notifiedEmail = true;
          consumeMatchedOfferQuota(user);
          await user.save();
          await item.match.save();
          break; // Free: une seule notification
        }
      }
      continue;
    }

    // Premium: in-app + notifications qualifiées (score >= 70) WhatsApp & Email
    if (features.inAppMatches) {
      item.match.notifiedInApp = true;
      // In-app notification
      const existingInApp = await HireMeNotification.findOne({
        where: { userId, jobOfferId: item.offer.id, channel: 'in_app' },
      });
      if (!existingInApp) {
        await HireMeNotification.create({
          userId,
          jobOfferId: item.offer.id,
          matchId: item.match.id,
          channel: 'in_app',
          title: item.offer.title,
          body: `${item.offer.organization || ''} — score ${Math.round(item.score)}`,
          payload: { score: item.score, applyUrl: item.offer.applyUrl },
          sentAt: new Date(),
          status: 'sent',
          read: false,
        });
      }
    }

    // Lorsqu'un match qualifié (score >= 70) est généré : déclenchement Email & WhatsApp
    let notifiedAny = false;
    if (item.score >= 70) {
      // Email (si user.emailNotifConsent et user.email)
      if (user.emailNotifConsent && user.email) {
        const emailSent = await sendMatchEmail(user, item.offer, item.score, item.match.id);
        if (emailSent) {
          item.match.notifiedEmail = true;
          notifiedAny = true;
        }
      }

      // WhatsApp (si user.whatsappNotifConsent et user.phone)
      if (features.whatsapp && user.whatsappNotifConsent && user.phone) {
        const waSent = await sendMatchWhatsApp(user, item.offer, item.score, item.match.id);
        if (waSent) {
          item.match.notifiedWhatsapp = true;
          notifiedAny = true;
        }
      }
    }

    if (notifiedAny) {
      consumeMatchedOfferQuota(user);
    }
    await item.match.save();
  }
  await user.save();

  return {
    plan: effective.code,
    matchCount: created.length,
    matches: created.map((c) => ({
      id: c.match.id,
      score: c.score,
      reasons: c.reasons,
      offerId: c.offer.id,
      title: c.offer.title,
    })),
  };
}

async function runMatchingForAllValidated() {
  const profiles = await CandidateProfile.findAll({ where: { profileValidated: true } });
  const results = [];
  for (const p of profiles) {
    try {
      const r = await matchUserToOffers(p.userId);
      results.push({ userId: p.userId, ...r });
    } catch (err) {
      results.push({ userId: p.userId, error: err.message });
    }
  }
  return results;
}

module.exports = {
  scoreProfileAgainstOffer,
  getAvailableAiProvider,
  refineMatchWithAi,
  matchUserToOffers,
  runMatchingForAllValidated,
};
