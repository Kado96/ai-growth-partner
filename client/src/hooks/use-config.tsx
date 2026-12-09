import React, { createContext, useContext, useEffect, useState } from 'react';
import { fetchConfig, getMediaUrl } from '@/lib/api';
import { normalizeConfig } from '@/lib/normalizeConfig';

interface ConfigContextType {
  config: any;
  loading: boolean;
  refresh: () => Promise<void>;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

const OFFLINE_CONFIG = normalizeConfig({
  branding: { name: 'Kora Agency', motto: 'Technologie utile, accessible et locale', description: 'Agence digitale au Burundi', phone: '+257 79 92 88 64', email: 'kandekedonald@gmail.com', address: 'Bujumbura, Burundi' },
  hero: { badge: 'Kora Agency', title: 'Des idées qui deviennent des solutions', description: 'Solutions web, mobile, IA et automatisation adaptées au Burundi.', stats: [] },
  services: { title: 'Nos Expertises & Solutions Technologiques', subtitle: 'Kora Agency', description: 'Des solutions digitales concrètes pour votre activité.', items: [
    { id: 'developpement-web', title: 'Développement Web', description: 'Sites et plateformes web modernes.', category: 'Web', icon: 'Globe' },
    { id: 'apps-android', title: 'Applications Android', description: 'Applications mobiles performantes.', category: 'Mobile', icon: 'Smartphone' },
    { id: 'ia-automatisation', title: 'IA & Automatisation', description: 'Automatisez vos opérations et votre relation client.', category: 'IA', icon: 'Brain' }
  ] },
  about: { methodology: [] }, footer: { links: [] }, news: []
});

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadConfig = async () => {
    try {
      const data = await fetchConfig();
      setConfig(normalizeConfig(data));
    } catch (err) {
      console.error('Failed to load config from server:', err);
      // Le site reste utilisable même si l’API est momentanément indisponible.
      setConfig(OFFLINE_CONFIG);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    if (config?.branding?.name) {
      document.title = `${config.branding.name} | ${config.branding.motto || 'AI Growth Partner'}`;
    }
  }, [config]);

  // Le favicon suit le logo choisi dans l'administration. On le fait ici,
  // après le chargement de la configuration, pour fonctionner aussi avec les
  // URLs Supabase utilisées en production.
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const logoPath = config?.branding?.logoPath || '/logo.PNG';
    const faviconUrl = getMediaUrl(logoPath);
    let favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');

    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      document.head.appendChild(favicon);
    }

    favicon.type = 'image/png';
    favicon.href = faviconUrl;
  }, [config?.branding?.logoPath]);

  return (
    <ConfigContext.Provider value={{ config, loading, refresh: loadConfig }}>
      {children}
    </ConfigContext.Provider>
  );
};

export const useConfig = () => {
  const context = useContext(ConfigContext);
  // Au lieu de planter, on renvoie un état de chargement par défaut si le contexte est absent
  if (context === undefined) {
    return { config: null, loading: true, refresh: async () => { } };
  }
  return context;
};
