import { API_URL } from '@/lib/api';

const TOKEN_KEY = 'hireme_token';

export function getHireMeToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setHireMeToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function hiremeFetch(path: string, options: RequestInit = {}) {
  const token = getHireMeToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/api/hireme${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`) as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const hiremeApi = {
  register: (body: { email: string; password: string; firstName: string; lastName: string; phone?: string; targetRoles?: string[]; targetCountry?: string }) =>
    hiremeFetch('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    hiremeFetch('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => hiremeFetch('/auth/me'),
  offers: (params?: {
    q?: string;
    page?: number;
    limit?: number;
    category?: string;
    location?: string;
    contractType?: string;
    domain?: string;
    country?: string;
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.category) qs.set('category', params.category);
    if (params?.location) qs.set('location', params.location);
    if (params?.contractType) qs.set('contractType', params.contractType);
    if (params?.domain) qs.set('domain', params.domain);
    if (params?.country) qs.set('country', params.country);
    if (params?.sort) qs.set('sort', params.sort);
    const q = qs.toString();
    return hiremeFetch(`/offers${q ? `?${q}` : ''}`);
  },
  offer: (id: string) => hiremeFetch(`/offers/${id}`),
  updateProfile: (body: Record<string, unknown>) =>
    hiremeFetch('/profile', { method: 'PUT', body: JSON.stringify(body) }),
  matches: () => hiremeFetch('/matches'),
  notifications: () => hiremeFetch('/notifications'),
};

export async function fetchMonetizationOffers() {
  const res = await fetch(`${API_URL}/api/monetization/offers`);
  if (!res.ok) throw new Error('Impossible de charger les offres');
  return res.json();
}

export async function checkoutPremium(email: string, returnUrl?: string, offerId = 'hireme_standard') {
  const res = await fetch(`${API_URL}/api/monetization/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      offerId,
      email,
      returnUrl: returnUrl || undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.error || 'Checkout échoué');
  }
  return data;
}
