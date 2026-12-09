import axios from 'axios';
import { normalizeConfig } from '@/lib/normalizeConfig';

const getBaseUrl = () => {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  // Vercel sert uniquement le frontend. Les routes Express vivent sur Render.
  if (/vercel\.app$/i.test(currentHost)) return 'https://ai-growth-partner.onrender.com';
  if (envUrl) return envUrl.replace(/\/$/, '');
    // En développement, appeler directement Express évite les erreurs 500
    // produites par le proxy Vite lors des longues requêtes n8n/OpenRouter.
    if (import.meta.env.DEV) return 'http://127.0.0.1:5001';
    return window.location.origin;
};

export const API_URL = getBaseUrl();
axios.defaults.baseURL = API_URL;
console.log(`[KORA-API] Mode: ${import.meta.env.DEV ? 'DEV' : 'PROD'} | BaseURL: ${API_URL}`);

/**
 * Construit l'URL complète d'un média à partir de son chemin relatif ou absolu.
 * - Si le chemin commence par 'http', il est déjà absolu → retourné tel quel.
 * - Sinon, on préfixe avec API_URL pour pointer vers le bon serveur (local ou prod).
 */
export const getMediaUrl = (path: string): string => {
  if (!path || path === '') return '';
  if (path.startsWith('http')) return path;
  return `${API_URL}${path}`;
};

/**
 * Extrait la première image disponible d'un contenu de blog (Markdown custom, Markdown standard ou HTML).
 */
export const extractBlogImage = (content?: string): string | null => {
  if (!content) return null;

  // 1. Format custom alignment admin: ![IMAGE:path], ![IMAGE-LEFT:path], ![IMAGE-CENTER:path], ![IMAGE-RIGHT:path]
  const customMatch = content.match(/!\[IMAGE(?:-[A-Z]+)?:\s*(.*?)\]/i);
  if (customMatch && customMatch[1]) {
    return customMatch[1].trim();
  }

  // 2. Format Markdown standard: ![alt](url)
  const mdMatch = content.match(/!\[.*?\]\((.*?)\)/);
  if (mdMatch && mdMatch[1]) {
    return mdMatch[1].trim();
  }

  // 3. Format balise HTML: <img ... src="url" />
  const htmlMatch = content.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (htmlMatch && htmlMatch[1]) {
    return htmlMatch[1].trim();
  }

  return null;
};

export const fetchConfig = async () => {
  try {
    const response = await fetch(`${API_URL}/api/config`);
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
    const data = await response.json();
    return normalizeConfig(data);
  } catch (err) {
    console.error(`[API_ERROR] Échec de la récupération de la config sur ${API_URL}:`, err.message);
    throw err;
  }
};

export const updateConfig = async (config: any, token: string) => {
  const response = await fetch(`${API_URL}/api/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(config)
  });
  if (!response.ok) throw new Error('Failed to update config');
  return response.json();
};

export const loginAdmin = async (credentials: any) => {
  const response = await fetch(`${API_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  });
  if (!response.ok) throw new Error('Login failed');
  return response.json();
};

export const submitQuote = async (data: any) => {
  const response = await fetch(`${API_URL}/api/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Quote submission failed');
  return response.json();
};

export const submitContact = async (data: any) => {
  const response = await fetch(`${API_URL}/api/contact-message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Contact submission failed');
  return response.json();
};

export const submitChatSummary = async (data: any) => {
  const response = await fetch(`${API_URL}/api/chat-summary`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Chat summary submission failed');
  return response.json();
};

export const chatWithAlexa = async (
  message: string,
  history?: Array<{ from: string; text: string }>
) => {
  const response = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: history?.slice(-8) })
  });
  if (!response.ok) throw new Error('Chat failed');
  return response.json();
};
