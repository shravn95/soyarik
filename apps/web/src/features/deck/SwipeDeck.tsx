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
  const swipedIds = new Set(swipes.map((s) => s.candidateId));

  // Shared drag MotionValue: drives top card rotation, stamps, behind-card lift, AND dock button pulse at 60fps
  const dragX = useMotionValue(0);
  const skipBtnScale = useTransform(dragX, [-140, -10, 0], [1.18, 1.03, 1]);
  const likeBtnScale = useTransform(dragX, [0, 10, 140], [1, 1.03, 1.18]);
  const skipRingOpacity = useTransform(dragX, [-130, -18, 0], [1, 0.25, 0]);
  const likeRingOpacity = useTransform(dragX, [0, 18, 130], [0, 0.25, 1]);

  // Holds the intended fly-off direction for AnimatePresence exit
  const [exitDirection, setExitDirection] = useState<"left" | "right" | null>(null);
  const [burst, setBurst] = useState<ActionBurst | null>(null);
  const burstSeqRef = useRef(0);

  const deckQuery = useQuery({
    queryKey: ["candidates", "deck", preferences],
    queryFn: () =>
      fetchCandidateDeck({
        preferences: preferences!,
        excludeIds: [],
        limit: 100,
      }),
    enabled: Boolean(preferences),
    staleTime: 60_000,
  });

  const remainingItems = (deckQuery.data?.items ?? []).filter(
    (item) => !swipedIds.has(item.candidate.id)
  );
  const visibleStack = remainingItems.slice(0, 3);
  const topItem = visibleStack[0];

  // Reset shared dragX whenever a new candidate takes the top slot
  useEffect(() => {
    dragX.set(0);
  }, [topItem?.candidate.id, dragX]);

  const triggerBurst = useCallback((kind: ActionBurst["kind"]) => {
    burstSeqRef.current += 1;
    const id = burstSeqRef.current;
    setBurst({ id, kind });
    window.setTimeout(() => {
      setBurst((curr) => (curr?.id === id ? null : curr));
    }, 520);
  }, []);

  const handleAction = useCallback(
    (action: SwipeAction) => {
      if (!topItem) return;
      const dir: "left" | "right" = action === "like" ? "right" : "left";
      setExitDirection(dir);
      triggerBurst(action === "like" ? "like" : "skip");
      onSwipe(topItem.candidate.id, action);
    },
    [topItem, onSwipe, triggerBurst]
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
        handleAction("pass");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleAction("like");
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
  }, [handleAction, onUndo, handleToggleShortlist, onOpenDetails, topItem]);

  if (!preferences) {
    return (
      <div className="glass-card mx-auto max-w-lg rounded-[2rem] p-8 text-center sm:p-10">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-accent-soft shadow-[0_10px_24px_-8px_oklch(0.39_0.165_6/0.5)]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-bold text-ink">{t("deck.setupTitle")}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t("deck.setupSubtitle")}</p>
        <button
          type="button"
          onClick={onEditPreferences}
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:scale-[1.02] hover:bg-brand-hover active:scale-[0.98]"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>{t("deck.setupCta")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5">
      {/* Top Status Strip */}
      <div className="flex w-full items-center justify-between gap-2 px-1">
        <span className="text-xs font-semibold text-ink-muted">
          {deckQuery.data
            ? t("deck.remaining", { count: remainingItems.length })
            : t("common.loading")}
        </span>

        <button
          type="button"
          onClick={onEditPreferences}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-4 py-1.5 text-xs font-bold text-ink shadow-xs transition-all hover:border-ink hover:bg-petal/40 active:scale-95"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{t("deck.editPrefs")}</span>
        </button>
      </div>

      {/* Card Stack Container */}
      <div className="relative h-[500px] w-full sm:h-[520px]">
        {/* Subtle floating feedback burst on Like / Skip / Star */}
        <AnimatePresence>
          {burst && (
            <motion.div
              key={burst.id}
              initial={{ opacity: 0, scale: 0.55, y: 12 }}
              animate={{ opacity: 1, scale: 1.15, y: -18 }}
              exit={{ opacity: 0, scale: 1.35, y: -48 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-none absolute left-1/2 top-1/2 z-40 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-xl backdrop-blur-md",
                burst.kind === "like" && "bg-accent text-white",
                burst.kind === "skip" && "bg-brand text-white",
                burst.kind === "star" && "bg-cream text-ink ring-2 ring-ink/15"
              )}
            >
              {burst.kind === "like" && <Heart className="h-8 w-8 fill-white" />}
              {burst.kind === "skip" && <X className="h-8 w-8 stroke-[3]" />}
              {burst.kind === "star" && <Star className="h-8 w-8 fill-accent text-accent" />}
            </motion.div>
          )}
        </AnimatePresence>

        {deckQuery.isPending && (
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-2 rounded-[2rem] text-sm text-ink-muted">
            <Loader2 className="h-6 w-6 animate-spin text-accent" />
            <span>{t("common.loading")}</span>
          </div>
        )}

        {deckQuery.isError && (
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-3 rounded-[2rem] p-6 text-center">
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
          <div className="glass-deck-card flex h-full flex-col items-center justify-center gap-4 rounded-[2rem] p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <Heart className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-ink">{t("deck.emptyTitle")}</h3>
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
          <AnimatePresence custom={exitDirection}>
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
                  dragX={dragX}
                  exitDirection={exitDirection}
                  onSwipe={(dir) => handleAction(dir === "right" ? "like" : "pass")}
                  onOpenDetails={onOpenDetails}
                  onToggleShortlist={handleToggleShortlist}
                />
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* Floating iOS Frosted Glass Action Dock (reactive to card drag) */}
      <div className="glass-bar flex items-center justify-center gap-3 rounded-full px-4 py-2.5">
        <motion.button
          type="button"
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={onUndo}
          disabled={swipes.length === 0}
          aria-label={t("deck.undo")}
          title={t("deck.undo")}
          className="glass-control flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Undo2 className="h-5 w-5" />
        </motion.button>

        {/* Skip button with reactive glow */}
        <motion.button
          type="button"
          style={{ scale: skipBtnScale }}
          whileTap={{ scale: 0.88 }}
          onClick={() => handleAction("pass")}
          disabled={!topItem}
          aria-label={t("deck.pass")}
          title={t("deck.pass")}
          className="glass-control relative flex h-14 w-14 cursor-pointer items-center justify-center rounded-full text-pass transition-colors hover:bg-pass hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          <motion.span
            aria-hidden="true"
            style={{ opacity: skipRingOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full bg-pass/25 ring-2 ring-pass/55"
          />
          <X className="relative h-7 w-7 stroke-[2.6]" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.88 }}
          onClick={() => topItem && handleToggleShortlist(topItem.candidate.id)}
          disabled={!topItem}
          aria-label={t("deck.shortlist")}
          title={t("deck.shortlist")}
          className={cn(
            "flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-35",
            topItem && shortlists[topItem.candidate.id]
              ? "border-ink/15 bg-cream text-accent shadow-sm"
              : "glass-control border-border-soft text-ink hover:bg-cream"
          )}
        >
          <Star
            className={cn(
              "h-5 w-5",
              topItem && shortlists[topItem.candidate.id] && "fill-accent text-accent"
            )}
          />
        </motion.button>

        {/* Like button with Dribbble Pink accent & reactive glow */}
        <motion.button
          type="button"
          style={{ scale: likeBtnScale }}
          whileTap={{ scale: 0.88 }}
          onClick={() => handleAction("like")}
          disabled={!topItem}
          aria-label={t("deck.like")}
          title={t("deck.like")}
          className="group relative flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-brand text-white shadow-md transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-35"
        >
          <motion.span
            aria-hidden="true"
            style={{ opacity: likeRingOpacity }}
            className="pointer-events-none absolute -inset-1 rounded-full bg-petal/60 ring-2 ring-accent"
          />
          <Heart className="relative h-7 w-7 fill-accent text-accent stroke-[2] transition-colors group-hover:fill-white group-hover:text-white" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => topItem && onOpenDetails(topItem.candidate.id)}
          disabled={!topItem}
          aria-label={t("deck.details")}
          title={t("deck.details")}
          className="glass-control flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-info transition-colors hover:bg-info-soft disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Info className="h-5 w-5" />
        </motion.button>
      </div>

      {/* Clear Action Legend + Keyboard Hint */}
      <div className="flex flex-col items-center gap-1 text-center">
        <div className="flex items-center gap-4 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-pass">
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
        <p className="hidden text-[11px] font-medium text-ink-muted sm:block">
          {t("deck.keyboardHint")}
        </p>
      </div>
    </div>
  );
}
