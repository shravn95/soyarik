import "./lib/i18n";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider, HandleSSOCallback } from "@clerk/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { App } from "./App";

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

if (!publishableKey) {
  throw new Error(
    "Missing VITE_CLERK_PUBLISHABLE_KEY in root .env. Add it from Clerk Dashboard -> API Keys."
  );
}

const isSsoCallback = window.location.pathname.replace(/\/+$/, "") === "/sso-callback";

function SsoCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="glass-card flex flex-col items-center gap-3 rounded-[24px] px-8 py-7 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-accent" />
        <p className="text-sm font-bold text-ink">Signing you in with Google...</p>
      </div>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          window.location.replace(decorateUrl("/"));
        }}
        navigateToSignIn={() => {
          window.location.replace("/");
        }}
        navigateToSignUp={() => {
          window.location.replace("/");
        }}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ClerkProvider
      publishableKey={publishableKey}
      appearance={{
        variables: {
          colorPrimary: "#0d0c22",
          colorPrimaryForeground: "#ffffff",
          colorForeground: "#0d0c22",
          colorMutedForeground: "#6e6d7a",
          colorBackground: "#ffffff",
          borderRadius: "1rem",
        },
        elements: {
          card: "shadow-2xl border border-[#e7e7e9]",
          formButtonPrimary: "bg-[#0d0c22] hover:bg-[#29283e] text-white font-bold",
          footerActionLink: "text-[#ea4c89] hover:text-[#d43874] font-semibold",
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        {isSsoCallback ? <SsoCallbackPage /> : <App />}
      </QueryClientProvider>
    </ClerkProvider>
  </StrictMode>
);
