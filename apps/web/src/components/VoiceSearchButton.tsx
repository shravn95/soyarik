import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Mic, MicOff, Square, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  getSpeechProvider,
  mapAppLangToSpeechLocale,
  SPEECH_LOCALES,
  type SpeechErrorCode,
  type SpeechLocale,
  type SpeechSession,
} from "@/lib/speech";
import { cn } from "@/lib/utils";

export interface VoiceSearchState {
  isSupported: boolean;
  isListening: boolean;
  locale: SpeechLocale;
  interimTranscript: string;
  lastTranscript: string;
  errorCode: SpeechErrorCode | null;
  start: (overrideLocale?: SpeechLocale) => void;
  stop: () => void;
  toggle: () => void;
  selectLocale: (next: SpeechLocale) => void;
  clearFeedback: () => void;
}

export function useVoiceSearch(onTranscript: (transcript: string) => void): VoiceSearchState {
  const { i18n } = useTranslation();
  const provider = getSpeechProvider();
  const isSupported = provider.isSupported();

  const [isListening, setIsListening] = useState(false);
  const [hasManualLocale, setHasManualLocale] = useState(false);
  const [manualLocale, setManualLocale] = useState<SpeechLocale>(() =>
    mapAppLangToSpeechLocale(i18n.language)
  );
  const [interimTranscript, setInterimTranscript] = useState("");
  const [lastTranscript, setLastTranscript] = useState("");
  const [errorCode, setErrorCode] = useState<SpeechErrorCode | null>(null);

  const sessionRef = useRef<SpeechSession | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const locale = hasManualLocale
    ? manualLocale
    : mapAppLangToSpeechLocale(i18n.language);

  useEffect(() => {
    return () => {
      sessionRef.current?.abort();
      sessionRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    setIsListening(false);
  }, []);

  const start = useCallback(
    (overrideLocale?: SpeechLocale) => {
      const targetLocale = overrideLocale ?? locale;

      if (!provider.isSupported()) {
        setErrorCode("unsupported");
        setIsListening(false);
        return;
      }

      // Abort any existing session cleanly before starting a new one.
      sessionRef.current?.abort();
      sessionRef.current = null;

      setErrorCode(null);
      setInterimTranscript("");
      setIsListening(true);

      sessionRef.current = provider.start(targetLocale, {
        onStart: () => {
          setIsListening(true);
        },
        onInterim: (text) => {
          setInterimTranscript(text);
        },
        onFinal: (text) => {
          setInterimTranscript("");
          setLastTranscript(text);
          if (text) {
            onTranscriptRef.current(text);
          }
        },
        onError: (code) => {
          setErrorCode(code);
          setInterimTranscript("");
          setIsListening(false);
        },
        onEnd: () => {
          sessionRef.current = null;
          setIsListening(false);
          setInterimTranscript("");
        },
      });
    },
    [locale, provider]
  );

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  const selectLocale = useCallback(
    (next: SpeechLocale) => {
      setHasManualLocale(true);
      setManualLocale(next);
      if (isListening) {
        start(next);
      }
    },
    [isListening, start]
  );

  const clearFeedback = useCallback(() => {
    setErrorCode(null);
    setLastTranscript("");
    setInterimTranscript("");
  }, []);

  return {
    isSupported,
    isListening,
    locale,
    interimTranscript,
    lastTranscript,
    errorCode,
    start,
    stop,
    toggle,
    selectLocale,
    clearFeedback,
  };
}

interface VoiceSearchButtonProps {
  voice: VoiceSearchState;
  className?: string;
}

export function VoiceSearchButton({ voice, className }: VoiceSearchButtonProps) {
  const { t } = useTranslation();

  const label = voice.isListening ? t("voice.stop") : t("voice.start");

  return (
    <button
      type="button"
      onClick={voice.toggle}
      aria-label={label}
      aria-pressed={voice.isListening}
      title={voice.isSupported ? label : t("voice.unsupported")}
      className={cn(
        "relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        voice.isListening
          ? "bg-accent text-white shadow-md shadow-accent/30 hover:bg-accent-hover"
          : voice.isSupported
            ? "border border-brand/20 bg-surface/90 text-brand shadow-xs hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
            : "border border-border-soft bg-surface-muted/80 text-ink-muted hover:bg-surface-muted",
        className
      )}
    >
      {voice.isListening && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-accent/45"
        />
      )}
      {voice.isListening ? (
        <Square className="relative h-3.5 w-3.5 fill-current" />
      ) : voice.isSupported ? (
        <Mic className="relative h-4 w-4" />
      ) : (
        <MicOff className="relative h-4 w-4" />
      )}
    </button>
  );
}

interface VoiceSearchStatusBarProps {
  voice: VoiceSearchState;
  activeQuery: string;
}

function getErrorTranslationKey(code: SpeechErrorCode): string {
  switch (code) {
    case "unsupported":
      return "voice.unsupported";
    case "not-allowed":
      return "voice.permissionDenied";
    case "no-speech":
      return "voice.noSpeech";
    case "audio-capture":
      return "voice.audioCapture";
    case "network":
      return "voice.networkError";
    default:
      return "voice.genericError";
  }
}

export function VoiceSearchStatusBar({ voice, activeQuery }: VoiceSearchStatusBarProps) {
  const { t } = useTranslation();

  const showHeard =
    !voice.isListening &&
    !voice.errorCode &&
    voice.lastTranscript &&
    voice.lastTranscript === activeQuery.trim();

  const visible = voice.isListening || voice.errorCode !== null || showHeard;

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key={voice.isListening ? "listening" : voice.errorCode ? "error" : "heard"}
          initial={{ opacity: 0, y: -6, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.985 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
          className={cn(
            "flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs sm:text-sm",
            voice.isListening && "border-accent/35 bg-accent-soft/85 text-brand",
            voice.errorCode &&
              (voice.errorCode === "unsupported"
                ? "border-coral/35 bg-coral-soft/90 text-coral"
                : "border-pass/30 bg-pass-soft/90 text-pass"),
            showHeard && "border-leaf/30 bg-leaf-soft/85 text-leaf"
          )}
        >
          {/* Left status message */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {voice.isListening && (
              <>
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-brand">
                    {voice.interimTranscript || t("voice.listening")}
                  </p>
                  {!voice.interimTranscript && (
                    <p className="truncate text-[11px] text-ink-muted">{t("voice.hint")}</p>
                  )}
                </div>
              </>
            )}

            {voice.errorCode && (
              <>
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="font-medium">{t(getErrorTranslationKey(voice.errorCode))}</span>
              </>
            )}

            {showHeard && (
              <>
                <Mic className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-semibold">
                  {t("voice.heard", { text: voice.lastTranscript })}
                </span>
              </>
            )}
          </div>

          {/* Right actions */}
          <div className="flex shrink-0 items-center gap-2">
            {voice.isListening && (
              <>
                <div
                  role="group"
                  aria-label={t("voice.langLabel")}
                  className="glass-inset inline-flex items-center rounded-full p-0.5"
                >
                  {SPEECH_LOCALES.map((item) => {
                    const isActive = voice.locale === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => voice.selectLocale(item.code)}
                        className={cn(
                          "cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-semibold transition-all",
                          isActive
                            ? "glass-chip-active text-brand"
                            : "text-ink-muted hover:text-brand"
                        )}
                      >
                        {item.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={voice.stop}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-hover"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  <span>{t("voice.stop")}</span>
                </button>
              </>
            )}

            {voice.errorCode && voice.errorCode !== "unsupported" && (
              <button
                type="button"
                onClick={() => voice.start()}
                className="cursor-pointer rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-xs hover:bg-surface"
              >
                {t("voice.tryAgain")}
              </button>
            )}

            {showHeard && (
              <button
                type="button"
                onClick={() => voice.start()}
                className="cursor-pointer rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-semibold text-leaf shadow-xs hover:bg-surface"
              >
                {t("voice.tryAgain")}
              </button>
            )}

            {!voice.isListening && (
              <button
                type="button"
                onClick={voice.clearFeedback}
                aria-label={t("common.close")}
                className="cursor-pointer rounded-full p-1 opacity-75 hover:bg-surface/60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
