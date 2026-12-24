import {
  motion,
  useTransform,
  type MotionValue,
  type PanInfo,
} from "framer-motion";
import {
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Heart,
  Info,
  Lock,
  MapPin,
  Phone,
  Ruler,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { DeckItem } from "@soyarik/contracts";
import { apiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

interface SwipeCardProps {
  item: DeckItem;
  isTop: boolean;
  stackIndex: number;
  isShortlisted: boolean;
  dragX: MotionValue<number>;
  exitDirection: "left" | "right" | null;
  onSwipe: (direction: "left" | "right") => void;
  onOpenDetails: (candidateId: string) => void;
  onToggleShortlist: (candidateId: string) => void;
}

const SWIPE_THRESHOLD = 105;

function getInitials(nameEn: string, nameMr: string): string {
  const words = nameEn.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[words.length - 1]?.[0] ?? ""}`.toUpperCase();
  }
  if (words[0]) return words[0].slice(0, 2).toUpperCase();
  return nameMr.trim().slice(0, 2);
}

function getAge(birthYear: number | null): number | null {
  if (birthYear === null) return null;
  const age = new Date().getFullYear() - birthYear;
  return age >= 18 && age <= 90 ? age : null;
}

export function SwipeCard({
  item,
  isTop,
  stackIndex,
  isShortlisted,
  dragX,
  exitDirection,
  onSwipe,
  onOpenDetails,
  onToggleShortlist,
}: SwipeCardProps) {
  const { t, i18n } = useTranslation();
  const { candidate, compatibility } = item;
  const isBride = candidate.category === "bride";
  const age = getAge(candidate.birthYear);
  const initials = getInitials(candidate.nameEn, candidate.nameMr);

  // Top card reactive physics
  const rotate = useTransform(dragX, [-260, 0, 260], [-16, 0, 16]);
  const topScale = useTransform(dragX, [-220, 0, 220], [1.025, 1, 1.025]);

  // Directional stamps & translucent glow tint overlays
  const likeOpacity = useTransform(dragX, [24, 115], [0, 1]);
  const likeScale = useTransform(dragX, [24, 95, 150], [0.7, 1.08, 1]);
  const likeTint = useTransform(dragX, [10, 150], [0, 0.22]);

  const skipOpacity = useTransform(dragX, [-115, -24], [1, 0]);
  const skipScale = useTransform(dragX, [-150, -95, -24], [1, 1.08, 0.7]);
  const skipTint = useTransform(dragX, [-150, -10], [0.22, 0]);

  // Subtle card elevation for cards waiting underneath the top card
  const baseScale = Math.max(0.92, 1 - stackIndex * 0.045);
  const targetScale = Math.max(0.94, 1 - Math.max(0, stackIndex - 1) * 0.045);
  const baseY = stackIndex * 11;
  const targetY = Math.max(0, stackIndex - 1) * 11;
  const baseOpacity = Math.max(0.55, 1 - stackIndex * 0.2);
  const targetOpacity = Math.max(0.75, 1 - Math.max(0, stackIndex - 1) * 0.2);

  const behindScale = useTransform(dragX, [-180, 0, 180], [targetScale, baseScale, targetScale]);
  const behindY = useTransform(dragX, [-180, 0, 180], [targetY, baseY, targetY]);
  const behindOpacity = useTransform(
    dragX,
    [-180, 0, 180],
    [targetOpacity, baseOpacity, targetOpacity]
  );

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > 600) {
      onSwipe("right");
    } else if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -600) {
      onSwipe("left");
    }
  }

  const scoreTone =
    compatibility.score >= 80
      ? "bg-brand text-cream border-brand"
      : compatibility.score >= 60
        ? "bg-cream text-ink border-ink/15"
        : "bg-surface text-ink border-border-soft";

  return (
    <motion.article
      custom={exitDirection}
      style={
        isTop
          ? { x: dragX, rotate, scale: topScale, zIndex: 30 }
          : { scale: behindScale, y: behindY, opacity: behindOpacity, zIndex: 30 - stackIndex }
      }
      variants={{
        exit: (dir: "left" | "right" | null) => ({
          x: dir === "right" ? 520 : dir === "left" ? -520 : 0,
          rotate: dir === "right" ? 20 : dir === "left" ? -20 : 0,
          opacity: 0,
          scale: 0.94,
          transition: { duration: 0.34, ease: [0.32, 0.72, 0, 1] },
        }),
      }}
      initial={{ scale: 0.92, opacity: 0, y: 24 }}
      animate={{
        opacity: isTop ? 1 : baseOpacity,
        transition: { type: "spring", stiffness: 320, damping: 28 },
      }}
      exit="exit"
      drag={isTop ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.92}
      dragTransition={{ bounceStiffness: 420, bounceDamping: 26 }}
      whileTap={isTop ? { cursor: "grabbing" } : undefined}
      onDragEnd={isTop ? handleDragEnd : undefined}
      className={cn(
        "glass-deck-card absolute inset-0 flex flex-col overflow-hidden rounded-[2rem] will-change-transform",
        isTop ? "cursor-grab active:cursor-grabbing touch-none" : "pointer-events-none"
      )}
    >
      {/* Dynamic directional glass sheen overlays */}
      {isTop && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ opacity: likeTint }}
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-br from-leaf/45 via-leaf/15 to-transparent"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: skipTint }}
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-bl from-pass/45 via-pass/15 to-transparent"
          />

          {/* Elastic LIKE Stamp */}
          <motion.div
            style={{ opacity: likeOpacity, scale: likeScale }}
            className="pointer-events-none absolute left-5 top-20 z-20 inline-flex -rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-leaf bg-surface/90 px-4 py-1.5 text-lg font-extrabold tracking-wide text-leaf shadow-xl backdrop-blur-md"
          >
            <Heart className="h-5 w-5 fill-leaf" />
            <span>{t("deck.likeStamp")}</span>
          </motion.div>

          {/* Elastic SKIP Stamp */}
          <motion.div
            style={{ opacity: skipOpacity, scale: skipScale }}
            className="pointer-events-none absolute right-5 top-20 z-20 inline-flex rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-pass bg-surface/90 px-4 py-1.5 text-lg font-extrabold tracking-wide text-pass shadow-xl backdrop-blur-md"
          >
            <X className="h-5 w-5 stroke-[3]" />
            <span>{t("deck.passStamp")}</span>
          </motion.div>
        </>
      )}

      {/* Hero Header (Photo or exact Color Hunt palette backdrop: #FCB7C7 / #9ED3DC / #F7FFE0) */}
      <div
        className={cn(
          "relative flex h-44 shrink-0 flex-col items-center justify-center overflow-hidden px-4 sm:h-48",
          isBride
            ? "bg-gradient-to-br from-petal via-petal/65 to-cream"
            : "bg-gradient-to-br from-aqua via-aqua/70 to-cream"
        )}
      >
        {candidate.primaryPhotoUrl ? (
          <img
            src={apiUrl(candidate.primaryPhotoUrl)}
            alt={candidate.nameMr}
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <>
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-surface/55 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-surface/45 blur-2xl" />
            <div
              className={cn(
                "relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-surface text-3xl font-extrabold tracking-tight text-white shadow-xl",
                isBride
                  ? "bg-gradient-to-br from-berry to-accent"
                  : "bg-brand"
              )}
            >
              {initials}
            </div>
          </>
        )}

        {/* Top Bar Overlay */}
        <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold shadow-sm",
              scoreTone
            )}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            {t("deck.matchPercent", { score: compatibility.score })}
          </span>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {candidate.catalogs.slice(0, 1).map((cat) => (
              <span
                key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
                className="inline-flex items-center gap-1 rounded-full bg-berry px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shadow-sm"
              >
                {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}
                {cat.srNo !== null ? ` #${cat.srNo}` : ""}
              </span>
            ))}

            {isTop && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.85 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleShortlist(candidate.id);
                }}
                aria-label={t("deck.shortlist")}
                className={cn(
                  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border-soft bg-surface shadow-sm transition-colors hover:scale-105",
                  isShortlisted ? "bg-cream text-accent" : "text-ink-muted hover:text-accent"
                )}
              >
                <Star className={cn("h-4 w-4", isShortlisted && "fill-accent text-accent")} />
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="relative z-10 flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {candidate.nameMr}
            </h3>
            {candidate.maritalStatus === "remarriage" && (
              <span className="rounded-full bg-coral-soft px-2 py-0.5 text-[10px] font-bold text-coral">
                {t("card.remarriage")}
              </span>
            )}
          </div>
          {candidate.nameEn &&
            candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() && (
              <p className="text-xs font-medium capitalize text-ink-muted">{candidate.nameEn}</p>
            )}
        </div>

        {/* Key Numeric Facts */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums text-ink">
          {candidate.birthYear !== null && (
            <span className="rounded-lg bg-surface-muted px-2.5 py-1">
              {candidate.birthYear}
              {age !== null ? ` · ${age} ${t("common.years")}` : ""}
            </span>
          )}
          {candidate.heightRaw && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-aqua/45 px-2.5 py-1">
              <Ruler className="h-3.5 w-3.5 text-ink" />
              {candidate.heightRaw}
            </span>
          )}
          {candidate.subCaste && (
            <span className="rounded-lg border border-ink/10 bg-cream px-2.5 py-1 text-ink">
              {candidate.subCaste}
            </span>
          )}
        </div>

        {/* Matched Criteria Pills */}
        {compatibility.matchedCriteria.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {compatibility.matchedCriteria.map((key) => (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full bg-leaf-soft px-2.5 py-0.5 text-[11px] font-semibold text-leaf"
              >
                <CheckCircle2 className="h-3 w-3" />
                {t(`deck.criteria.${key}`)}
              </span>
            ))}
          </div>
        )}

        {/* Education / Occupation / City / Income */}
        <div className="space-y-1.5 text-sm text-ink">
          {candidate.educationRaw && (
            <div className="flex items-start gap-2">
              <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span className="line-clamp-2">{candidate.educationRaw}</span>
            </div>
          )}
          {candidate.occupationRaw && (
            <div className="flex items-start gap-2">
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
              <span className="line-clamp-2">{candidate.occupationRaw}</span>
            </div>
          )}
          {candidate.workCity && (
            <div className="flex items-center gap-2 text-xs font-medium text-teal">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>{candidate.workCity}</span>
            </div>
          )}
          {candidate.incomeRaw && (
            <p className="pt-0.5 text-sm font-bold text-accent">{candidate.incomeRaw}</p>
          )}
        </div>

        {/* Footer row */}
        <div className="mt-auto flex items-center justify-between border-t border-border-soft/70 pt-3">
          {candidate.primaryPhone ? (
            <a
              href={`tel:${candidate.primaryPhone}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-leaf hover:underline"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{candidate.primaryPhone}</span>
            </a>
          ) : candidate.contactHidden ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-bold text-ink">
              <Lock className="h-3 w-3 text-berry" />
              {t("profile.contactHidden")}
            </span>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(candidate.id);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-hover"
          >
            <Info className="h-3.5 w-3.5" />
            <span>{t("card.viewDetails")}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
