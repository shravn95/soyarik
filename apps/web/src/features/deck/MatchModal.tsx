import { AnimatePresence, motion } from "framer-motion";
import { Heart, MessageCircle, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MatchEvent } from "@soyarik/contracts";

interface MatchModalProps {
  match: MatchEvent | null;
  onClose: () => void;
  onStartChat: (conversationId: string) => void;
}

export function MatchModal({ match, onClose, onStartChat }: MatchModalProps) {
  const { t } = useTranslation();

  return (
    <AnimatePresence>
      {match && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="glass-deck-card relative z-10 w-full max-w-sm rounded-[2rem] p-7 text-center"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="absolute right-4 top-4 cursor-pointer rounded-full p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand via-accent to-coral text-white shadow-[0_12px_28px_-6px_oklch(0.535_0.215_4/0.55)]">
              <Heart className="h-8 w-8 fill-white" />
            </div>

            <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-brand">
              {t("chat.matchTitle")}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              {t("chat.matchSubtitle", { name: match.candidateNameMr })}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onStartChat(match.conversationId)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-md transition-transform hover:scale-[1.02] hover:bg-brand-hover active:scale-[0.98]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{t("chat.startChat")}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-full px-5 py-2.5 text-xs font-semibold text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                {t("chat.keepSwiping")}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
