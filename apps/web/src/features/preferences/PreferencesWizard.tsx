import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flower2,
  GraduationCap,
  MapPin,
  RotateCcw,
  Ruler,
  Sparkles,
  UserCheck,
  UserRound,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CandidateCategory, PartnerPreferences } from "@soyarik/contracts";
import { fetchCandidateMeta } from "@/lib/api";
import { getDefaultPreferences } from "@/lib/localStore";
import { cn } from "@/lib/utils";

interface PreferencesWizardProps {
  initialPreferences: PartnerPreferences | null;
  onSave: (prefs: PartnerPreferences) => void;
}

const TOTAL_STEPS = 4;

const HEIGHT_OPTIONS: Array<{ inches: number; label: string }> = [
  { inches: 56, label: "4'8\"" },
  { inches: 58, label: "4'10\"" },
  { inches: 60, label: "5'0\"" },
  { inches: 61, label: "5'1\"" },
  { inches: 62, label: "5'2\"" },
  { inches: 63, label: "5'3\"" },
  { inches: 64, label: "5'4\"" },
  { inches: 65, label: "5'5\"" },
  { inches: 66, label: "5'6\"" },
  { inches: 67, label: "5'7\"" },
  { inches: 68, label: "5'8\"" },
  { inches: 69, label: "5'9\"" },
  { inches: 70, label: "5'10\"" },
  { inches: 71, label: "5'11\"" },
  { inches: 72, label: "6'0\"" },
  { inches: 74, label: "6'2\"" },
];

const INCOME_OPTIONS: Array<{ inr: number | null; labelKey?: string; label?: string }> = [
  { inr: null, labelKey: "search.any" },
  { inr: 300_000, label: "₹3L+" },
  { inr: 500_000, label: "₹5L+" },
  { inr: 800_000, label: "₹8L+" },
  { inr: 1_000_000, label: "₹10L+" },
  { inr: 1_500_000, label: "₹15L+" },
  { inr: 2_000_000, label: "₹20L+" },
];

function toggleArrayItem(arr: string[], item: string): string[] {
  return arr.includes(item) ? arr.filter((v) => v !== item) : [...arr, item];
}

export function PreferencesWizard({ initialPreferences, onSave }: PreferencesWizardProps) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<PartnerPreferences>(
    () => initialPreferences ?? getDefaultPreferences("bride")
  );

  const metaQuery = useQuery({
    queryKey: ["candidates", "meta"],
    queryFn: fetchCandidateMeta,
    staleTime: 5 * 60_000,
  });
  const meta = metaQuery.data;

  function selectTargetCategory(category: CandidateCategory) {
    if (draft.targetCategory === category) return;
    const defaults = getDefaultPreferences(category);
    setDraft((prev) => ({
      ...defaults,
      preferredCatalogSlugs: prev.preferredCatalogSlugs,
      preferredCities: prev.preferredCities,
      preferredSubCastes: prev.preferredSubCastes,
      acceptRemarriage: prev.acceptRemarriage,
      acceptDisability: prev.acceptDisability,
    }));
  }

  function handleReset() {
    setDraft(getDefaultPreferences(draft.targetCategory));
  }

  const inputClass =
    "glass-inset w-full rounded-2xl px-4 py-3 text-sm font-medium text-ink outline-none transition-all focus:border-accent focus:bg-surface/90 focus:ring-2 focus:ring-accent/15";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="glass-card relative overflow-hidden rounded-[28px] p-6 sm:p-8">

        {/* Header & Progress */}
        <div className="relative mb-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              {t("prefs.stepOf", { current: step, total: TOTAL_STEPS })}
            </span>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-ink-muted hover:text-accent"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("prefs.resetDefaults")}
            </button>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent to-coral transition-all duration-300"
              style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
            />
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">{t("prefs.title")}</h2>
            <p className="mt-1 text-sm text-ink-muted">{t("prefs.subtitle")}</p>
          </div>
        </div>

        {/* Step Body */}
        <div className="relative min-h-[260px] space-y-5">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                  <UserCheck className="h-4.5 w-4.5 text-accent" />
                  {t("prefs.step1Title")}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">{t("prefs.step1Desc")}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    {
                      value: "bride",
                      label: t("common.bride"),
                      count: meta?.brides,
                      icon: <Flower2 className="h-7 w-7" />,
                      activeBorder: "border-accent bg-accent-soft/60",
                      iconWrap: "bg-accent text-white",
                      labelTone: "text-accent",
                    },
                    {
                      value: "groom",
                      label: t("common.groom"),
                      count: meta?.grooms,
                      icon: <UserRound className="h-7 w-7" />,
                      activeBorder: "border-teal bg-teal-soft/75",
                      iconWrap: "bg-teal text-white",
                      labelTone: "text-teal",
                    },
                  ] as const
                ).map((opt) => {
                  const active = draft.targetCategory === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => selectTargetCategory(opt.value)}
                      className={cn(
                        "flex cursor-pointer flex-col items-center gap-2.5 rounded-2xl border-2 p-5 text-center transition-all",
                        active
                          ? cn(opt.activeBorder, "shadow-sm")
                          : "border-border-soft bg-canvas hover:border-accent/40 hover:bg-surface-muted/60"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-14 w-14 items-center justify-center rounded-2xl transition-colors",
                          active ? opt.iconWrap : "bg-surface-muted text-ink-muted"
                        )}
                      >
                        {opt.icon}
                      </span>
                      <span className={cn("text-base font-bold", active ? opt.labelTone : "text-ink")}>
                        {opt.label}
                      </span>
                      {opt.count !== undefined && (
                        <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-muted">
                          {opt.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {meta && meta.catalogs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-ink-muted">{t("common.catalog")}</div>
                  <div className="flex flex-wrap gap-2">
                    {meta.catalogs.map((cat) => {
                      const selected = draft.preferredCatalogSlugs.includes(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              preferredCatalogSlugs: toggleArrayItem(
                                prev.preferredCatalogSlugs,
                                cat.slug
                              ),
                            }))
                          }
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                            selected
                              ? "border-accent bg-accent text-white shadow-xs"
                              : "border-border-soft bg-canvas text-ink hover:border-accent/40"
                          )}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          <span>
                            {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)} (
                            {cat.year})
                          </span>
                          <span className={cn("text-[10px]", selected ? "text-white/80" : "text-ink-muted")}>
                            {cat.candidateCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-ink-muted">{t("prefs.catalogsHint")}</p>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                  <Ruler className="h-4.5 w-4.5 text-accent" />
                  {t("prefs.step2Title")}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">{t("prefs.step2Desc")}</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.birthYearFrom")}
                  </span>
                  <input
                    type="number"
                    min={meta?.birthYearRange.min ?? 1960}
                    max={meta?.birthYearRange.max ?? 2010}
                    value={draft.minBirthYear ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        minBirthYear: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.birthYearTo")}
                  </span>
                  <input
                    type="number"
                    min={meta?.birthYearRange.min ?? 1960}
                    max={meta?.birthYearRange.max ?? 2010}
                    value={draft.maxBirthYear ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        maxBirthYear: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.heightFrom")}
                  </span>
                  <select
                    value={draft.minHeightInches ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        minHeightInches: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="">{t("search.any")}</option>
                    {HEIGHT_OPTIONS.map((h) => (
                      <option key={h.inches} value={String(h.inches)}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.heightTo")}
                  </span>
                  <select
                    value={draft.maxHeightInches ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        maxHeightInches: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="">{t("search.any")}</option>
                    {HEIGHT_OPTIONS.map((h) => (
                      <option key={h.inches} value={String(h.inches)}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                  <MapPin className="h-4.5 w-4.5 text-accent" />
                  {t("prefs.step3Title")}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">{t("prefs.step3Desc")}</p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-muted">{t("search.city")}</div>
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto pr-1">
                  {meta?.workCities.map((city) => {
                    const selected = draft.preferredCities.includes(city.value);
                    return (
                      <button
                        key={city.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            preferredCities: toggleArrayItem(prev.preferredCities, city.value),
                          }))
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                          selected
                            ? "border-teal bg-teal text-white"
                            : "border-border-soft bg-canvas text-ink hover:border-teal/50"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        <span>{city.value}</span>
                        <span className={cn("text-[10px]", selected ? "text-white/80" : "text-ink-muted")}>
                          {city.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-ink-muted">{t("prefs.citiesHint")}</p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink-muted">{t("search.subCaste")}</div>
                <div className="flex flex-wrap gap-2">
                  {meta?.subCastes.map((sc) => {
                    const selected = draft.preferredSubCastes.includes(sc.value);
                    return (
                      <button
                        key={sc.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            preferredSubCastes: toggleArrayItem(prev.preferredSubCastes, sc.value),
                          }))
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                          selected
                            ? "border-gold bg-gold text-white"
                            : "border-border-soft bg-canvas text-ink hover:border-gold/60"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        <span>{sc.value}</span>
                        <span className={cn("text-[10px]", selected ? "text-white/80" : "text-ink-muted")}>
                          {sc.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-ink-muted">{t("prefs.subCastesHint")}</p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                  <GraduationCap className="h-4.5 w-4.5 text-accent" />
                  {t("prefs.step4Title")}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">{t("prefs.step4Desc")}</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.educationMin")}
                  </span>
                  <select
                    value={draft.minEducationLevel ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        minEducationLevel: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="">{t("search.any")}</option>
                    <option value="1">{t("search.edu1")}</option>
                    <option value="2">{t("search.edu2")}</option>
                    <option value="3">{t("search.edu3")}</option>
                    <option value="4">{t("search.edu4")}</option>
                    <option value="5">{t("search.edu5")}</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.incomeMin")}
                  </span>
                  <select
                    value={draft.minIncomeAnnualInr ?? ""}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        minIncomeAnnualInr: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className={inputClass}
                  >
                    {INCOME_OPTIONS.map((opt) => (
                      <option key={String(opt.inr)} value={opt.inr ?? ""}>
                        {opt.labelKey ? t(opt.labelKey) : opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-soft bg-canvas px-4 py-3 text-sm font-medium text-ink">
                  <span>{t("prefs.acceptRemarriage")}</span>
                  <input
                    type="checkbox"
                    checked={draft.acceptRemarriage}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, acceptRemarriage: e.target.checked }))
                    }
                    className="h-4.5 w-4.5 rounded accent-accent"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-soft bg-canvas px-4 py-3 text-sm font-medium text-ink">
                  <span>{t("prefs.acceptDisability")}</span>
                  <input
                    type="checkbox"
                    checked={draft.acceptDisability}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, acceptDisability: e.target.checked }))
                    }
                    className="h-4.5 w-4.5 rounded accent-accent"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Step Navigation Footer */}
        <div className="relative mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-canvas px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t("prefs.back")}</span>
          </button>

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
            >
              <span>{t("prefs.continue")}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSave(draft)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:scale-[1.02] hover:bg-brand-hover active:scale-[0.98]"
            >
              <Check className="h-4 w-4" />
              <span>{t("prefs.savePreferences")}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
