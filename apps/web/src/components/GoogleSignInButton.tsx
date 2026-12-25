import { useEffect, useRef, useState } from "react";
import { useSignIn } from "@clerk/react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg
      className={cn("h-4 w-4 shrink-0", className)}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

const REDIRECT_TIMEOUT_MS = 10_000;

export function GoogleSignInButton({
  label,
  size = "md",
  className,
}: GoogleSignInButtonProps) {
  const { t } = useTranslation();
  const { signIn } = useSignIn();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const text = label ?? (size === "sm" ? t("auth.signIn") : t("auth.signInGoogle"));

  const clearTimer = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  // Reset spinner if user returns via browser Back/Forward cache (bfcache)
  useEffect(() => {
    const onPageShow = () => {
      clearTimer();
      setIsRedirecting(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      clearTimer();
    };
  }, []);

  async function handleGoogleLogin() {
    if (!signIn || isRedirecting) return;
    setErrorMsg(null);
    setIsRedirecting(true);

    // Safety fallback: never leave the button spinning forever if navigation is blocked/stalled
    clearTimer();
    timeoutRef.current = window.setTimeout(() => {
      setIsRedirecting(false);
      setErrorMsg("Sign-in took too long. Please try again.");
    }, REDIRECT_TIMEOUT_MS);

    try {
      // Clear any stale/partial local sign-in state left from an earlier failed redirect
      await signIn.reset().catch(() => {});

      const { error } = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: "/",
        redirectCallbackUrl: "/sso-callback",
      });
      if (error) {
        clearTimer();
        console.error("Google sign-in failed:", error);
        setErrorMsg(error.message || "Google sign-in failed. Please try again.");
        setIsRedirecting(false);
        return;
      }

      // If signIn.sso() returned without redirecting (edge case), log status for debugging
      if (signIn.status === "complete") {
        clearTimer();
        await signIn.finalize({
          navigate: ({ decorateUrl }) => {
            window.location.replace(decorateUrl("/"));
          },
        });
      }
    } catch (err) {
      clearTimer();
      console.error("Google sign-in error:", err);
      setErrorMsg(err instanceof Error ? err.message : "Google sign-in failed. Please try again.");
      setIsRedirecting(false);
    }
  }

  return (
    <div className={cn("inline-flex flex-col items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={() => void handleGoogleLogin()}
        disabled={!signIn || isRedirecting}
        className={cn(
          "inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#dadce0] bg-white font-semibold text-[#1f1f1f] shadow-[0_1px_2px_rgba(60,64,67,0.12),0_1px_3px_1px_rgba(60,64,67,0.06)] transition-all hover:border-[#c6c9ce] hover:bg-[#f8f9fa] hover:shadow-[0_2px_6px_rgba(60,64,67,0.16)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/40 disabled:cursor-wait disabled:opacity-70",
          size === "sm"
            ? "h-9 px-3.5 text-[13px] leading-none"
            : "h-11 px-5 text-sm leading-none"
        )}
      >
        {isRedirecting ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#4285F4]" />
        ) : (
          <GoogleLogo className={size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]"} />
        )}
        <span>{text}</span>
      </button>

      {errorMsg && (
        <p className="max-w-xs text-center text-[11px] font-medium text-pass">{errorMsg}</p>
      )}
    </div>
  );
}
