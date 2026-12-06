import { Language } from '@/types';
import { TRANSLATIONS } from '@/data';

type TranslationData = Record<string, Record<string, string>>;

export const getTranslation = (lang: Language, section: string, key: string): string => {
  const langData = TRANSLATIONS[lang] as TranslationData | undefined;
  const fallback = TRANSLATIONS['en'] as TranslationData;

  return langData?.[section]?.[key] ?? fallback[section]?.[key] ?? key;
};
