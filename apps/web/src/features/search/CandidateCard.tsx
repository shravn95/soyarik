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
import { CandidatePhoto } from "@/components/CandidatePhoto";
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
        "glass-card group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[24px] bg-white text-left transition-all duration-200",
        "hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
        familyMatch && "ring-1 ring-berry/35"
      )}
    >
      {/* Bumble-Style Full-Bleed Portrait Photo Header */}
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        <CandidatePhoto
          src={candidate.primaryPhotoUrl}
          alt={candidate.nameMr}
          nameEn={candidate.nameEn}
          category={candidate.category}
          className="h-full w-full"
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          initialsClassName="h-20 w-20 text-2xl"
        />

        {/* Top Row Overlays: Category, Catalog #Sr, Claimed & Shortlist Star */}
        <div className="absolute inset-x-2.5 top-2.5 z-10 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-ink shadow-sm",
                isBride ? "bg-petal/95" : "bg-aqua/95"
              )}
            >
              {isBride ? t("common.bride") : t("common.groom")}
            </span>

            {candidate.catalogs.slice(0, 1).map((cat) => (
              <span
                key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
                className="inline-flex items-center gap-1 rounded-full bg-berry/95 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white shadow-sm"
              >
                <span>{i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}</span>
                {cat.srNo !== null && <span>#{cat.srNo}</span>}
              </span>
            ))}

            {candidate.isClaimed && (
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/95 text-leaf shadow-sm"
                title={t("card.claimed")}
              >
                <ShieldCheck className="h-3 w-3" />
              </span>
            )}
          </div>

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
                "flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-md transition-all active:scale-90",
                isShortlisted
                  ? "bg-cream text-accent ring-1 ring-accent/35"
                  : "bg-white/92 text-ink hover:bg-cream hover:text-accent"
              )}
            >
              <Star className={cn("h-4 w-4", isShortlisted && "fill-accent text-accent")} />
            </button>
          )}
        </div>

        {/* Bottom Scrim Gradient + Overlaid Name, Age & Work City */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink/90 via-ink/45 to-transparent"
        />

        <div className="absolute inset-x-3 bottom-2.5 z-10 text-white">
          <h3 className="line-clamp-1 text-[17px] font-extrabold leading-snug tracking-[-0.02em] drop-shadow-xs">
            {candidate.nameMr}
            {age !== null ? (
              <span className="font-semibold text-white/90">, {age}</span>
            ) : null}
          </h3>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] font-medium text-white/85">
            {candidate.workCity ? (
              <span className="inline-flex min-w-0 items-center gap-1 truncate font-bold text-white">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{candidate.workCity}</span>
              </span>
            ) : candidate.nameEn &&
              candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() ? (
              <span className="truncate capitalize">{candidate.nameEn}</span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Crisp Compact Card Body */}
      <div className="flex flex-1 flex-col p-3.5">
        {familyMatch && (
          <div className="mb-2.5 rounded-xl border border-ink/10 bg-cream px-2.5 py-1.5 text-[11px] text-ink">
            <div className="flex items-center gap-1.5 font-bold">
              <Users className="h-3 w-3 shrink-0 text-berry" />
              <span>{t(`search.matchedField.${familyMatch.matchedField}`)}</span>
            </div>
            {familyMatch.matchedValue && (
              <p className="mt-0.5 line-clamp-1 text-ink-muted">{familyMatch.matchedValue}</p>
            )}
          </div>
        )}

        {/* Key Fact Pills */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1 text-[11px] tabular-nums text-ink">
          {candidate.heightRaw && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 font-bold">
              <Ruler className="h-3 w-3 shrink-0 text-ink-muted" />
              {candidate.heightRaw}
            </span>
          )}
          {candidate.subCaste && (
            <span className="inline-flex items-center gap-1 rounded-full border border-ink/8 bg-cream px-2 py-0.5 font-bold">
              <Sparkles className="h-2.5 w-2.5 shrink-0 text-berry" />
              {candidate.subCaste}
            </span>
          )}
          {candidate.maritalStatus === "remarriage" && (
            <span className="rounded-full bg-coral-soft px-2 py-0.5 font-bold text-coral">
              {t("card.remarriage")}
            </span>
          )}
          {candidate.hasDisability && (
            <span className="rounded-full bg-aqua/40 px-2 py-0.5 font-bold text-ink">
              {t("card.disability")}
            </span>
          )}
        </div>

        {/* Education / Occupation / Income */}
        <div className="flex-1 space-y-1 text-xs text-ink">
          {candidate.educationRaw && (
            <div className="flex items-start gap-1.5">
              <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="line-clamp-1 font-semibold">{candidate.educationRaw}</span>
            </div>
          )}
          {candidate.occupationRaw && (
            <div className="flex items-start gap-1.5">
              <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
              <span className="line-clamp-1 text-ink-muted">{candidate.occupationRaw}</span>
            </div>
          )}
          {candidate.incomeRaw && (
            <p className="pt-0.5 text-[11px] font-extrabold text-berry">{candidate.incomeRaw}</p>
          )}
        </div>

        {/* Footer: Primary Phone + Ink-Black View Button */}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border-soft pt-2.5 text-xs">
          {candidate.primaryPhone ? (
            <a
              href={`tel:${candidate.primaryPhone}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-w-0 items-center gap-1 truncate font-bold tabular-nums text-ink hover:text-accent"
            >
              <Phone className="h-3.5 w-3.5 shrink-0 text-leaf" />
              <span className="truncate">{candidate.primaryPhone}</span>
            </a>
          ) : candidate.contactHidden ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-ink">
              <Lock className="h-3 w-3 text-berry" />
              {t("profile.contactHidden")}
            </span>
          ) : (
            <span />
          )}

          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold text-white transition-all group-hover:bg-accent">
            <span>{t("card.viewDetails")}</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </article>
  );
}
