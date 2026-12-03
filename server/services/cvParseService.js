const { GoogleGenerativeAI } = require('@google/generative-ai');

async function extractTextFromPdf(buffer) {
  try {
    const pdfParse = require('pdf-parse');
    const data = await pdfParse(buffer);
    return (data.text || '').trim();
  } catch (err) {
    console.warn('[CV_PARSE] pdf-parse failed:', err.message);
    return '';
  }
}

async function extractTextFromFile(buffer, mimeType, originalName) {
  const mime = (mimeType || '').toLowerCase();
  const name = (originalName || '').toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) {
    return extractTextFromPdf(buffer);
  }
  if (mime.includes('text') || name.endsWith('.txt') || name.endsWith('.md')) {
    return buffer.toString('utf8');
  }
  // Fallback: try utf8
  const asText = buffer.toString('utf8');
  if (asText && asText.replace(/\0/g, '').length > 40) return asText;
  return '';
}

/**
 * Extrait un profil structuré depuis le texte du CV (Gemini).
 */
async function parseCvWithAi(cvText) {
  if (!cvText || cvText.length < 20) {
    return { ok: false, error: 'Texte CV insuffisant pour analyse' };
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'votre_cle_gemini_ici') {
    // Fallback heuristique sans IA
    const lower = cvText.toLowerCase();
    const isStudent = /étudiant|etudiant|élève|eleve|scolarité|universitaire|faculté|licence 1|licence 2|bachelor 1|bac 1/i.test(lower);
    const isEmployed = /actuellement en poste|fonctionnaire|ministère|poste actuel|employé chez|cadre chez|responsable depuis 202/i.test(lower);
    const status = isStudent ? 'student' : (isEmployed ? 'employed' : 'unemployed');
    const reason = isStudent
      ? 'Mention de scolarité ou études en cours'
      : (isEmployed ? 'Mention d\'un poste ou emploi en cours' : 'Aucun emploi en cours identifié');
    const plan = isStudent ? 'PREMIUM_STUDENT' : 'PREMIUM_STANDARD';

    return {
      ok: true,
      mode: 'heuristic',
      profile: {
        summary: cvText.slice(0, 400),
        skills: [],
        languages: [],
        education: [],
        experience: [],
        candidateStatus: status,
        statusReason: reason,
        recommendedPlan: plan,
      },
    };
  }

  const genAI = new GoogleGenerativeAI(key);
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash'];
  const prompt = `Tu es un extracteur de profil candidat pour le Burundi.
Analyse ce CV et renvoie UNIQUEMENT un JSON valide (sans markdown) avec exactement:
{
  "summary": "résumé court",
  "skills": ["compétence1", "..."],
  "languages": [{"name":"Français","level":"courant"}],
  "education": [{"degree":"...","field":"...","school":"...","year":"..."}],
  "experience": [{"title":"...","organization":"...","years":"...","description":"..."}],
  "preferences": {"opportunityTypes":["emploi","stage"], "sectors":[]},
  "candidateStatus": "student" ou "employed" ou "unemployed",
  "statusReason": "courte explication (ex: Étudiant en cours à l'UB ou Fonctionnaire au Ministère de l'Éducation)",
  "recommendedPlan": "PREMIUM_STUDENT" si student, sinon "PREMIUM_STANDARD"
}

Règles pour candidateStatus :
- "student" : si élève ou étudiant en cours de scolarité/université.
- "employed" : si fonctionnaire ou actuellement employé/en poste.
- "unemployed" : diplômé au chômage ou sans emploi actuel.

CV:
"""
${cvText.slice(0, 14000)}
"""`;

  let lastErr = null;
  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('JSON non trouvé dans la réponse IA');
      const profile = JSON.parse(jsonMatch[0]);
      if (!profile.candidateStatus || !['student', 'employed', 'unemployed'].includes(profile.candidateStatus)) {
        profile.candidateStatus = 'unemployed';
      }
      if (!profile.statusReason) {
        profile.statusReason = profile.candidateStatus === 'student'
          ? 'Études en cours identifiées'
          : (profile.candidateStatus === 'employed' ? 'Emploi actuel identifié' : 'Sans emploi actuellement');
      }
      profile.recommendedPlan = profile.candidateStatus === 'student' ? 'PREMIUM_STUDENT' : 'PREMIUM_STANDARD';
      return { ok: true, mode: modelName, profile };
    } catch (err) {
      lastErr = err;
      console.warn('[CV_PARSE] model failed', modelName, err.message);
    }
  }
  return { ok: false, error: lastErr?.message || 'Analyse IA échouée' };
}

async function parseCvBuffer(buffer, mimeType, originalName) {
  const text = await extractTextFromFile(buffer, mimeType, originalName);
  const parsed = await parseCvWithAi(text);
  return { ...parsed, textLength: text.length };
}

module.exports = {
  extractTextFromFile,
  parseCvWithAi,
  parseCvBuffer,
};
