import { useState } from "react";
import { LayoutGroup, motion } from "framer-motion";
import {
  CheckCircle2,
  Compass,
  HeartHandshake,
  MessageCircle,
  Search,
  Shield,
  SlidersHorizontal,
  Star,
  UserCircle2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MatchEvent } from "@soyarik/contracts";
import { AuthControl } from "@/components/AuthControl";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { AdminQueuePage } from "@/features/admin/AdminQueuePage";
import { MessagesPage } from "@/features/chat/MessagesPage";
import { MatchModal } from "@/features/deck/MatchModal";
import { SwipeDeck } from "@/features/deck/SwipeDeck";
import { PreferencesWizard } from "@/features/preferences/PreferencesWizard";
import { MyProfilePage } from "@/features/profile/MyProfilePage";
import { CandidateDetailDrawer } from "@/features/search/CandidateDetailDrawer";
import { SearchPage } from "@/features/search/SearchPage";
import { ShortlistPage } from "@/features/shortlist/ShortlistPage";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useMatchState } from "@/lib/useMatchState";
import { cn } from "@/lib/utils";

type AppTab =
  | "discover"
  | "directory"
  | "shortlist"
  | "messages"
  | "preferences"
  | "profile"
  | "admin";

export function App() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AppTab>("discover");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [matchEvent, setMatchEvent] = useState<MatchEvent | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const matchState = useMatchState((match) => setMatchEvent(match));
  const { user } = useCurrentUser();

  const savedCount = Object.keys(matchState.shortlists).length;

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: "discover", label: t("nav.discover"), icon: <Compass className="h-[18px] w-[18px]" /> },
    { id: "directory", label: t("nav.directory"), icon: <Search className="h-[18px] w-[18px]" /> },
    {
      id: "shortlist",
      label: t("nav.shortlist"),
      icon: <Star className="h-[18px] w-[18px]" />,
      badge: savedCount > 0 ? savedCount : undefined,
    },
    {
      id: "messages",
      label: t("chat.nav"),
      icon: <MessageCircle className="h-[18px] w-[18px]" />,
    },
    {
      id: "preferences",
      label: t("nav.preferences"),
      icon: <SlidersHorizontal className="h-[18px] w-[18px]" />,
    },
    {
      id: "profile",
      label: t("profile.nav"),
      icon: <UserCircle2 className="h-[18px] w-[18px]" />,
    },
    ...(user?.role === "admin"
      ? [
          {
            id: "admin" as const,
            label: t("admin.nav"),
            icon: <Shield className="h-[18px] w-[18px]" />,
          },
        ]
      : []),
  ];

  function handleSavePreferences(prefs: Parameters<typeof matchState.savePreferences>[0]) {
    matchState.savePreferences(prefs);
    setActiveTab("discover");
    setToast(t("prefs.savedToast"));
    window.setTimeout(() => setToast(null), 2600);
  }

  return (
    <div className="min-h-screen text-ink">
      {/* Floating iOS Frosted Glass Top Bar */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5 sm:pt-4">
        <div className="glass-bar mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-[26px] px-3.5 py-2 sm:px-4">
          <button
            type="button"
            onClick={() => setActiveTab("discover")}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-brand text-accent shadow-[0_8px_20px_-8px_rgba(13,12,34,0.55)]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="whitespace-nowrap text-[19px] font-extrabold leading-tight tracking-[-0.035em] text-ink">
                {t("app.name")}
              </h1>
              <p className="hidden truncate text-[11px] font-medium text-ink-muted xl:block">
                {t("app.tagline")}
              </p>
            </div>
          </button>

          {/* Desktop Liquid Frosted Glass Segmented Navigation */}
          <LayoutGroup id="desktop-nav">
            <nav
              aria-label="Primary"
              className="glass-nav-track hidden shrink-0 items-center gap-0.5 rounded-full p-1 lg:flex"
            >
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-200",
                      isActive ? "text-brand" : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktopNavGlassPill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="glass-nav-pill pointer-events-none absolute inset-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold tabular-nums text-white shadow-xs">
                          {item.badge}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <AuthControl />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:pb-14">
        {activeTab === "discover" && (
          <SwipeDeck
            preferences={matchState.preferences}
            swipes={matchState.swipes}
            shortlists={matchState.shortlists}
            onSwipe={matchState.recordSwipe}
            onUndo={matchState.undoLastSwipe}
            onResetSwipes={matchState.clearSwipes}
            onToggleShortlist={matchState.toggleShortlist}
            onOpenDetails={setSelectedCandidateId}
            onEditPreferences={() => setActiveTab("preferences")}
          />
        )}

        {activeTab === "directory" && (
          <SearchPage
            shortlists={matchState.shortlists}
            onToggleShortlist={matchState.toggleShortlist}
            onSelectCandidate={setSelectedCandidateId}
          />
        )}

        {activeTab === "shortlist" && (
          <ShortlistPage
            shortlists={matchState.shortlists}
            swipes={matchState.swipes}
            onToggleShortlist={matchState.toggleShortlist}
            onUpdateNote={matchState.updateShortlistNote}
            onSelectCandidate={setSelectedCandidateId}
            onGoToDiscover={() => setActiveTab("discover")}
            onGoToDirectory={() => setActiveTab("directory")}
          />
        )}

        {activeTab === "messages" && (
          <MessagesPage
            initialConversationId={activeConversationId}
            onSelectCandidate={setSelectedCandidateId}
          />
        )}

        {activeTab === "preferences" && (
          <PreferencesWizard
            initialPreferences={matchState.preferences}
            onSave={handleSavePreferences}
          />
        )}

        {activeTab === "profile" && <MyProfilePage />}

        {activeTab === "admin" && user?.role === "admin" && (
          <AdminQueuePage onSelectCandidate={setSelectedCandidateId} />
        )}
      </main>

      {/* Floating Detached iOS Liquid Glass Tab Bar (Mobile / Tablet) */}
      <LayoutGroup id="mobile-nav">
        <nav
          aria-label="Mobile"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 lg:hidden"
        >
          <div className="glass-nav-track mx-auto flex max-w-md items-center gap-1 overflow-x-auto rounded-[28px] p-1.5 shadow-[0_14px_34px_-12px_oklch(0.28_0.04_12/0.24)]">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-[48px] min-w-[64px] flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[22px] px-2 py-1.5 text-[10px] font-semibold transition-colors duration-200",
                    isActive ? "text-brand" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobileNavGlassPill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="glass-nav-pill pointer-events-none absolute inset-0 rounded-[22px]"
                    />
                  )}
                  <span className="relative z-10 flex flex-col items-center gap-0.5">
                    <div className="relative">
                      {item.icon}
                      {item.badge !== undefined && (
                        <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[9px] font-bold tabular-nums text-white">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <span className="truncate">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>

      {/* Frosted Toast Pill */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 md:bottom-7">
          <div className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-xs font-bold text-white shadow-xl">
            <CheckCircle2 className="h-4 w-4 text-cream" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Match Celebration Modal */}
      <MatchModal
        match={matchEvent}
        onClose={() => setMatchEvent(null)}
        onStartChat={(conversationId) => {
          setMatchEvent(null);
          setActiveConversationId(conversationId);
          setActiveTab("messages");
        }}
      />

      {/* Shared Candidate Details Modal */}
      <CandidateDetailDrawer
        candidateId={selectedCandidateId}
        onClose={() => setSelectedCandidateId(null)}
        onOpenChat={(conversationId) => {
          setActiveConversationId(conversationId);
          setActiveTab("messages");
        }}
      />
    </div>
  );
}
