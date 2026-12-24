import en from "./en.json";
import hi from "./hi.json";
import mr from "./mr.json";

export type SupportedLang = "mr" | "hi" | "en";

export const DEFAULT_LANG: SupportedLang = "mr";

export const SUPPORTED_LANGUAGES: Array<{ code: SupportedLang; label: string }> = [
  { code: "mr", label: "मराठी" },
  { code: "hi", label: "हिंदी" },
  { code: "en", label: "EN" },
];

export const i18nResources = {
  mr: { translation: mr },
  hi: { translation: hi },
  en: { translation: en },
} as const;

export type TranslationSchema = typeof en;
