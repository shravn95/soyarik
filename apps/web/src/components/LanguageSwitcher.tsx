import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, type SupportedLang } from "@soyarik/i18n";
import { setAppLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const active = (i18n.language || "mr") as SupportedLang;

  return (
    <div
      role="group"
      aria-label="Language"
      className="glass-inset inline-flex shrink-0 items-center rounded-full p-0.5"
    >
      {SUPPORTED_LANGUAGES.map((lang) => {
        const isActive = active === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => setAppLanguage(lang.code)}
            className={cn(
              "min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-all duration-200",
              isActive
                ? "glass-chip-active text-brand"
                : "text-ink-muted hover:text-brand"
            )}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
}
