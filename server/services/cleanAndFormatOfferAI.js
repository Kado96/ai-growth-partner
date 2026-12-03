/**
 * cleanAndFormatOfferAI.js
 * Service de nettoyage absolu et formatage IA professionnel des offres d'emploi.
 *
 * Objectif :
 * 1. Éliminer 100% du code HTML, JS (GTM, iframes, boutons, styles inline, variables...).
 * 2. Structurer le contenu comme sur ESOKO :
 *    - Contexte de l'organisation
 *    - Objectif du poste
 *    - Missions & Responsabilités clés (avec puces)
 *    - Diplômes & Formations
 *    - Expérience requise
 *    - Compétences clés
 * 3. TOUT TRADUIRE ET ADAPTER EN FRANÇAIS IMPECCABLE (pour les offres en anglais de l'ONU).
 */

const axios = require('axios');
const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '../.env'),
});

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

/**
 * Nettoyeur regex préliminaire pour éliminer le code grossier
 */
function stripRawCode(rawText = '') {
  return String(rawText || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/iframe src=[^\s]+/gi, '')
    .replace(/window\.__[\s\S]*?;/gi, '')
    .replace(/dataLayer\s*=\s*\[[\s\S]*?\];/gi, '')
    .replace(/rgba?\([^)]+\)/gi, '')
    .replace(/border-radius:[^;]+;/gi, '')
    .replace(/padding:[^;]+;/gi, '')
    .replace(/margin:[^;]+;/gi, '')
    .replace(/font-size:[^;]+;/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Formate et traduit l'offre en Français via Gemini IA
 */
async function formatOfferWithGemini(title, organization, rawDescription) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY non configurée');

  const cleanInput = stripRawCode(rawDescription).slice(0, 10000);

  const prompt = `
Tu es un rédacteur RH expert chez Kora Opportunités Burundi.
Voici le texte brut d'une offre d'emploi collectée sur le web :

TITRE DU POSTE : ${title}
ORGANISATION : ${organization || 'Non spécifié'}
CONTENU BRUT :
---
${cleanInput}
---

MISSION OBLIGATOIRE :
1. SUPPRIME STRICTEMENT TOUT LE CODE parasite (HTML, JS, boutons, CSS, balises de tracking, liens cassés).
2. TRADUIS L'INTÉGRALITÉ EN FRANÇAIS (même si l'offre d'origine est en anglais, comme à l'ONU).
3. STRUCTURE le contenu de manière élégante et professionnelle comme sur les grands portails d'emploi (comme ESOKO) avec des sections aérées et des listes à puces claires :
   - Contexte de l'organisation
   - Objectif principal du poste
   - Responsabilités et missions principales
   - Diplômes et formations requis
   - Expérience professionnelle exigée
   - Compétences et qualités personnelles

RÉPONDS UNIQUEMENT AU FORMAT JSON STRICT :
{
  "description": "Texte complet structuré en paragraphes clairs et listes à puces en Français.",
  "qualifications": "Diplômes, formations et compétences clés synthétisés en Français.",
  "experienceRequired": "Synthèse de l'expérience demandée en Français (ex: Minimum 3 ans d'expérience dans...)."
}
`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${GEMINI_API_KEY}`;
  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  };

  const res = await axios.post(url, payload, {
    timeout: 25000,
    headers: { 'Content-Type': 'application/json' },
  });

  const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(text);
}

/**
 * Fallback OpenRouter si Gemini échoue
 */
async function formatOfferWithOpenRouter(title, organization, rawDescription) {
  if (!OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY non configurée');

  const cleanInput = stripRawCode(rawDescription).slice(0, 8000);

  const res = await axios.post(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'Tu es un expert RH. Tu nettoies, traduis en FRANÇAIS et structures les offres d\'emploi. Tu réponds UNIQUEMENT au format JSON strict avec les clés: "description", "qualifications", "experienceRequired". Aucun code, aucun HTML.',
        },
        {
          role: 'user',
          content: `Titre: ${title}\nOrganisation: ${organization}\nTexte:\n${cleanInput}`,
        },
      ],
      temperature: 0.1,
    },
    {
      timeout: 25000,
      headers: {
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const text = res.data?.choices?.[0]?.message?.content || '{}';
  const clean = text.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(clean);
}

/**
 * Fonction universelle de nettoyage et traduction
 */
async function cleanAndFormatOfferWithAI(title, organization, rawDescription) {
  try {
    return await formatOfferWithGemini(title, organization, rawDescription);
  } catch (err) {
    console.warn('[AI_CLEANER] Gemini a échoué, essai OpenRouter :', err.message);
    try {
      return await formatOfferWithOpenRouter(title, organization, rawDescription);
    } catch (openRouterErr) {
      console.error('[AI_CLEANER] Échec des deux moteurs IA :', openRouterErr.message);
      // Fallback regex d'urgence : élimine au moins le code parasite
      const sanitized = stripRawCode(rawDescription);
      return {
        description: sanitized,
        qualifications: null,
        experienceRequired: null,
      };
    }
  }
}

module.exports = {
  cleanAndFormatOfferWithAI,
  stripRawCode,
};
