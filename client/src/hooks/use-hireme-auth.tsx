import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getHireMeToken, hiremeApi, setHireMeToken } from '@/lib/hiremeApi';

type CandidateProfilePrefs = {
  targetRoles?: string[];
  [key: string]: unknown;
};

type HireMeUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  planCode: string;
  planEndsAt?: string | null;
  planGraceEndsAt?: string | null;
  profile?: {
    preferences?: CandidateProfilePrefs;
    [key: string]: unknown;
  } | null;
};

type HireMePlan = {
  code: string;
  status?: string;
  features?: Record<string, unknown>;
  endsAt?: string | null;
  graceEndsAt?: string | null;
  matchedOffersUsedMonth?: number;
};

type AuthState = {
  user: HireMeUser | null;
  plan: HireMePlan | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
    targetRoles?: string[];
    targetCountry?: string;
  }) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const HireMeAuthContext = createContext<AuthState | null>(null);

export function HireMeAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<HireMeUser | null>(null);
  const [plan, setPlan] = useState<HireMePlan | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const token = getHireMeToken();
    if (!token) {
      setUser(null);
      setPlan(null);
      setLoading(false);
      return;
    }
    try {
      const data = await hiremeApi.me();
      setUser({
        ...data.user,
        profile: data.profile || null,
      });
      setPlan(data.plan);
    } catch {
      setHireMeToken(null);
      setUser(null);
      setPlan(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const data = await hiremeApi.login({ email, password });
    setHireMeToken(data.token);
    setUser(data.user);
    setPlan(data.plan);
  };

  const register = async (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }) => {
    const data = await hiremeApi.register(payload);
    setHireMeToken(data.token);
    setUser(data.user);
    setPlan(data.plan);
  };

  const logout = () => {
    setHireMeToken(null);
    setUser(null);
    setPlan(null);
  };

  return (
    <HireMeAuthContext.Provider value={{ user, plan, loading, login, register, logout, refresh }}>
      {children}
    </HireMeAuthContext.Provider>
  );
}

export function useHireMeAuth() {
  const ctx = useContext(HireMeAuthContext);
  if (!ctx) throw new Error('useHireMeAuth must be used within HireMeAuthProvider');
  return ctx;
}
