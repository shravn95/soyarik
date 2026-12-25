import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  Briefcase,
  Compass,
  GraduationCap,
  Heart,
  Loader2,
  MapPin,
  Phone,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { CandidatePhoto } from "@/components/CandidatePhoto";
import { fetchCandidateDetail } from "@/lib/api";
import type { LocalShortlistRecord, LocalSwipeRecord } from "@/lib/localStore";
import { cn } from "@/lib/utils";

interface ShortlistPageProps {
  shortlists: Record<string, LocalShortlistRecord>;
  swipes: LocalSwipeRecord[];
  onToggleShortlist: (candidateId: string) => void;
  onUpdateNote: (candidateId: string, note: string) => void;
  onSelectCandidate: (candidateId: string) => void;
  onGoToDiscover: () => void;
  onGoToDirectory: () => void;
}

export function ShortlistPage({
  shortlists,
  swipes,
  onToggleShortlist,
  onUpdateNote,
  onSelectCandidate,
  onGoToDiscover,
  onGoToDirectory,
}: ShortlistPageProps) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<"shortlisted" | "liked">("shortlisted");

  const shortlistedItems = Object.values(shortlists).sort((a, b) => b.at - a.at);
  const likedItems = swipes
    .filter((s) => s.action === "like")
    .sort((a, b) => b.at - a.at);

  const activeIds =
    tab === "shortlisted"
      ? shortlistedItems.map((i) => i.candidateId)
      : likedItems.map((i) => i.candidateId);

  const queries = useQueries({
    queries: activeIds.map((id) => ({
      queryKey: ["candidate", id],
      queryFn: () => fetchCandidateDetail(id),
      staleTime: 5 * 60_000,
    })),
  });

  const isLoading = queries.some((q) => q.isPending);

  return (
    <div className="space-y-6">
      <div className="glass-card flex flex-col gap-4 rounded-[26px] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink">{t("shortlist.title")}</h2>
          <p className="mt-1 text-sm text-ink-muted">{t("shortlist.subtitle")}</p>
        </div>

        <div className="glass-inset inline-flex shrink-0 items-center self-start rounded-full p-1 sm:self-center">
          <button
            type="button"
            onClick={() => setTab("shortlisted")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200 sm:text-sm",
              tab === "shortlisted"
                ? "glass-chip-active text-gold"
                : "text-ink-muted hover:text-ink"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", tab === "shortlisted" && "fill-gold")} />
            <span>{t("shortlist.tabShortlisted")}</span>
            <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink">
              {shortlistedItems.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab("liked")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200 sm:text-sm",
              tab === "liked"
                ? "glass-chip-active text-leaf"
                : "text-ink-muted hover:text-ink"
            )}
          >
            <Heart className={cn("h-3.5 w-3.5", tab === "liked" && "fill-leaf")} />
            <span>{t("shortlist.tabLiked")}</span>
            <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink">
              {likedItems.length}
            </span>
          </button>
        </div>
      </div>

      {activeIds.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border-soft bg-surface/70 px-6 py-16 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-gold">
            {tab === "shortlisted" ? <Star className="h-6 w-6" /> : <Heart className="h-6 w-6 text-leaf" />}
          </div>
          <p className="text-base font-bold text-ink">
            {tab === "shortlisted"
              ? t("shortlist.emptyShortlistTitle")
              : t("shortlist.emptyLikedTitle")}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {tab === "shortlisted"
              ? t("shortlist.emptyShortlistSubtitle")
              : t("shortlist.emptyLikedSubtitle")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToDiscover}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-hover"
            >
              <Compass className="h-4 w-4" />
              <span>{t("shortlist.goToDiscover")}</span>
            </button>
            <button
              type="button"
              onClick={onGoToDirectory}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-surface px-5 py-2.5 text-xs font-bold text-ink hover:bg-surface-muted"
            >
              <Search className="h-4 w-4" />
              <span>{t("shortlist.goToDirectory")}</span>
            </button>
          </div>
        </div>
      )}

      {isLoading && activeIds.length > 0 && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>{t("common.loading")}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {queries.map((query, idx) => {
          const candidateId = activeIds[idx]!;
          const c = query.data;
          if (!c) return null;

          const shortlistEntry = shortlists[candidateId];
          const primaryPhone = c.phones[0]?.phone ?? null;

          return (
            <article
              key={c.id}
              className="glass-card flex flex-col rounded-[22px] p-4 transition-all duration-200"
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  onClick={() => onSelectCandidate(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectCandidate(c.id);
                    }
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                >
                  <CandidatePhoto
                    src={c.photos[0]?.url}
                    alt={c.nameMr}
                    nameEn={c.nameEn}
                    category={c.category}
                    className="h-20 w-[60px] shrink-0 rounded-2xl border border-border-soft"
                    initialsClassName="h-10 w-10 border-2 text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold text-ink",
                          c.category === "bride" ? "bg-petal" : "bg-aqua"
                        )}
                      >
                        {c.category === "bride" ? t("common.bride") : t("common.groom")}
                      </span>
                      {c.catalogs.map((cat) => (
                        <span
                          key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
                          className="rounded-full bg-berry px-2 py-0.5 text-[10px] font-bold tabular-nums text-white"
                        >
                          {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}
                          {cat.srNo !== null ? ` #${cat.srNo}` : ""}
                        </span>
                      ))}
                    </div>
                    <h3 className="truncate text-base font-extrabold text-ink hover:text-accent">
                      {c.nameMr}
                    </h3>
                    {c.birthYear !== null && (
                      <p className="text-xs font-medium text-ink-muted">
                        {c.birthYear}
                        {c.heightRaw ? ` · ${c.heightRaw}` : ""}
                        {c.subCaste ? ` · ${c.subCaste}` : ""}
                      </p>
                    )}
                  </div>
                </div>

                {tab === "shortlisted" ? (
                  <button
                    type="button"
                    onClick={() => onToggleShortlist(c.id)}
                    aria-label={t("shortlist.remove")}
                    title={t("shortlist.remove")}
                    className="shrink-0 cursor-pointer rounded-full border border-border-soft bg-canvas p-2 text-ink-muted hover:border-accent/40 hover:text-accent"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleShortlist(c.id)}
                    aria-label={t("deck.shortlist")}
                    className={cn(
                      "shrink-0 cursor-pointer rounded-full border p-2 transition-colors",
                      shortlistEntry
                        ? "border-gold/40 bg-gold-soft text-gold"
                        : "border-border-soft bg-canvas text-ink-muted hover:text-gold"
                    )}
                  >
                    <Star className={cn("h-4 w-4", shortlistEntry && "fill-gold")} />
                  </button>
                )}
              </div>

              <div className="mt-3 space-y-1 text-xs text-ink">
                {c.educationRaw && (
                  <div className="flex items-start gap-2">
                    <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <span className="line-clamp-1">{c.educationRaw}</span>
                  </div>
                )}
                {c.occupationRaw && (
                  <div className="flex items-start gap-2">
                    <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                    <span className="line-clamp-1">{c.occupationRaw}</span>
                  </div>
                )}
                {c.workCity && (
                  <div className="flex items-center gap-2 font-medium text-teal">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{c.workCity}</span>
                  </div>
                )}
              </div>

              {/* Family Review Note (for shortlisted items) */}
              {tab === "shortlisted" && shortlistEntry && (
                <div className="mt-3">
                  <textarea
                    rows={2}
                    value={shortlistEntry.note}
                    onChange={(e) => onUpdateNote(c.id, e.target.value)}
                    placeholder={t("shortlist.notePlaceholder")}
                    className="w-full resize-none rounded-xl border border-border-soft bg-canvas px-3 py-2 text-xs text-ink outline-none transition-colors placeholder:text-ink-muted/75 focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
                  />
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-border-soft/70 pt-2.5 text-xs">
                {primaryPhone ? (
                  <a
                    href={`tel:${primaryPhone}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-leaf hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{primaryPhone}</span>
                  </a>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => onSelectCandidate(c.id)}
                  className="cursor-pointer font-semibold text-accent hover:underline"
                >
                  {t("card.viewDetails")} →
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
