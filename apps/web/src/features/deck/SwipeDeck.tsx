import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import {
  Heart,
  Info,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Undo2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PartnerPreferences, SwipeAction } from "@soyarik/contracts";
import { fetchCandidateDeck } from "@/lib/api";
import type { LocalShortlistRecord, LocalSwipeRecord } from "@/lib/localStore";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { cn } from "@/lib/utils";
import { SwipeCard } from "./SwipeCard";

interface SwipeDeckProps {
  preferences: PartnerPreferences | null;
  swipes: LocalSwipeRecord[];
  shortlists: Record<string, LocalShortlistRecord>;
  onSwipe: (candidateId: string, action: SwipeAction) => void;
  onUndo: () => void;
  onResetSwipes: () => void;
  onToggleShortlist: (candidateId: string) => void;
  onOpenDetails: (candidateId: string) => void;
  onEditPreferences: () => void;
}

interface ActionBurst {
  id: number;
  kind: "like" | "skip" | "star";
}

export function SwipeDeck({
  preferences,
  swipes,
  shortlists,
  onSwipe,
  onUndo,
  onResetSwipes,
  onToggleShortlist,
  onOpenDetails,
  onEditPreferences,
}: SwipeDeckProps) {
  const { t } = useTranslation();
  const { isSignedIn, getToken } = useCurrentUser();
  const swipedIds = new Set(swipes.map((s) => s.candidateId));

  // Shared drag progress drives behind-card rise & dock button glow without interfering with card exit.
  const deckProgress = useMotionValue(0);
  const skipBtnScale = useTransform(deckProgress, [-140, -10, 0], [1.16, 1.03, 1]);
  const likeBtnScale = useTransform(deckProgress, [0, 10, 140], [1, 1.03, 1.16]);
  const skipRingOpacity = useTransform(deckProgress, [-130, -18, 0], [1, 0.25, 0]);
  const likeRingOpacity = useTransform(deckProgress, [0, 18, 130], [0, 0.25, 1]);
  const leftEdgeGlow = useTransform(deckProgress, [-160, -12, 0], [1, 0.12, 0]);
  const rightEdgeGlow = useTransform(deckProgress, [0, 12, 160], [0, 0.12, 1]);

  const [exitCommand, setExitCommand] = useState<{ id: string; dir: "left" | "right" } | null>(null);
  const [burst, setBurst] = useState<ActionBurst | null>(null);
  const burstSeqRef = useRef(0);

  const deckQuery = useQuery({
    queryKey: ["candidates", "deck", preferences, isSignedIn],
    queryFn: async () => {
      const token = isSignedIn ? await getToken() : null;
      return fetchCandidateDeck(
        {
          preferences: preferences!,
          excludeIds: [],
          limit: 100,
        },
        token
      );
    },
    enabled: Boolean(preferences),
    staleTime: 60_000,
  });

  const remainingItems = (deckQuery.data?.items ?? []).filter(
    (item) => !swipedIds.has(item.candidate.id)
  );
  const visibleStack = remainingItems.slice(0, 3);
  const topItem = visibleStack[0];

  const triggerBurst = useCallback((kind: ActionBurst["kind"]) => {
    burstSeqRef.current += 1;
    const id = burstSeqRef.current;
    setBurst({ id, kind });
    window.setTimeout(() => {
      setBurst((curr) => (curr?.id === id ? null : curr));
    }, 440);
  }, []);

  // Called AFTER the card finishes flying off smoothly (or immediately after button animation completes).
  const handleSwipeCommit = useCallback(
    (candidateId: string, dir: "left" | "right") => {
      setExitCommand((curr) => (curr?.id === candidateId ? null : curr));
      onSwipe(candidateId, dir === "right" ? "like" : "pass");
    },
    [onSwipe]
  );

  // Triggered by dock buttons or keyboard arrows: commands the top card to animate out smoothly.
  const triggerButtonSwipe = useCallback(
    (action: SwipeAction) => {
      if (!topItem) return;
      const dir: "left" | "right" = action === "like" ? "right" : "left";
      triggerBurst(action === "like" ? "like" : "skip");
      setExitCommand({ id: topItem.candidate.id, dir });
    },
    [topItem, triggerBurst]
  );

  const handleToggleShortlist = useCallback(
    (candidateId: string) => {
      if (!shortlists[candidateId]) {
        triggerBurst("star");
      }
      onToggleShortlist(candidateId);
    },
    [shortlists, onToggleShortlist, triggerBurst]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        triggerButtonSwipe("pass");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        triggerButtonSwipe("like");
      } else if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        onUndo();
      } else if (e.key.toLowerCase() === "s" && topItem) {
        e.preventDefault();
        handleToggleShortlist(topItem.candidate.id);
      } else if ((e.key === "Enter" || e.key === " ") && topItem) {
        e.preventDefault();
        onOpenDetails(topItem.candidate.id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerButtonSwipe, onUndo, handleToggleShortlist, onOpenDetails, topItem]);

  if (!preferences) {
    return (
      <div className="glass-card mx-auto max-w-lg rounded-[28px] p-7 text-center sm:p-10">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-accent shadow-md">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-extrabold text-ink">{t("deck.setupTitle")}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t("deck.setupSubtitle")}</p>
        <button
          type="button"
          onClick={onEditPreferences}
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:bg-accent active:scale-[0.97]"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>{t("deck.setupCta")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[400px] flex-col items-center gap-3 sm:gap-4">
      {/* Live Viewport Edge Color Gradients: Cool Aqua-Teal (Skip / Left) vs Warm Dribbble Pink (Like / Right) */}
      <motion.div
        aria-hidden="true"
        style={{ opacity: leftEdgeGlow }}
        className="pointer-events-none fixed inset-y-0 left-0 z-0 w-1/2 bg-gradient-to-r from-teal/35 via-aqua/40 to-transparent will-change-[opacity]"
      />
      <motion.div
        aria-hidden="true"
        style={{ opacity: rightEdgeGlow }}
        className="pointer-events-none fixed inset-y-0 right-0 z-0 w-1/2 bg-gradient-to-l from-accent/40 via-petal/40 to-transparent will-change-[opacity]"
      />

      {/* Top Status Strip */}
      <div className="relative z-10 flex w-full items-center justify-between gap-2 px-1">
        <span className="text-xs font-bold text-ink-muted">
          {deckQuery.data
            ? t("deck.remaining", { count: remainingItems.length })
            : t("common.loading")}
        </span>

        <button
          type="button"
          onClick={onEditPreferences}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3.5 py-1.5 text-xs font-bold text-ink shadow-xs transition-all hover:border-ink active:scale-95"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{t("deck.editPrefs")}</span>
        </button>
      </div>

      {/* Bumble-Style Tall Portrait Stack — full face + info tray + dock fit comfortably on screen */}
      <div className="relative z-10 h-[clamp(480px,calc(100dvh-235px),620px)] w-full">
        {/* Subtle floating feedback burst on Like / Skip / Star */}
        <AnimatePresence>
          {burst && (
            <motion.div
              key={burst.id}
              initial={{ opacity: 0, scale: 0.6, y: 8 }}
              animate={{ opacity: 1, scale: 1.12, y: -14 }}
              exit={{ opacity: 0, scale: 1.28, y: -42 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-none absolute left-1/2 top-1/2 z-40 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-xl sm:h-16 sm:w-16",
                burst.kind === "like" && "bg-accent text-white",
                burst.kind === "skip" && "bg-teal text-white",
                burst.kind === "star" && "bg-cream text-ink ring-2 ring-ink/15"
              )}
            >
              {burst.kind === "like" && <Heart className="h-7 w-7 fill-white sm:h-8 sm:w-8" />}
              {burst.kind === "skip" && <X className="h-7 w-7 stroke-[3] sm:h-8 sm:w-8" />}
              {burst.kind === "star" && (
                <Star className="h-7 w-7 fill-accent text-accent sm:h-8 sm:w-8" />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {deckQuery.isPending && (
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-2 rounded-[28px] text-sm text-ink-muted">
            <Loader2 className="h-6 w-6 animate-spin text-accent" />
            <span>{t("common.loading")}</span>
          </div>
        )}

        {deckQuery.isError && (
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-3 rounded-[28px] p-6 text-center">
            <p className="text-sm font-medium text-pass">{t("common.error")}</p>
            <button
              type="button"
              onClick={() => void deckQuery.refetch()}
              className="cursor-pointer rounded-full bg-pass px-4 py-2 text-xs font-semibold text-white"
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {!deckQuery.isPending && !deckQuery.isError && visibleStack.length === 0 && (
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-4 rounded-[28px] p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-petal/60 text-accent">
              <Heart className="h-7 w-7 fill-accent" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-ink">{t("deck.emptyTitle")}</h3>
              <p className="mt-1 text-sm text-ink-muted">{t("deck.emptySubtitle")}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {swipes.length > 0 && (
                <button
                  type="button"
                  onClick={onResetSwipes}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-hover"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t("deck.startOver")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onEditPreferences}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-canvas px-5 py-2.5 text-xs font-bold text-ink hover:bg-surface-muted"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t("deck.editPrefs")}</span>
              </button>
            </div>
          </div>
        )}

        {!deckQuery.isPending && !deckQuery.isError && visibleStack.length > 0 && (
          <>
            {[...visibleStack].reverse().map((item, reverseIdx) => {
              const stackIndex = visibleStack.length - 1 - reverseIdx;
              const isTop = stackIndex === 0;
              return (
                <SwipeCard
                  key={item.candidate.id}
                  item={item}
                  isTop={isTop}
                  stackIndex={stackIndex}
                  isShortlisted={Boolean(shortlists[item.candidate.id])}
                  deckProgress={deckProgress}
                  exitCommand={exitCommand}
                  onSwipeCommit={(dir) => handleSwipeCommit(item.candidate.id, dir)}
                  onOpenDetails={onOpenDetails}
                  onToggleShortlist={handleToggleShortlist}
                />
              );
            })}
          </>
        )}
      </div>

      {/* Floating Action Dock (reactive to live swipe drag) */}
      <div className="glass-bar relative z-10 flex items-center justify-center gap-2.5 rounded-full px-3.5 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          onClick={onUndo}
          disabled={swipes.length === 0}
          aria-label={t("deck.undo")}
          title={t("deck.undo")}
          className="glass-control flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 sm:h-11 sm:w-11"
        >
          <Undo2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
        </motion.button>

        <motion.button
          type="button"
          style={{ scale: skipBtnScale }}
          whileTap={{ scale: 0.86 }}
          onClick={() => triggerButtonSwipe("pass")}
          disabled={!topItem}
          aria-label={t("deck.pass")}
          title={t("deck.pass")}
          className="glass-control relative flex h-13 w-13 cursor-pointer items-center justify-center rounded-full text-teal transition-colors hover:bg-teal hover:text-white disabled:cursor-not-allowed disabled:opacity-35 sm:h-14 sm:w-14"
        >
          <motion.span
            aria-hidden="true"
            style={{ opacity: skipRingOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full bg-aqua/55 ring-2 ring-teal"
          />
          <X className="relative h-6.5 w-6.5 stroke-[2.6] sm:h-7 sm:w-7" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          onClick={() => topItem && handleToggleShortlist(topItem.candidate.id)}
          disabled={!topItem}
          aria-label={t("deck.shortlist")}
          title={t("deck.shortlist")}
          className={cn(
            "flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-35 sm:h-11 sm:w-11",
            topItem && shortlists[topItem.candidate.id]
              ? "border-ink/15 bg-cream text-accent shadow-sm"
              : "glass-control border-border-soft text-ink hover:bg-cream"
          )}
        >
          <Star
            className={cn(
              "h-4.5 w-4.5 sm:h-5 sm:w-5",
              topItem && shortlists[topItem.candidate.id] && "fill-accent text-accent"
            )}
          />
        </motion.button>

        <motion.button
          type="button"
          style={{ scale: likeBtnScale }}
          whileTap={{ scale: 0.86 }}
          onClick={() => triggerButtonSwipe("like")}
          disabled={!topItem}
          aria-label={t("deck.like")}
          title={t("deck.like")}
          className="group relative flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-brand text-white shadow-md transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-35 sm:h-14 sm:w-14"
        >
          <motion.span
            aria-hidden="true"
            style={{ opacity: likeRingOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full bg-petal/60 ring-2 ring-accent"
          />
          <Heart className="relative h-6.5 w-6.5 fill-accent text-accent stroke-[2] transition-colors group-hover:fill-white group-hover:text-white sm:h-7 sm:w-7" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          onClick={() => topItem && onOpenDetails(topItem.candidate.id)}
          disabled={!topItem}
          aria-label={t("deck.details")}
          title={t("deck.details")}
          className="glass-control flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-info transition-colors hover:bg-info-soft disabled:cursor-not-allowed disabled:opacity-35 sm:h-11 sm:w-11"
        >
          <Info className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
        </motion.button>
      </div>

      {/* Action Legend + Keyboard Hint */}
      <div className="hidden flex-col items-center gap-1 text-center sm:flex">
        <div className="flex items-center gap-4 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-teal">
            <X className="h-3 w-3 stroke-[2.5]" />
            {t("deck.pass")}
          </span>
          <span className="text-border-soft">·</span>
          <span className="inline-flex items-center gap-1 text-ink">
            <Star className="h-3 w-3 fill-cream text-ink" />
            {t("deck.shortlist")}
          </span>
          <span className="text-border-soft">·</span>
          <span className="inline-flex items-center gap-1 text-accent">
            <Heart className="h-3 w-3 fill-accent" />
            {t("deck.like")}
          </span>
        </div>
        <p className="text-[11px] font-medium text-ink-muted">{t("deck.keyboardHint")}</p>
      </div>
    </div>
  );
}
