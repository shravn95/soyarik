import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Eye, Loader2, Phone, Shield, UserPlus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ApprovalStatus, ClaimStatus } from "@soyarik/contracts";
import {
  fetchAdminClaims,
  fetchAdminProfiles,
  reviewAdminClaim,
  reviewAdminProfile,
} from "@/lib/api";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { cn } from "@/lib/utils";

interface AdminQueuePageProps {
  onSelectCandidate: (candidateId: string) => void;
}

export function AdminQueuePage({ onSelectCandidate }: AdminQueuePageProps) {
  const { t } = useTranslation();
  const { getToken } = useCurrentUser();
  const queryClient = useQueryClient();

  const [section, setSection] = useState<"claims" | "profiles">("claims");
  const [statusFilter, setStatusFilter] = useState<ClaimStatus | "">("pending");
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const claimsQuery = useQuery({
    queryKey: ["admin", "claims", statusFilter],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return fetchAdminClaims(token, statusFilter || undefined);
    },
    enabled: section === "claims",
  });

  const profilesQuery = useQuery({
    queryKey: ["admin", "profiles", statusFilter],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return fetchAdminProfiles(token, (statusFilter as ApprovalStatus) || undefined);
    },
    enabled: section === "profiles",
  });

  const reviewClaimMutation = useMutation({
    mutationFn: async ({
      claimId,
      decision,
    }: {
      claimId: string;
      decision: "approved" | "rejected";
    }) => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return reviewAdminClaim(token, claimId, {
        decision,
        adminNote: adminNotes[claimId]?.trim() || undefined,
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "claims"] });
      void queryClient.invalidateQueries({ queryKey: ["claims", "mine"] });
      void queryClient.invalidateQueries({ queryKey: ["candidate"] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const reviewProfileMutation = useMutation({
    mutationFn: async ({
      profileId,
      decision,
    }: {
      profileId: string;
      decision: "approved" | "rejected";
    }) => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return reviewAdminProfile(token, profileId, {
        decision,
        reason: adminNotes[profileId]?.trim() || undefined,
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["profiles", "mine"] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const claims = claimsQuery.data ?? [];
  const profiles = profilesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="glass-card flex flex-col gap-4 rounded-[26px] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gold-soft text-gold">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink">
                {t("admin.title")}
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">{t("admin.subtitle")}</p>
            </div>
          </div>

          <div className="glass-inset inline-flex shrink-0 items-center self-start rounded-full p-1 sm:self-center">
            <button
              type="button"
              onClick={() => setSection("claims")}
              className={cn(
                "cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-all",
                section === "claims" ? "glass-chip-active text-brand" : "text-ink-muted"
              )}
            >
              {t("profile.tabClaims")}
            </button>
            <button
              type="button"
              onClick={() => setSection("profiles")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold transition-all",
                section === "profiles" ? "glass-chip-active text-brand" : "text-ink-muted"
              )}
            >
              <UserPlus className="h-3.5 w-3.5" />
              {t("profile.tabProfiles")}
            </button>
          </div>
        </div>

        <div className="glass-inset inline-flex shrink-0 flex-wrap items-center gap-0.5 self-start rounded-full p-1">
          {(
            [
              { value: "pending", label: t("admin.filterPending") },
              { value: "approved", label: t("admin.filterApproved") },
              { value: "rejected", label: t("admin.filterRejected") },
              { value: "", label: t("admin.filterAll") },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value || "all"}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={cn(
                  "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                  active ? "glass-chip-active text-brand" : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-pass/30 bg-pass-soft px-4 py-3 text-sm font-medium text-pass">
          {errorMsg}
        </div>
      )}

      {section === "claims" && (
        <>
          {claimsQuery.isPending && (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
              <span>{t("common.loading")}</span>
            </div>
          )}

          {!claimsQuery.isPending && claims.length === 0 && (
            <div className="glass-card rounded-[26px] border-dashed px-6 py-16 text-center">
              <Clock className="mx-auto mb-3 h-10 w-10 text-ink-muted/60" />
              <p className="text-base font-bold text-ink">{t("admin.emptyTitle")}</p>
              <p className="mt-1 text-sm text-ink-muted">{t("admin.emptySubtitle")}</p>
            </div>
          )}

          <div className="space-y-4">
            {claims.map((claim) => {
              const isPending = claim.status === "pending";
              const isBusy =
                reviewClaimMutation.isPending && reviewClaimMutation.variables?.claimId === claim.id;

              return (
                <article key={claim.id} className="glass-card rounded-[22px] p-5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
                          claim.status === "pending"
                            ? "bg-gold-soft text-gold"
                            : claim.status === "approved"
                              ? "bg-leaf-soft text-leaf"
                              : "bg-pass-soft text-pass"
                        )}
                      >
                        {claim.status}
                      </span>
                      <span className="text-xs tabular-nums text-ink-muted">
                        {new Date(claim.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="pt-1 text-sm text-ink">
                      <span className="font-semibold text-ink-muted">{t("admin.requester")}: </span>
                      <span className="font-bold">{claim.requesterName ?? "Member"}</span>
                      {claim.requesterPhone && !claim.requesterPhone.startsWith("clerk_") && (
                        <a
                          href={`tel:${claim.requesterPhone}`}
                          className="ml-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-leaf hover:underline"
                        >
                          <Phone className="h-3 w-3" />
                          {claim.requesterPhone}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
                      <span className="font-semibold text-ink-muted">
                        {t("admin.targetProfile")}:{" "}
                      </span>
                      <span className="font-bold text-brand">
                        {claim.candidateNameMr ?? claim.candidateId}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(claim.candidateId)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand"
                      >
                        <Eye className="h-3 w-3" />
                        {t("card.viewDetails")}
                      </button>
                    </div>
                  </div>

                  {claim.claimNote && (
                    <div className="mt-3 rounded-xl bg-surface-muted/70 px-3 py-2 text-xs text-ink">
                      <span className="font-semibold text-ink-muted">{t("admin.noteLabel")}: </span>
                      {claim.claimNote}
                    </div>
                  )}

                  {isPending && (
                    <div className="mt-4 flex flex-col gap-3 border-t border-border-soft/70 pt-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={adminNotes[claim.id] ?? ""}
                        onChange={(e) =>
                          setAdminNotes((prev) => ({ ...prev, [claim.id]: e.target.value }))
                        }
                        placeholder={t("admin.adminNotePlaceholder")}
                        className="glass-inset flex-1 rounded-xl px-3 py-2 text-xs text-ink outline-none placeholder:text-ink-muted/75 focus:border-brand focus:bg-surface/90"
                      />
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            reviewClaimMutation.mutate({ claimId: claim.id, decision: "rejected" })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-pass/30 bg-pass-soft px-4 py-2 text-xs font-bold text-pass hover:bg-pass hover:text-white disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{t("admin.reject")}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            reviewClaimMutation.mutate({ claimId: claim.id, decision: "approved" })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-95 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{t("admin.approve")}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {section === "profiles" && (
        <>
          {profilesQuery.isPending && (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
              <span>{t("common.loading")}</span>
            </div>
          )}

          {!profilesQuery.isPending && profiles.length === 0 && (
            <div className="glass-card rounded-[26px] border-dashed px-6 py-16 text-center">
              <UserPlus className="mx-auto mb-3 h-10 w-10 text-ink-muted/60" />
              <p className="text-base font-bold text-ink">{t("profile.noProfilesTitle")}</p>
            </div>
          )}

          <div className="space-y-4">
            {profiles.map((p) => {
              const isPending = p.approvalStatus === "pending";
              const isBusy =
                reviewProfileMutation.isPending &&
                reviewProfileMutation.variables?.profileId === p.id;

              return (
                <article key={p.id} className="glass-card rounded-[22px] p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase",
                        p.approvalStatus === "pending"
                          ? "bg-gold-soft text-gold"
                          : p.approvalStatus === "approved"
                            ? "bg-leaf-soft text-leaf"
                            : "bg-pass-soft text-pass"
                      )}
                    >
                      {p.approvalStatus}
                    </span>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink">
                      {p.category === "bride" ? t("common.bride") : t("common.groom")}
                    </span>
                    <span className="text-xs tabular-nums text-ink-muted">
                      {new Date(p.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <h3 className="mt-2 text-lg font-bold text-ink">{p.nameMr}</h3>
                  <p className="text-xs text-ink-muted">
                    {[p.birthYear, p.workCity, p.educationRaw].filter(Boolean).join(" · ")}
                  </p>
                  {p.ownerName && (
                    <p className="mt-1 text-xs text-ink">
                      <span className="font-semibold text-ink-muted">{t("admin.requester")}: </span>
                      {p.ownerName}
                      {p.ownerPhone ? ` (${p.ownerPhone})` : ""}
                    </p>
                  )}

                  {isPending && (
                    <div className="mt-4 flex flex-col gap-3 border-t border-border-soft/70 pt-3 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={adminNotes[p.id] ?? ""}
                        onChange={(e) =>
                          setAdminNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder={t("admin.adminNotePlaceholder")}
                        className="glass-inset flex-1 rounded-xl px-3 py-2 text-xs text-ink outline-none placeholder:text-ink-muted/75 focus:border-brand focus:bg-surface/90"
                      />
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            reviewProfileMutation.mutate({ profileId: p.id, decision: "rejected" })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-pass/30 bg-pass-soft px-4 py-2 text-xs font-bold text-pass hover:bg-pass hover:text-white disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{t("admin.reject")}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            reviewProfileMutation.mutate({ profileId: p.id, decision: "approved" })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-95 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{t("admin.approve")}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
