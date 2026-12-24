import { useEffect, useRef } from "react";
import {
  animate,
  motion,
  useMotionValue,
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
  deckProgress: MotionValue<number>;
  exitCommand: { id: string; dir: "left" | "right" } | null;
  onSwipeCommit: (direction: "left" | "right") => void;
  onOpenDetails: (candidateId: string) => void;
  onToggleShortlist: (candidateId: string) => void;
}

const SWIPE_THRESHOLD = 75;
const SWIPE_VELOCITY = 420;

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
  deckProgress,
  exitCommand,
  onSwipeCommit,
  onOpenDetails,
  onToggleShortlist,
}: SwipeCardProps) {
  const { t, i18n } = useTranslation();
  const { candidate, compatibility } = item;
  const isBride = candidate.category === "bride";
  const age = getAge(candidate.birthYear);
  const initials = getInitials(candidate.nameEn, candidate.nameMr);

  // Each card owns its own independent X motion value so exits NEVER yank or stutter.
  const cardX = useMotionValue(0);
  const committedRef = useRef(false);

  // Mirror the top card's live drag into shared deckProgress for smooth behind-card & dock reaction.
  useEffect(() => {
    if (!isTop) return;
    deckProgress.set(cardX.get());
    return cardX.on("change", (latest) => {
      if (!committedRef.current) {
        deckProgress.set(latest);
      }
    });
  }, [isTop, cardX, deckProgress]);

  const flyOutAndCommit = (dir: "left" | "right") => {
    if (committedRef.current) return;
    committedRef.current = true;
    const distance = typeof window !== "undefined" ? Math.max(460, window.innerWidth + 120) : 520;
    const targetX = dir === "right" ? distance : -distance;
    deckProgress.set(dir === "right" ? 160 : -160);

    animate(cardX, targetX, {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        deckProgress.set(0);
        onSwipeCommit(dir);
      },
    });
  };

  // Trigger smooth fly-off when user taps Like/Skip button or presses Arrow keys.
  useEffect(() => {
    if (!isTop || !exitCommand || exitCommand.id !== candidate.id) return;
    flyOutAndCommit(exitCommand.dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitCommand, isTop, candidate.id]);

  // Top card GPU-only transforms (transform + opacity only — zero expensive blur reflows)
  const rotate = useTransform(cardX, [-260, 0, 260], [-14, 0, 14]);
  const likeOpacity = useTransform(cardX, [20, 95], [0, 1]);
  const likeScale = useTransform(cardX, [20, 85, 140], [0.75, 1.06, 1]);
  const likeTint = useTransform(cardX, [6, 130], [0, 0.36]);

  const skipOpacity = useTransform(cardX, [-95, -20], [1, 0]);
  const skipScale = useTransform(cardX, [-140, -85, -20], [1, 1.06, 0.75]);
  const skipTint = useTransform(cardX, [-130, -6], [0.34, 0]);

  // Behind-card smooth rise & scale linked to top card drag
  const baseScale = Math.max(0.92, 1 - stackIndex * 0.042);
  const targetScale = Math.max(0.94, 1 - Math.max(0, stackIndex - 1) * 0.042);
  const baseY = stackIndex * 10;
  const targetY = Math.max(0, stackIndex - 1) * 10;
  const baseOpacity = Math.max(0.6, 1 - stackIndex * 0.18);
  const targetOpacity = Math.max(0.82, 1 - Math.max(0, stackIndex - 1) * 0.18);

  const behindScale = useTransform(deckProgress, [-160, 0, 160], [targetScale, baseScale, targetScale]);
  const behindY = useTransform(deckProgress, [-160, 0, 160], [targetY, baseY, targetY]);
  const behindOpacity = useTransform(
    deckProgress,
    [-160, 0, 160],
    [targetOpacity, baseOpacity, targetOpacity]
  );

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (committedRef.current) return;
    if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > SWIPE_VELOCITY) {
      flyOutAndCommit("right");
    } else if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -SWIPE_VELOCITY) {
      flyOutAndCommit("left");
    } else {
      animate(cardX, 0, { type: "spring", stiffness: 480, damping: 32 });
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
      style={
        isTop
          ? { x: cardX, rotate, zIndex: 30, touchAction: "none" }
          : { scale: behindScale, y: behindY, opacity: behindOpacity, zIndex: 30 - stackIndex }
      }
      initial={false}
      drag={isTop ? "x" : false}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={1}
      dragMomentum={false}
      onDragEnd={isTop ? handleDragEnd : undefined}
      className={cn(
        "glass-deck-card absolute inset-0 flex select-none flex-col overflow-hidden rounded-[28px] will-change-transform sm:rounded-[32px]",
        isTop ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
      )}
    >
      {/* Dynamic directional tint overlays (GPU opacity only) */}
      {isTop && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ opacity: likeTint }}
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-br from-accent/45 via-petal/30 to-transparent"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: skipTint }}
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-bl from-brand/35 via-pass/20 to-transparent"
          />

          {/* Elastic LIKE Stamp */}
          <motion.div
            style={{ opacity: likeOpacity, scale: likeScale }}
            className="pointer-events-none absolute left-4 top-16 z-20 inline-flex -rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-accent bg-white px-3.5 py-1 text-base font-extrabold tracking-wide text-accent shadow-lg sm:left-5 sm:top-20 sm:text-lg"
          >
            <Heart className="h-4.5 w-4.5 fill-accent sm:h-5 sm:w-5" />
            <span>{t("deck.likeStamp")}</span>
          </motion.div>

          {/* Elastic SKIP Stamp */}
          <motion.div
            style={{ opacity: skipOpacity, scale: skipScale }}
            className="pointer-events-none absolute right-4 top-16 z-20 inline-flex rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-pass bg-white px-3.5 py-1 text-base font-extrabold tracking-wide text-pass shadow-lg sm:right-5 sm:top-20 sm:text-lg"
          >
            <X className="h-4.5 w-4.5 stroke-[3] sm:h-5 sm:w-5" />
            <span>{t("deck.passStamp")}</span>
          </motion.div>
        </>
      )}

      {/* Compact Mobile-Friendly Hero Header (#FCB7C7 / #9ED3DC / #F7FFE0) */}
      <div
        className={cn(
          "relative flex h-36 shrink-0 flex-col items-center justify-center overflow-hidden px-4 sm:h-44",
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
          <div
            className={cn(
              "relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-2xl font-extrabold tracking-tight text-white shadow-lg sm:h-24 sm:w-24 sm:text-3xl",
              isBride ? "bg-gradient-to-br from-berry to-accent" : "bg-brand"
            )}
          >
            {initials}
          </div>
        )}

        {/* Top Bar Overlay */}
        <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-sm sm:px-3 sm:text-xs",
              scoreTone
            )}
          >
            <Sparkles className="h-3 w-3 text-accent sm:h-3.5 sm:w-3.5" />
            {t("deck.matchPercent", { score: compatibility.score })}
          </span>

          <div className="flex items-center gap-1.5">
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
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleShortlist(candidate.id);
                }}
                aria-label={t("deck.shortlist")}
                className={cn(
                  "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border-soft bg-white shadow-sm transition-transform active:scale-90 sm:h-9 sm:w-9",
                  isShortlisted ? "bg-cream text-accent" : "text-ink-muted hover:text-accent"
                )}
              >
                <Star className={cn("h-4 w-4", isShortlisted && "fill-accent text-accent")} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Crisp Non-Scrolling Card Body (zero drag vs scroll fighting on mobile) */}
      <div className="relative z-10 flex flex-1 flex-col gap-2.5 overflow-hidden px-4 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="line-clamp-1 text-xl font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[22px]">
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
              <p className="truncate text-xs font-medium capitalize text-ink-muted">
                {candidate.nameEn}
              </p>
            )}
        </div>

        {/* Key Numeric Facts */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums text-ink sm:text-xs">
          {candidate.birthYear !== null && (
            <span className="rounded-lg bg-surface-muted px-2 py-1">
              {candidate.birthYear}
              {age !== null ? ` · ${age} ${t("common.years")}` : ""}
            </span>
          )}
          {candidate.heightRaw && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-aqua/45 px-2 py-1">
              <Ruler className="h-3 w-3 text-ink" />
              {candidate.heightRaw}
            </span>
          )}
          {candidate.subCaste && (
            <span className="rounded-lg border border-ink/10 bg-cream px-2 py-1 text-ink">
              {candidate.subCaste}
            </span>
          )}
        </div>

        {/* Matched Criteria Pills (capped cleanly so card never clips on small phones) */}
        {compatibility.matchedCriteria.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {compatibility.matchedCriteria.slice(0, 4).map((key) => (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full bg-leaf-soft px-2 py-0.5 text-[10px] font-bold text-leaf sm:text-[11px]"
              >
                <CheckCircle2 className="h-3 w-3" />
                {t(`deck.criteria.${key}`)}
              </span>
            ))}
          </div>
        )}

        {/* Education / Occupation / City / Income */}
        <div className="space-y-1 text-xs text-ink sm:space-y-1.5 sm:text-sm">
          {candidate.educationRaw && (
            <div className="flex items-start gap-2">
              <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent sm:h-4 sm:w-4" />
              <span className="line-clamp-1 font-medium">{candidate.educationRaw}</span>
            </div>
          )}
          {candidate.occupationRaw && (
            <div className="flex items-start gap-2">
              <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted sm:h-4 sm:w-4" />
              <span className="line-clamp-1">{candidate.occupationRaw}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5">
            {candidate.workCity && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {candidate.workCity}
              </span>
            )}
            {candidate.incomeRaw && (
              <span className="text-xs font-extrabold text-berry sm:text-sm">
                {candidate.incomeRaw}
              </span>
            )}
          </div>
        </div>

        {/* Footer row */}
        <div className="mt-auto flex items-center justify-between border-t border-border-soft pt-2.5">
          {candidate.primaryPhone ? (
            <a
              href={`tel:${candidate.primaryPhone}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-leaf hover:underline"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{candidate.primaryPhone}</span>
            </a>
          ) : candidate.contactHidden ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-ink">
              <Lock className="h-3 w-3 text-berry" />
              {t("profile.contactHidden")}
            </span>
          ) : (
            <span />
          )}

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(candidate.id);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-accent active:scale-95"
          >
            <Info className="h-3.5 w-3.5" />
            <span>{t("card.viewDetails")}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
