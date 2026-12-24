/**
 * Pluggable Speech-to-Text (STT) adapter for Soyarik voice search.
 *
 * Defaults to the browser-native Web Speech API (zero cost, mr-IN / hi-IN / en-IN).
 * Can be swapped cleanly with Whisper, Sarvam, Bhashini, or a React Native STT
 * adapter via `setSpeechProvider()`.
 */

export type SpeechLocale = "mr-IN" | "hi-IN" | "en-IN";

export const SPEECH_LOCALES: ReadonlyArray<{
  code: SpeechLocale;
  shortLabel: string;
  label: string;
}> = [
  { code: "mr-IN", shortLabel: "मराठी", label: "मराठी (mr-IN)" },
  { code: "hi-IN", shortLabel: "हिन्दी", label: "हिन्दी (hi-IN)" },
  { code: "en-IN", shortLabel: "EN", label: "English (en-IN)" },
];

export type SpeechErrorCode =
  | "unsupported"
  | "not-allowed"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "aborted"
  | "unknown";

export interface SpeechRecognitionCallbacks {
  onStart?: () => void;
  onInterim?: (transcript: string) => void;
  onFinal?: (transcript: string) => void;
  onError?: (code: SpeechErrorCode, rawMessage?: string) => void;
  onEnd?: () => void;
}

export interface SpeechSession {
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionProvider {
  readonly id: string;
  isSupported: () => boolean;
  start: (locale: SpeechLocale, callbacks: SpeechRecognitionCallbacks) => SpeechSession;
}

export function mapAppLangToSpeechLocale(lang: string | undefined): SpeechLocale {
  if (lang?.startsWith("hi")) return "hi-IN";
  if (lang?.startsWith("en")) return "en-IN";
  return "mr-IN";
}

// Minimal strict typings for the browser Web Speech API (absent from lib.dom.d.ts).
interface BrowserSpeechAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface BrowserSpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: BrowserSpeechAlternative | undefined;
}

interface BrowserSpeechResultList {
  readonly length: number;
  readonly [index: number]: BrowserSpeechResult | undefined;
}

interface BrowserSpeechResultEvent {
  readonly resultIndex: number;
  readonly results: BrowserSpeechResultList;
}

interface BrowserSpeechErrorEvent {
  readonly error: string;
  readonly message?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechResultEvent) => void) | null;
  onerror: ((event: BrowserSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface SpeechWindow extends Window {
  SpeechRecognition?: BrowserSpeechRecognitionCtor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
}

function getBrowserSpeechCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as SpeechWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapBrowserError(error: string): SpeechErrorCode {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "not-allowed";
    case "no-speech":
      return "no-speech";
    case "audio-capture":
      return "audio-capture";
    case "network":
      return "network";
    case "aborted":
      return "aborted";
    default:
      return "unknown";
  }
}

export function createWebSpeechProvider(): SpeechRecognitionProvider {
  return {
    id: "web-speech-api",
    isSupported: () => getBrowserSpeechCtor() !== null,
    start(locale, callbacks) {
      const Ctor = getBrowserSpeechCtor();
      if (!Ctor) {
        callbacks.onError?.("unsupported");
        callbacks.onEnd?.();
        return { stop: () => undefined, abort: () => undefined };
      }

      const recognition = new Ctor();
      recognition.lang = locale;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      let emittedFinal = false;
      let latestInterim = "";

      recognition.onstart = () => {
        callbacks.onStart?.();
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalText = "";

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result || result.length === 0) continue;

          // Pick highest-confidence alternative if provided.
          let best = result[0];
          for (let j = 1; j < result.length; j += 1) {
            const alt = result[j];
            if (alt && best && alt.confidence > best.confidence) {
              best = alt;
            }
          }
          const text = best?.transcript ?? "";
          if (!text) continue;

          if (result.isFinal) {
            finalText += ` ${text}`;
          } else {
            interim += ` ${text}`;
          }
        }

        const cleanedInterim = interim.replace(/\s+/g, " ").trim();
        const cleanedFinal = finalText.replace(/\s+/g, " ").trim();

        if (cleanedInterim) {
          latestInterim = cleanedInterim;
          callbacks.onInterim?.(cleanedInterim);
        }

        if (cleanedFinal) {
          emittedFinal = true;
          callbacks.onFinal?.(cleanSpokenSearchTranscript(cleanedFinal));
        }
      };

      recognition.onerror = (event) => {
        const code = mapBrowserError(event.error);
        // "aborted" fires naturally when the user cancels; let onEnd handle cleanup cleanly.
        if (code !== "aborted") {
          callbacks.onError?.(code, event.message);
        }
      };

      recognition.onend = () => {
        // Some mobile browsers finish without marking the last interim result as final.
        if (!emittedFinal && latestInterim) {
          callbacks.onFinal?.(cleanSpokenSearchTranscript(latestInterim));
        }
        callbacks.onEnd?.();
      };

      try {
        recognition.start();
      } catch (err) {
        const msg = err instanceof Error ? err.message : undefined;
        callbacks.onError?.("unknown", msg);
        callbacks.onEnd?.();
      }

      return {
        stop: () => {
          try {
            recognition.stop();
          } catch {
            // already stopped
          }
        },
        abort: () => {
          try {
            recognition.abort();
          } catch {
            // already stopped
          }
        },
      };
    },
  };
}

let activeProvider: SpeechRecognitionProvider = createWebSpeechProvider();

export function getSpeechProvider(): SpeechRecognitionProvider {
  return activeProvider;
}

export function setSpeechProvider(provider: SpeechRecognitionProvider): void {
  activeProvider = provider;
}

const DEVANAGARI_DIGITS_MAP: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

function toAsciiDigits(input: string): string {
  return input.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS_MAP[ch] ?? ch);
}

const SERIAL_PREFIX_RE =
  /^(?:serial\s*(?:number|no\.?)|sr\.?\s*(?:no\.?)?|number|no\.?|अ\.?\s*क्र\.?|अनु\s*क्रमांक|क्रमांक|क्र\.?|नंबर|संख्या)\s*#?\s*([0-9०-९\s]+)$/i;

const LEADING_FILLER_RE =
  /^(?:search\s+for|search|find|show\s+me|show|look\s+for|lookup)\s+/i;

const TRAILING_FILLER_RE =
  /\s+(?:दाखवा|शोधा|शोधायचे|पाहिजे|दिखाओ|दिखाएं|खोजें|ढूंढो)$/i;

/**
 * Normalizes a raw speech transcript into a clean query string suitable for
 * Soyarik's search bar and `pg_trgm` / serial-number backend endpoint.
 */
export function cleanSpokenSearchTranscript(raw: string): string {
  let text = raw
    .replace(/\s+/g, " ")
    // Strip leading/trailing speech punctuation including Devanagari danda (।, ॥)
    .replace(/^[\s.,?!।॥;:'"()[\]-]+|[\s.,?!।॥;:'"()[\]-]+$/g, "")
    .trim();

  if (!text) return "";

  // Strip polite search filler phrases only if meaningful text remains.
  const withoutLeading = text.replace(LEADING_FILLER_RE, "").trim();
  if (withoutLeading) text = withoutLeading;

  const withoutTrailing = text.replace(TRAILING_FILLER_RE, "").trim();
  if (withoutTrailing) text = withoutTrailing;

  // Handle spoken serial numbers (e.g., "अ.क्र. १०१", "serial number 101", "नंबर 1 0 1").
  const serialMatch = text.match(SERIAL_PREFIX_RE);
  if (serialMatch?.[1]) {
    const digits = toAsciiDigits(serialMatch[1]).replace(/\s+/g, "");
    if (digits) return digits;
  }

  // Pure spoken digits (sometimes space-separated: "1 0 1" -> "101").
  if (/^[0-9०-९\s]+$/.test(text)) {
    const digits = toAsciiDigits(text).replace(/\s+/g, "");
    if (digits) return digits;
  }

  return text;
}
