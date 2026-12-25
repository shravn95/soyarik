import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  CandidateCategory,
  CandidateSearchSort,
  MaritalStatus,
} from "@soyarik/contracts";
import {
  fetchCandidateMeta,
  fetchCandidatesSearch,
  type CandidateSearchParams,
} from "@/lib/api";
import {
  useVoiceSearch,
  VoiceSearchButton,
  VoiceSearchStatusBar,
} from "@/components/VoiceSearchButton";
import { useDebouncedValue } from "@/lib/useDebounce";
import type { LocalShortlistRecord } from "@/lib/localStore";
import { cn } from "@/lib/utils";
import { CandidateCard } from "./CandidateCard";

interface SearchPageProps {
  shortlists: Record<string, LocalShortlistRecord>;
  onToggleShortlist: (candidateId: string) => void;
  onSelectCandidate: (candidateId: string) => void;
}

const PAGE_SIZE = 20;

const HEIGHT_OPTIONS: Array<{ inches: number; label: string }> = [
  { inches: 58, label: "4'10\"" },
  { inches: 60, label: "5'0\"" },
  { inches: 62, label: "5'2\"" },
  { inches: 63, label: "5'3\"" },
  { inches: 64, label: "5'4\"" },
  { inches: 65, label: "5'5\"" },
  { inches: 66, label: "5'6\"" },
  { inches: 67, label: "5'7\"" },
  { inches: 68, label: "5'8\"" },
  { inches: 70, label: "5'10\"" },
  { inches: 72, label: "6'0\"" },
  { inches: 74, label: "6'2\"" },
];

const INCOME_OPTIONS: Array<{ inr: number; label: string }> = [
  { inr: 300_000, label: "₹3L+" },
  { inr: 500_000, label: "₹5L+" },
  { inr: 800_000, label: "₹8L+" },
  { inr: 1_000_000, label: "₹10L+" },
  { inr: 1_500_000, label: "₹15L+" },
  { inr: 2_000_000, label: "₹20L+" },
];

export function SearchPage({
  shortlists,
  onToggleShortlist,
  onSelectCandidate,
}: SearchPageProps) {
  const { t, i18n } = useTranslation();

  const [rawQuery, setRawQuery] = useState("");
  const debouncedQuery = useDebouncedValue(rawQuery, 250);

  const voice = useVoiceSearch((transcript) => {
    setRawQuery(transcript);
    setPage(0);
  });

  const [showFilters, setShowFilters] = useState(false);
  const [category, setCategory] = useState<CandidateCategory | "">("");
  const [catalogSlug, setCatalogSlug] = useState("");
  const [subCaste, setSubCaste] = useState("");
  const [workCity, setWorkCity] = useState("");
  const [birthYearMin, setBirthYearMin] = useState("");
  const [birthYearMax, setBirthYearMax] = useState("");
  const [heightMinInches, setHeightMinInches] = useState("");
  const [heightMaxInches, setHeightMaxInches] = useState("");
  const [educationLevelMin, setEducationLevelMin] = useState("");
  const [incomeMinAnnualInr, setIncomeMinAnnualInr] = useState("");
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus | "">("");
  const [hasDisabilityOnly, setHasDisabilityOnly] = useState(false);
  const [sort, setSort] = useState<CandidateSearchSort | "">("");
  const [page, setPage] = useState(0);

  const metaQuery = useQuery({
    queryKey: ["candidates", "meta"],
    queryFn: fetchCandidateMeta,
    staleTime: 5 * 60_000,
  });

  const searchParams: CandidateSearchParams = {
    q: debouncedQuery.trim() || undefined,
    catalogSlug: catalogSlug || undefined,
    category: category || undefined,
    subCaste: subCaste || undefined,
    workCity: workCity || undefined,
    birthYearMin: birthYearMin ? Number(birthYearMin) : undefined,
    birthYearMax: birthYearMax ? Number(birthYearMax) : undefined,
    heightMinInches: heightMinInches ? Number(heightMinInches) : undefined,
    heightMaxInches: heightMaxInches ? Number(heightMaxInches) : undefined,
    educationLevelMin: educationLevelMin ? Number(educationLevelMin) : undefined,
    incomeMinAnnualInr: incomeMinAnnualInr ? Number(incomeMinAnnualInr) : undefined,
    maritalStatus: maritalStatus || undefined,
    hasDisability: hasDisabilityOnly ? true : undefined,
    sort: sort || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  };

  const searchQuery = useQuery({
    queryKey: ["candidates", "search", searchParams],
    queryFn: () => fetchCandidatesSearch(searchParams),
    placeholderData: keepPreviousData,
  });

  const activeFilterCount = [
    catalogSlug,
    subCaste,
    workCity,
    birthYearMin,
    birthYearMax,
    heightMinInches,
    heightMaxInches,
    educationLevelMin,
    incomeMinAnnualInr,
    maritalStatus,
    hasDisabilityOnly ? "1" : "",
    sort,
  ].filter(Boolean).length;

  function resetAllFilters() {
    setCatalogSlug("");
    setSubCaste("");
    setWorkCity("");
    setBirthYearMin("");
    setBirthYearMax("");
    setHeightMinInches("");
    setHeightMaxInches("");
    setEducationLevelMin("");
    setIncomeMinAnnualInr("");
    setMaritalStatus("");
    setHasDisabilityOnly(false);
    setSort("");
    setPage(0);
  }

  function updateFilter<T>(setter: (v: T) => void, value: T) {
    setter(value);
    setPage(0);
  }

  const data = searchQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const meta = metaQuery.data;

  const selectClassName =
    "glass-inset w-full rounded-xl px-3 py-2 text-sm text-ink outline-none transition-all focus:border-accent focus:bg-surface/90 focus:ring-2 focus:ring-accent/15";

  return (
    <div className="space-y-6">
      {/* Search Hero & Controls */}
      <section className="glass-card relative overflow-hidden rounded-[26px] p-5 sm:p-6">
        <div className="relative space-y-4">
          {/* Main Search Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={rawQuery}
                onChange={(e) => {
                  setRawQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={t("search.placeholder")}
                className={cn(
                  "glass-inset w-full rounded-2xl py-3 pl-11 text-sm text-ink outline-none transition-all placeholder:text-ink-muted/80 focus:border-accent focus:bg-surface/90 focus:ring-2 focus:ring-accent/15 sm:text-base",
                  rawQuery ? "pr-24" : "pr-14"
                )}
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {rawQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawQuery("");
                      voice.clearFeedback();
                      setPage(0);
                    }}
                    aria-label={t("common.clear")}
                    className="cursor-pointer rounded-full p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <VoiceSearchButton voice={voice} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all",
                showFilters || activeFilterCount > 0
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-border-soft bg-canvas text-ink hover:bg-surface-muted"
              )}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>{showFilters ? t("search.hideFilters") : t("search.filters")}</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Voice Search Live Status / Locale Selector */}
          <VoiceSearchStatusBar voice={voice} activeQuery={rawQuery} />

          {/* Category Tabs + Catalog Pill */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="glass-inset inline-flex items-center rounded-full p-1">
              {(
                [
                  { value: "", label: t("common.all"), count: meta?.total },
                  { value: "bride", label: t("common.bride"), count: meta?.brides },
                  { value: "groom", label: t("common.groom"), count: meta?.grooms },
                ] as const
              ).map((tab) => {
                const isActive = category === tab.value;
                return (
                  <button
                    key={tab.value || "all"}
                    type="button"
                    onClick={() => updateFilter(setCategory, tab.value)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 sm:text-sm",
                      isActive
                        ? "glass-chip-active text-accent"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          isActive ? "bg-accent-soft text-accent" : "bg-surface/70 text-ink-muted"
                        )}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Catalog quick selector */}
            {meta && meta.catalogs.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="hidden text-xs font-medium text-ink-muted sm:inline">
                  {t("common.catalog")}:
                </span>
                <select
                  value={catalogSlug}
                  onChange={(e) => updateFilter(setCatalogSlug, e.target.value)}
                  className="rounded-xl border border-border-soft bg-canvas px-3 py-1.5 text-xs font-semibold text-ink outline-none focus:border-accent"
                >
                  <option value="">{t("search.allCatalogs")}</option>
                  {meta.catalogs.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)} ({cat.year}) —{" "}
                      {cat.candidateCount}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Collapsible Filters Panel */}
          {showFilters && (
            <div className="glass-inset space-y-4 rounded-[20px] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.subCaste")}
                  </span>
                  <select
                    value={subCaste}
                    onChange={(e) => updateFilter(setSubCaste, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.allSubCastes")}</option>
                    {meta?.subCastes.map((sc) => (
                      <option key={sc.value} value={sc.value}>
                        {sc.value} ({sc.count})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">{t("search.city")}</span>
                  <select
                    value={workCity}
                    onChange={(e) => updateFilter(setWorkCity, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.allCities")}</option>
                    {meta?.workCities.map((city) => (
                      <option key={city.value} value={city.value}>
                        {city.value} ({city.count})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.educationMin")}
                  </span>
                  <select
                    value={educationLevelMin}
                    onChange={(e) => updateFilter(setEducationLevelMin, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.any")}</option>
                    <option value="1">{t("search.edu1")}</option>
                    <option value="2">{t("search.edu2")}</option>
                    <option value="3">{t("search.edu3")}</option>
                    <option value="4">{t("search.edu4")}</option>
                    <option value="5">{t("search.edu5")}</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.incomeMin")}
                  </span>
                  <select
                    value={incomeMinAnnualInr}
                    onChange={(e) => updateFilter(setIncomeMinAnnualInr, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.any")}</option>
                    {INCOME_OPTIONS.map((opt) => (
                      <option key={opt.inr} value={String(opt.inr)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.birthYearFrom")}
                  </span>
                  <input
                    type="number"
                    min={meta?.birthYearRange.min ?? 1950}
                    max={meta?.birthYearRange.max ?? 2010}
                    placeholder={String(meta?.birthYearRange.min ?? 1985)}
                    value={birthYearMin}
                    onChange={(e) => updateFilter(setBirthYearMin, e.target.value)}
                    className={selectClassName}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.birthYearTo")}
                  </span>
                  <input
                    type="number"
                    min={meta?.birthYearRange.min ?? 1950}
                    max={meta?.birthYearRange.max ?? 2010}
                    placeholder={String(meta?.birthYearRange.max ?? 2005)}
                    value={birthYearMax}
                    onChange={(e) => updateFilter(setBirthYearMax, e.target.value)}
                    className={selectClassName}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.heightFrom")}
                  </span>
                  <select
                    value={heightMinInches}
                    onChange={(e) => updateFilter(setHeightMinInches, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.any")}</option>
                    {HEIGHT_OPTIONS.map((opt) => (
                      <option key={opt.inches} value={String(opt.inches)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.heightTo")}
                  </span>
                  <select
                    value={heightMaxInches}
                    onChange={(e) => updateFilter(setHeightMaxInches, e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">{t("search.any")}</option>
                    {HEIGHT_OPTIONS.map((opt) => (
                      <option key={opt.inches} value={String(opt.inches)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">
                    {t("search.maritalStatus")}
                  </span>
                  <select
                    value={maritalStatus}
                    onChange={(e) =>
                      updateFilter(setMaritalStatus, e.target.value as MaritalStatus | "")
                    }
                    className={selectClassName}
                  >
                    <option value="">{t("search.any")}</option>
                    <option value="never_married">{t("search.neverMarried")}</option>
                    <option value="remarriage">{t("search.remarriage")}</option>
                    <option value="divorced">{t("search.divorced")}</option>
                    <option value="widowed">{t("search.widowed")}</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-ink-muted">{t("search.sort")}</span>
                  <select
                    value={sort}
                    onChange={(e) =>
                      updateFilter(setSort, e.target.value as CandidateSearchSort | "")
                    }
                    className={selectClassName}
                  >
                    <option value="">
                      {debouncedQuery.trim() ? t("search.sortRelevance") : t("search.sortSrNo")}
                    </option>
                    <option value="sr_no">{t("search.sortSrNo")}</option>
                    <option value="birth_year_desc">{t("search.sortBirthYearDesc")}</option>
                    <option value="birth_year_asc">{t("search.sortBirthYearAsc")}</option>
                    <option value="height_desc">{t("search.sortHeightDesc")}</option>
                    <option value="income_desc">{t("search.sortIncomeDesc")}</option>
                  </select>
                </label>

                <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-border-soft bg-canvas px-3 py-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={hasDisabilityOnly}
                    onChange={(e) => updateFilter(setHasDisabilityOnly, e.target.checked)}
                    className="h-4 w-4 rounded accent-accent"
                  />
                  <span>{t("search.disabilityOnly")}</span>
                </label>
              </div>

              {activeFilterCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t("common.reset")}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Results Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
        <div className="flex items-center gap-2">
          {searchQuery.isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
          ) : null}
          {data && (
            <>
              <span className="font-semibold text-ink">
                {t("search.resultsCount", { count: data.total })}
              </span>
              {data.matchType === "sr_no" && (
                <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
                  {t("search.srMatchBadge")}
                </span>
              )}
            </>
          )}
        </div>

        {data && (
          <span className="text-xs text-ink-muted">
            {t("search.queryTime", { ms: Math.round(data.tookMs) })}
          </span>
        )}
      </div>

      {/* Error State */}
      {searchQuery.isError && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-pass/25 bg-pass-soft p-8 text-center">
          <p className="text-sm font-medium text-pass">{t("common.error")}</p>
          <button
            type="button"
            onClick={() => void searchQuery.refetch()}
            className="cursor-pointer rounded-full bg-pass px-4 py-2 text-xs font-semibold text-white hover:brightness-95"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {/* Primary Candidate Results Grid */}
      {data && data.candidates.length > 0 && (
        <div
          className={cn(
            "grid grid-cols-1 gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            searchQuery.isPlaceholderData && "opacity-60"
          )}
        >
          {data.candidates.map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              onSelect={onSelectCandidate}
              isShortlisted={Boolean(shortlists[candidate.id])}
              onToggleShortlist={onToggleShortlist}
            />
          ))}
        </div>
      )}

      {/* Empty primary state (when no family matches either) */}
      {data && data.candidates.length === 0 && data.familyMatches.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border-soft bg-surface/60 px-6 py-16 text-center">
          <p className="text-base font-semibold text-ink">{t("search.noResultsTitle")}</p>
          <p className="mt-1 text-sm text-ink-muted">{t("search.noResultsSubtitle")}</p>
          {(activeFilterCount > 0 || rawQuery) && (
            <button
              type="button"
              onClick={() => {
                setRawQuery("");
                resetAllFilters();
              }}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-surface px-4 py-2 text-xs font-semibold text-accent hover:bg-surface-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t("common.reset")}</span>
            </button>
          )}
        </div>
      )}

      {/* Pagination */}
      {data && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-soft bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t("common.previous")}</span>
          </button>

          <span className="text-xs font-semibold text-ink-muted">
            {page + 1} / {totalPages}
          </span>

          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => {
              setPage((p) => p + 1);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border-soft bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>{t("common.next")}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Secondary Sub-Section: Other Family Matches (Father / Mother / Maternal Family) */}
      {data && data.familyMatches.length > 0 && (
        <section className="space-y-4 border-t border-border-soft pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold-soft text-gold">
              <Users className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-ink">{t("search.familySectionTitle")}</h3>
            <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-gold">
              {t("search.familySectionCount", { count: data.familyTotal })}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.familyMatches.map((match) => (
              <CandidateCard
                key={match.id}
                candidate={match}
                onSelect={onSelectCandidate}
                isShortlisted={Boolean(shortlists[match.id])}
                onToggleShortlist={onToggleShortlist}
                familyMatch={{
                  matchedField: match.matchedField,
                  matchedValue: match.matchedValue,
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
