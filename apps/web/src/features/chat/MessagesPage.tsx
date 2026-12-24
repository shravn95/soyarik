import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { AlertCircle, ArrowLeft, Loader2, MessageCircle, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ChatMessage } from "@soyarik/contracts";
import {
  fetchConversations,
  fetchMessages,
  markConversationRead,
  sendMessage,
} from "@/lib/api";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { cn } from "@/lib/utils";

interface MessagesPageProps {
  initialConversationId: string | null;
  onSelectCandidate: (candidateId: string) => void;
}

type WsStatus = "connecting" | "live" | "offline";

function getPeerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || "S";
}

export function MessagesPage({
  initialConversationId,
  onSelectCandidate,
}: MessagesPageProps) {
  const { t } = useTranslation();
  const { isSignedIn, user, getToken } = useCurrentUser();
  const queryClient = useQueryClient();

  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConversationId);
  const [draft, setDraft] = useState("");
  const [wsStatus, setWsStatus] = useState<WsStatus>("connecting");
  const [sendError, setSendError] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const selectedConvIdRef = useRef(selectedConvId);
  selectedConvIdRef.current = selectedConvId;

  useEffect(() => {
    if (initialConversationId) {
      setSelectedConvId(initialConversationId);
    }
  }, [initialConversationId]);

  useEffect(() => {
    setSendError(null);
  }, [selectedConvId]);

  const conversationsQuery = useQuery({
    queryKey: ["chat", "conversations"],
    queryFn: async () => {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Missing Clerk token");
      return fetchConversations(token);
    },
    enabled: isSignedIn,
    refetchInterval: wsStatus === "live" ? 60_000 : 15_000,
  });

  const messagesQuery = useQuery({
    queryKey: ["chat", "messages", selectedConvId],
    queryFn: async () => {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Missing Clerk token");
      return fetchMessages(token, selectedConvId!);
    },
    enabled: isSignedIn && Boolean(selectedConvId),
  });

  // Real-time WebSocket with stable lifecycle, graceful close, and exponential backoff reconnect
  useEffect(() => {
    if (!isSignedIn) {
      setWsStatus("offline");
      return;
    }

    let cancelled = false;
    let activeSocket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const closeSocketGracefully = (socket: WebSocket | null) => {
      if (!socket) return;
      if (socket.readyState === WebSocket.CONNECTING) {
        // Avoid Chrome's "closed before connection is established" warning & Vite ECONNRESET noise
        socket.onopen = () => socket.close(1000, "Component unmounted");
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, "Component unmounted");
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer !== null) return;
      const delay = Math.min(15_000, 1_000 * 2 ** Math.min(attempt, 4));
      attempt += 1;
      setWsStatus("offline");
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay);
    };

    const connect = async () => {
      if (cancelled) return;
      setWsStatus("connecting");

      let token: string | null = null;
      try {
        token = await getTokenRef.current();
      } catch {
        scheduleReconnect();
        return;
      }

      if (!token || cancelled) {
        if (!cancelled) scheduleReconnect();
        return;
      }

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${proto}//${window.location.host}/api/ws/chat?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      activeSocket = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close(1000, "Cancelled");
          return;
        }
        attempt = 0;
        setWsStatus("live");
      };

      ws.onerror = () => {
        // Browser always follows onerror with onclose; let onclose handle reconnect cleanly.
      };

      ws.onclose = () => {
        if (activeSocket === ws) activeSocket = null;
        if (!cancelled) scheduleReconnect();
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as {
            type?: string;
            message?: ChatMessage;
          };
          if (data.type === "chat.message" && data.message) {
            const incoming = data.message;
            queryClient.setQueryData<ChatMessage[]>(
              ["chat", "messages", incoming.conversationId],
              (prev) => {
                if (!prev) return [incoming];
                if (prev.some((m) => m.id === incoming.id)) return prev;
                return [...prev, incoming];
              }
            );

            // If this incoming message is for the thread currently open, mark it read immediately
            if (
              incoming.conversationId === selectedConvIdRef.current &&
              incoming.senderId !== user?.id
            ) {
              void getTokenRef.current().then((freshToken) => {
                if (freshToken) {
                  return markConversationRead(freshToken, incoming.conversationId);
                }
                return undefined;
              });
            }

            void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
          }
        } catch {
          // ignore malformed frames
        }
      };
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      closeSocketGracefully(activeSocket);
      activeSocket = null;
    };
  }, [isSignedIn, user?.id, queryClient]);

  const sendMutation = useMutation({
    mutationFn: async (body: string) => {
      const token = await getTokenRef.current();
      if (!token || !selectedConvId) throw new Error("Not ready");
      return sendMessage(token, selectedConvId, body);
    },
    onMutate: () => {
      setSendError(null);
    },
    onSuccess: (created) => {
      setDraft("");
      queryClient.setQueryData<ChatMessage[]>(
        ["chat", "messages", created.conversationId],
        (prev) => {
          if (!prev) return [created];
          if (prev.some((m) => m.id === created.id)) return prev;
          return [...prev, created];
        }
      );
      void queryClient.invalidateQueries({ queryKey: ["chat", "conversations"] });
    },
    onError: () => {
      setSendError(t("chat.sendError"));
    },
  });

  const messages = messagesQuery.data ?? [];
  const conversations = conversationsQuery.data ?? [];
  const activeConversation = conversations.find((c) => c.id === selectedConvId) ?? null;

  // Scroll only the message thread container (never scroll the whole page/navbar)
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: messages.length <= 1 ? "auto" : "smooth",
    });
  }, [messages.length, selectedConvId]);

  if (!isSignedIn) {
    return (
      <div className="glass-card mx-auto max-w-lg rounded-[2rem] p-8 text-center sm:p-10">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-accent-soft shadow-md">
          <MessageCircle className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-bold text-ink">{t("chat.signInTitle")}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t("chat.signInSubtitle")}</p>
        <div className="mt-6 flex justify-center">
          <GoogleSignInButton />
        </div>
      </div>
    );
  }

  const activePeerLabel =
    activeConversation?.peerCandidateNameMr ?? activeConversation?.peerName ?? "Chat";

  return (
    <div className="glass-card overflow-hidden rounded-[26px]">
      <div className="grid h-[min(640px,calc(100dvh-200px))] min-h-[440px] grid-cols-1 md:grid-cols-[310px_1fr]">
        {/* Conversation List */}
        <aside
          className={cn(
            "flex min-h-0 flex-col border-b border-border-soft/70 md:border-b-0 md:border-r",
            selectedConvId ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-soft/60 px-4 py-3.5">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink">{t("chat.title")}</h2>
              <p className="truncate text-[11px] text-ink-muted">{t("chat.subtitle")}</p>
            </div>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                wsStatus === "live"
                  ? "bg-leaf-soft text-leaf"
                  : wsStatus === "connecting"
                    ? "bg-gold-soft text-gold"
                    : "bg-surface-muted text-ink-muted"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  wsStatus === "live"
                    ? "bg-leaf"
                    : wsStatus === "connecting"
                      ? "animate-pulse bg-gold"
                      : "bg-ink-muted/60"
                )}
              />
              {wsStatus === "live" ? t("chat.live") : t("chat.connecting")}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {conversationsQuery.isPending && (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                <span>{t("common.loading")}</span>
              </div>
            )}

            {conversationsQuery.isError && (
              <div className="m-2 rounded-2xl border border-pass/25 bg-pass-soft px-3 py-2.5 text-xs font-medium text-pass">
                {t("common.error")}
              </div>
            )}

            {!conversationsQuery.isPending &&
              !conversationsQuery.isError &&
              conversations.length === 0 && (
                <div className="px-3 py-12 text-center">
                  <MessageCircle className="mx-auto mb-2 h-8 w-8 text-ink-muted/50" />
                  <p className="text-sm font-semibold text-ink">{t("chat.emptyTitle")}</p>
                  <p className="mt-1 text-xs text-ink-muted">{t("chat.emptySubtitle")}</p>
                </div>
              )}

            {conversations.map((conv) => {
              const isActive = conv.id === selectedConvId;
              const label = conv.peerCandidateNameMr ?? conv.peerName;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={cn(
                    "mb-1 flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition-all",
                    isActive
                      ? "glass-nav-pill text-brand"
                      : "text-ink hover:bg-surface-muted/75"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      isActive
                        ? "bg-brand-soft text-brand"
                        : "bg-accent-soft/80 text-accent"
                    )}
                  >
                    {getPeerInitials(label)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{label}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {conv.lastMessageBody ?? t("chat.typePlaceholder")}
                    </p>
                  </div>

                  {conv.unreadCount > 0 && !isActive && (
                    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold tabular-nums text-white">
                      {conv.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Thread View */}
        <section
          className={cn(
            "flex min-h-0 flex-col",
            !selectedConvId ? "hidden md:flex" : "flex"
          )}
        >
          {!selectedConvId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-ink-muted">
              <MessageCircle className="h-10 w-10 text-ink-muted/40" />
              <p className="text-sm font-medium">{t("chat.selectConversation")}</p>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-soft/60 bg-surface/55 px-4 py-3 backdrop-blur-md">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedConvId(null)}
                    aria-label={t("chat.back")}
                    className="cursor-pointer rounded-full p-1.5 text-ink-muted hover:bg-surface-muted md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                    {getPeerInitials(activePeerLabel)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-ink">{activePeerLabel}</h3>
                    {activeConversation?.peerCandidateId && (
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(activeConversation.peerCandidateId!)}
                        className="cursor-pointer text-[11px] font-semibold text-brand hover:underline"
                      >
                        {t("card.viewDetails")}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div
                ref={messagesContainerRef}
                className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4"
              >
                {messagesQuery.isPending && (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-brand" />
                  </div>
                )}

                {messagesQuery.isError && (
                  <div className="rounded-2xl border border-pass/25 bg-pass-soft px-3.5 py-2.5 text-xs font-medium text-pass">
                    {t("common.error")}
                  </div>
                )}

                {!messagesQuery.isPending &&
                  !messagesQuery.isError &&
                  messages.length === 0 && (
                    <div className="flex h-full flex-col items-center justify-center gap-2 py-8 text-center text-ink-muted">
                      <MessageCircle className="h-8 w-8 text-accent/45" />
                      <p className="text-xs font-medium">{t("chat.emptyThread")}</p>
                    </div>
                  )}

                {messages.map((msg) => {
                  const mine = msg.senderId === user?.id;
                  return (
                    <div
                      key={msg.id}
                      className={cn("flex", mine ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs",
                          mine
                            ? "rounded-br-md bg-brand text-white"
                            : "rounded-bl-md border border-border-soft bg-surface text-ink"
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {msg.body}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 text-[10px] tabular-nums",
                            mine ? "text-right text-white/75" : "text-ink-muted"
                          )}
                        >
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {sendError && (
                <div className="mx-3 mb-2 flex items-center gap-1.5 rounded-xl bg-pass-soft px-3 py-1.5 text-xs font-medium text-pass">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{sendError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = draft.trim();
                  if (!text || sendMutation.isPending) return;
                  sendMutation.mutate(text);
                }}
                className="flex shrink-0 items-center gap-2 border-t border-border-soft/60 bg-surface/55 px-3 py-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (sendError) setSendError(null);
                  }}
                  placeholder={t("chat.typePlaceholder")}
                  className="glass-inset flex-1 rounded-full px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink-muted/75 focus:border-brand focus:bg-surface/90"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sendMutation.isPending}
                  aria-label={t("chat.send")}
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-brand text-white shadow-sm transition-transform hover:scale-105 hover:bg-brand-hover disabled:opacity-40"
                >
                  {sendMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
