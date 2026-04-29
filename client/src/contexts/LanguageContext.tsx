import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { type Locale, type I18nStrings, getStrings } from '@/lib/i18n';

interface LanguageContextType {
  locale: Locale;
  t: I18nStrings;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children, defaultLocale = 'vi' }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = localStorage.getItem('foxscore-locale');
    return (saved === 'vi' || saved === 'zh') ? saved : defaultLocale;
  });

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem('foxscore-locale', l);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'vi' ? 'zh' : 'vi');
  }, [locale, setLocale]);

  const t = getStrings(locale);

  return (
    <LanguageContext.Provider value={{ locale, t, setLocale, toggleLocale }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
