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
import { CandidatePhoto } from "@/components/CandidatePhoto";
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
  const age = getAge(candidate.birthYear);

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
  const rotate = useTransform(cardX, [-260, 0, 260], [-13, 0, 13]);
  const likeOpacity = useTransform(cardX, [20, 95], [0, 1]);
  const likeScale = useTransform(cardX, [20, 85, 140], [0.75, 1.06, 1]);
  const likeTint = useTransform(cardX, [6, 130], [0, 0.36]);

  const skipOpacity = useTransform(cardX, [-95, -20], [1, 0]);
  const skipScale = useTransform(cardX, [-140, -85, -20], [1, 1.06, 0.75]);
  const skipTint = useTransform(cardX, [-130, -6], [0.34, 0]);

  // Behind-card smooth rise & scale linked to top card drag
  const baseScale = Math.max(0.92, 1 - stackIndex * 0.04);
  const targetScale = Math.max(0.94, 1 - Math.max(0, stackIndex - 1) * 0.04);
  const baseY = stackIndex * 10;
  const targetY = Math.max(0, stackIndex - 1) * 10;
  const baseOpacity = Math.max(0.62, 1 - stackIndex * 0.17);
  const targetOpacity = Math.max(0.84, 1 - Math.max(0, stackIndex - 1) * 0.17);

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
      ? "bg-brand/92 text-cream border-white/15"
      : compatibility.score >= 60
        ? "bg-cream/95 text-ink border-ink/10"
        : "bg-white/92 text-ink border-ink/10";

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
        "glass-deck-card absolute inset-0 flex select-none flex-col overflow-hidden rounded-[28px] bg-white will-change-transform sm:rounded-[32px]",
        isTop ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
      )}
    >
      {/* Dynamic directional tint overlays (GPU opacity only) */}
      {isTop && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ opacity: likeTint }}
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-br from-accent/45 via-petal/25 to-transparent"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: skipTint }}
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-bl from-teal/40 via-aqua/30 to-transparent"
          />

          {/* Elastic LIKE Stamp */}
          <motion.div
            style={{ opacity: likeOpacity, scale: likeScale }}
            className="pointer-events-none absolute left-4 top-16 z-30 inline-flex -rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-accent bg-white px-3.5 py-1 text-base font-extrabold tracking-wide text-accent shadow-lg sm:left-5 sm:top-20 sm:text-lg"
          >
            <Heart className="h-4.5 w-4.5 fill-accent sm:h-5 sm:w-5" />
            <span>{t("deck.likeStamp")}</span>
          </motion.div>

          {/* Elastic SKIP Stamp */}
          <motion.div
            style={{ opacity: skipOpacity, scale: skipScale }}
            className="pointer-events-none absolute right-4 top-16 z-30 inline-flex rotate-12 items-center gap-1.5 rounded-2xl border-[3px] border-teal bg-white px-3.5 py-1 text-base font-extrabold tracking-wide text-teal shadow-lg sm:right-5 sm:top-20 sm:text-lg"
          >
            <X className="h-4.5 w-4.5 stroke-[3] sm:h-5 sm:w-5" />
            <span>{t("deck.passStamp")}</span>
          </motion.div>
        </>
      )}

      {/* Bumble-Style Full-Bleed Portrait Hero (~70% of card height, face always preserved) */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <CandidatePhoto
          src={candidate.primaryPhotoUrl}
          alt={candidate.nameMr}
          nameEn={candidate.nameEn}
          category={candidate.category}
          priority={isTop}
          className="h-full w-full"
          initialsClassName="h-24 w-24 text-3xl sm:h-28 sm:w-28 sm:text-4xl"
        />

        {/* Top Minimal Pill Bar */}
        <div className="absolute inset-x-3.5 top-3.5 z-10 flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-md sm:px-3 sm:text-xs",
              scoreTone
            )}
          >
            <Sparkles className="h-3 w-3 text-accent sm:h-3.5 sm:w-3.5" />
            {t("deck.matchPercent", { score: compatibility.score })}
          </span>

          <div className="flex items-center gap-1.5">
            {candidate.maritalStatus === "remarriage" && (
              <span className="rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-extrabold text-coral shadow-md">
                {t("card.remarriage")}
              </span>
            )}
            {candidate.catalogs.slice(0, 1).map((cat) => (
              <span
                key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
                className="inline-flex items-center gap-1 rounded-full bg-berry/95 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shadow-md"
              >
                {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}
                {cat.srNo !== null ? ` #${cat.srNo}` : ""}
              </span>
            ))}
          </div>
        </div>

        {/* Rich Bottom Dark Scrim for High-Contrast Overlaid Name & Quick Facts */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-ink/92 via-ink/50 to-transparent"
        />

        {/* Bumble-Style Overlaid Name, Age, Subtitle & Floating Shortlist Star */}
        <div className="absolute inset-x-4 bottom-3.5 z-10 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1 text-white">
            <h3 className="line-clamp-1 text-[23px] font-extrabold leading-tight tracking-[-0.03em] drop-shadow-sm sm:text-[26px]">
              {candidate.nameMr}
              {age !== null ? (
                <span className="font-semibold text-white/90">, {age}</span>
              ) : null}
            </h3>

            {candidate.nameEn &&
              candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() && (
                <p className="mt-0.5 truncate text-xs font-medium capitalize text-white/80">
                  {candidate.nameEn}
                </p>
              )}

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
              {candidate.workCity && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-white backdrop-blur-xs">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {candidate.workCity}
                </span>
              )}
              {candidate.heightRaw && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-white backdrop-blur-xs">
                  <Ruler className="h-3 w-3 shrink-0" />
                  {candidate.heightRaw}
                </span>
              )}
              {candidate.subCaste && (
                <span className="rounded-full bg-cream/95 px-2.5 py-0.5 text-ink">
                  {candidate.subCaste}
                </span>
              )}
            </div>
          </div>

          {isTop && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleShortlist(candidate.id);
              }}
              aria-label={t("deck.shortlist")}
              title={t("deck.shortlist")}
              className={cn(
                "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-lg transition-transform active:scale-90",
                isShortlisted
                  ? "bg-cream text-accent ring-2 ring-accent/40"
                  : "bg-white text-ink hover:bg-cream hover:text-accent"
              )}
            >
              <Star className={cn("h-5 w-5", isShortlisted && "fill-accent text-accent")} />
            </button>
          )}
        </div>
      </div>

      {/* Compact Crisp White Details Tray Below Photo */}
      <div className="relative z-10 flex shrink-0 flex-col gap-2 bg-white px-4 py-3 sm:px-5 sm:py-3.5">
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

        <div className="space-y-1 text-xs text-ink sm:text-[13px]">
          {candidate.educationRaw && (
            <div className="flex items-center gap-2">
              <GraduationCap className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="line-clamp-1 font-semibold">{candidate.educationRaw}</span>
            </div>
          )}
          {(candidate.occupationRaw || candidate.incomeRaw) && (
            <div className="flex items-center justify-between gap-2">
              {candidate.occupationRaw ? (
                <div className="flex min-w-0 items-center gap-2">
                  <Briefcase className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  <span className="line-clamp-1 text-ink-muted">{candidate.occupationRaw}</span>
                </div>
              ) : (
                <span />
              )}
              {candidate.incomeRaw && (
                <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-extrabold text-berry">
                  {candidate.incomeRaw}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-soft pt-2.5">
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-accent active:scale-95"
          >
            <Info className="h-3.5 w-3.5" />
            <span>{t("card.viewDetails")}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
