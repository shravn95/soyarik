import {
  ArrowUpRight,
  Briefcase,
  GraduationCap,
  Lock,
  MapPin,
  Phone,
  Ruler,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CandidateSummary, FamilyMatch } from "@soyarik/contracts";
import { cn } from "@/lib/utils";

interface CandidateCardProps {
  candidate: CandidateSummary;
  onSelect: (id: string) => void;
  isShortlisted?: boolean;
  onToggleShortlist?: (id: string) => void;
  familyMatch?: Pick<FamilyMatch, "matchedField" | "matchedValue">;
}

function getAge(birthYear: number | null): number | null {
  if (birthYear === null) return null;
  const age = new Date().getFullYear() - birthYear;
  return age >= 18 && age <= 90 ? age : null;
}

export function CandidateCard({
  candidate,
  onSelect,
  isShortlisted,
  onToggleShortlist,
  familyMatch,
}: CandidateCardProps) {
  const { t, i18n } = useTranslation();
  const isBride = candidate.category === "bride";
  const age = getAge(candidate.birthYear);

  return (
    <article
      onClick={() => onSelect(candidate.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(candidate.id);
        }
      }}
      className={cn(
        "glass-card group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[24px] p-4 text-left transition-all duration-200",
        "hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
        familyMatch && "ring-1 ring-berry/35"
      )}
    >
      {/* Crisp Palette Accent Strip (Petal Pink #FCB7C7 for Bride, Aqua #9ED3DC for Groom) */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-1.5",
          isBride
            ? "bg-gradient-to-r from-petal via-berry to-accent"
            : "bg-gradient-to-r from-aqua via-teal to-cream"
        )}
      />

      {/* Top Row: Exact Color Hunt Pills (#FCB7C7 / #9ED3DC / #CA6180 / #F7FFE0) */}
      <div className="mb-3 mt-1 flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold text-ink",
            isBride ? "bg-petal" : "bg-aqua"
          )}
        >
          {isBride ? t("common.bride") : t("common.groom")}
        </span>

        {candidate.catalogs.map((cat) => (
          <span
            key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
            className="inline-flex items-center gap-1 rounded-full bg-berry px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white"
          >
            <span>{i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}</span>
            {cat.srNo !== null && <span>#{cat.srNo}</span>}
          </span>
        ))}

        {candidate.maritalStatus === "remarriage" && (
          <span className="inline-flex items-center rounded-full bg-coral-soft px-2 py-0.5 text-[11px] font-bold text-coral">
            {t("card.remarriage")}
          </span>
        )}

        {candidate.hasDisability && (
          <span className="inline-flex items-center rounded-full bg-aqua/40 px-2 py-0.5 text-[11px] font-bold text-ink">
            {t("card.disability")}
          </span>
        )}

        {candidate.isClaimed && (
          <span
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-leaf"
            title={t("card.claimed")}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
        )}

        {onToggleShortlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleShortlist(candidate.id);
            }}
            aria-label={t("deck.shortlist")}
            title={t("deck.shortlist")}
            className={cn(
              "ml-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-90",
              isShortlisted
                ? "border-ink/15 bg-cream text-ink shadow-xs"
                : "border-transparent text-ink-muted hover:border-border-soft hover:bg-cream hover:text-ink"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", isShortlisted && "fill-accent text-accent")} />
          </button>
        )}
      </div>

      {/* Family Match Banner (#F7FFE0 Butter Cream with bold ink) */}
      {familyMatch && (
        <div className="mb-3 rounded-xl border border-ink/10 bg-cream px-2.5 py-1.5 text-xs text-ink">
          <div className="flex items-center gap-1.5 font-bold">
            <Users className="h-3.5 w-3.5 shrink-0 text-berry" />
            <span>{t(`search.matchedField.${familyMatch.matchedField}`)}</span>
          </div>
          {familyMatch.matchedValue && (
            <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
              {familyMatch.matchedValue}
            </p>
          )}
        </div>
      )}

      {/* Bold Dribbble Candidate Name */}
      <div className="mb-2.5">
        <h3 className="text-[17px] font-extrabold leading-snug tracking-[-0.02em] text-ink transition-colors group-hover:text-accent">
          {candidate.nameMr}
        </h3>
        {candidate.nameEn && candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() && (
          <p className="text-xs font-medium capitalize text-ink-muted">{candidate.nameEn}</p>
        )}
      </div>

      {/* Compact Key Facts (Butter Cream #F7FFE0 sub-caste pill) */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-ink">
        {candidate.birthYear !== null && (
          <span className="rounded-lg bg-surface-muted px-2 py-0.5 font-bold">
            {candidate.birthYear}
            {age !== null ? ` · ${age} ${t("common.years")}` : ""}
          </span>
        )}
        {candidate.heightRaw && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2 py-0.5 font-semibold">
            <Ruler className="h-3 w-3 shrink-0 text-ink-muted" />
            {candidate.heightRaw}
          </span>
        )}
        {candidate.subCaste && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-ink/8 bg-cream px-2 py-0.5 font-bold text-ink">
            <Sparkles className="h-3 w-3 shrink-0 text-berry" />
            {candidate.subCaste}
          </span>
        )}
      </div>

      {/* Education / Occupation / City / Income */}
      <div className="flex-1 space-y-1.5 text-xs text-ink">
        {candidate.educationRaw && (
          <div className="flex items-start gap-2">
            <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="line-clamp-2 font-medium">{candidate.educationRaw}</span>
          </div>
        )}
        {candidate.occupationRaw && (
          <div className="flex items-start gap-2">
            <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span className="line-clamp-2">{candidate.occupationRaw}</span>
          </div>
        )}
        {candidate.workCity && (
          <div className="flex items-center gap-2 font-bold text-teal">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{candidate.workCity}</span>
          </div>
        )}
        {candidate.incomeRaw && (
          <p className="pt-0.5 text-xs font-extrabold text-berry">{candidate.incomeRaw}</p>
        )}
      </div>

      {/* Footer: Primary phone + Bold Ink-Black View button */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-soft pt-3 text-xs">
        {candidate.primaryPhone ? (
          <a
            href={`tel:${candidate.primaryPhone}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 font-bold tabular-nums text-ink hover:text-accent"
          >
            <Phone className="h-3.5 w-3.5 text-leaf" />
            <span>{candidate.primaryPhone}</span>
          </a>
        ) : candidate.contactHidden ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[11px] font-bold text-ink">
            <Lock className="h-3 w-3 text-berry" />
            {t("profile.contactHidden")}
          </span>
        ) : (
          <span />
        )}

        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-[11px] font-bold text-white transition-all group-hover:bg-accent">
          <span>{t("card.viewDetails")}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </article>
  );
}
