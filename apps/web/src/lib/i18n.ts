import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LANG,
  i18nResources,
  SUPPORTED_LANGUAGES,
  type SupportedLang,
} from "@soyarik/i18n";

const STORAGE_KEY = "soyarik.lang";

function getInitialLang(): SupportedLang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as SupportedLang;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LANG;
}

export function setAppLanguage(lang: SupportedLang) {
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

const initialLang = getInitialLang();
document.documentElement.lang = initialLang;

void i18n.use(initReactI18next).init({
  resources: i18nResources,
  lng: initialLang,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
