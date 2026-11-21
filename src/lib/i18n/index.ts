import { ar } from './ar';
import { en } from './en';
import { Language, TranslationDictionary } from './types';

export const dictionaries: Record<Language, TranslationDictionary> = { ar, en };

export function getDictionary(lang: Language): TranslationDictionary {
  return dictionaries[lang] ?? ar;
}

export * from './types';
