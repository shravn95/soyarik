import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  createClaimRequest,
  fetchCandidateDetail,
  fetchMyClaims,
  startConversation,
} from "@/lib/api";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { cn } from "@/lib/utils";

interface CandidateDetailDrawerProps {
  candidateId: string | null;
  onClose: () => void;
  onOpenChat?: (conversationId: string) => void;
}

function DetailRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  return (
    <div className="grid grid-cols-1 gap-0.5 border-b border-border-soft/60 py-2.5 last:border-b-0 sm:grid-cols-[140px_1fr] sm:gap-4">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="text-sm leading-relaxed text-ink whitespace-pre-wrap">{String(value)}</dd>
    </div>
  );
}

function SectionCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card rounded-[20px] p-4">
      <div className="mb-2 flex items-center gap-2 border-b border-border-soft/60 pb-2 text-sm font-bold text-ink">
        <span className="text-accent">{icon}</span>
        <h4>{title}</h4>
      </div>
      {children}
    </section>
  );
}

export function CandidateDetailDrawer({
  candidateId,
  onClose,
  onOpenChat,
}: CandidateDetailDrawerProps) {
  const { t, i18n } = useTranslation();
  const { isSignedIn, user, getToken } = useCurrentUser();
  const queryClient = useQueryClient();

  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimNote, setClaimNote] = useState("");
  const [claimFeedback, setClaimFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const detailQuery = useQuery({
    queryKey: ["candidate", candidateId, isSignedIn],
    queryFn: async () => {
      const token = isSignedIn ? await getToken() : null;
      return fetchCandidateDetail(candidateId!, token);
    },
    enabled: Boolean(candidateId),
  });

  const myClaimsQuery = useQuery({
    queryKey: ["claims", "mine"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return fetchMyClaims(token);
    },
    enabled: isSignedIn && Boolean(candidateId),
    staleTime: 30_000,
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return createClaimRequest(token, {
        candidateId: candidateId!,
        claimNote: claimNote.trim() || undefined,
      });
    },
    onSuccess: () => {
      setShowClaimForm(false);
      setClaimNote("");
      setClaimFeedback({ type: "ok", text: t("claims.submittedToast") });
      void queryClient.invalidateQueries({ queryKey: ["claims", "mine"] });
    },
    onError: (err: Error) => {
      setClaimFeedback({ type: "err", text: err.message });
    },
  });

  const messageMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return startConversation(token, candidateId!);
    },
    onSuccess: (res) => {
      onClose();
      onOpenChat?.(res.conversationId);
    },
  });

  useEffect(() => {
    setShowClaimForm(false);
    setClaimNote("");
    setClaimFeedback(null);
  }, [candidateId]);

  useEffect(() => {
    if (!candidateId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [candidateId, onClose]);

  const candidate = detailQuery.data;
  const age =
    candidate?.birthYear !== null && candidate?.birthYear !== undefined
      ? new Date().getFullYear() - candidate.birthYear
      : null;

  const hasEducationCareer = Boolean(
    candidate?.educationRaw ||
    candidate?.occupationRaw ||
    candidate?.workCity ||
    candidate?.incomeRaw
  );
  const hasFamily = Boolean(
    candidate?.fatherName ||
    candidate?.motherName ||
    candidate?.fatherOccupation ||
    candidate?.farmLand ||
    candidate?.maternalFamily ||
    candidate?.address
  );
  const hasExpectations = Boolean(
    candidate?.expectationsRaw || candidate?.remarksRaw || candidate?.bio
  );
  const existingClaim = myClaimsQuery.data?.find((c) => c.candidateId === candidateId);
  const isMyProfile = Boolean(candidate && user?.ownedCandidateId === candidate.id);

  return (
    <AnimatePresence>
      {candidateId && (
        <div
          key="candidate-modal-root"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          {/* Animated Frosted Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-ink/35 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Centered iOS Liquid-Glass Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="glass-modal relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px]"
          >
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-soft/60 bg-surface/60 px-5 py-4 backdrop-blur-md">
          <div className="min-w-0">
            {candidate ? (
              <>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold text-ink",
                      candidate.category === "bride" ? "bg-petal" : "bg-aqua"
                    )}
                  >
                    {candidate.category === "bride" ? t("common.bride") : t("common.groom")}
                  </span>
                  {candidate.maritalStatus === "remarriage" && (
                    <span className="rounded-full bg-coral-soft px-2 py-0.5 text-[11px] font-semibold text-coral">
                      {t("card.remarriage")}
                    </span>
                  )}
                  {candidate.hasDisability && (
                    <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">
                      {t("card.disability")}
                    </span>
                  )}
                  {candidate.isClaimed && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-soft px-2 py-0.5 text-[11px] font-semibold text-leaf">
                      <ShieldCheck className="h-3 w-3" />
                      {t("card.claimed")}
                    </span>
                  )}
                </div>
                <h3 className="text-2xl font-extrabold leading-snug tracking-[-0.025em] text-ink">
                  {candidate.nameMr}
                </h3>
                {candidate.nameEn &&
                  candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() && (
                    <p className="text-xs font-medium capitalize text-ink-muted">
                      {candidate.nameEn}
                    </p>
                  )}

                {candidate.isClaimed && !isMyProfile && isSignedIn && onOpenChat && (
                  <button
                    type="button"
                    disabled={messageMutation.isPending}
                    onClick={() => messageMutation.mutate()}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-hover disabled:opacity-50"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{t("chat.messageButton")}</span>
                  </button>
                )}
              </>
            ) : (
              <div className="h-6 w-48 animate-pulse rounded-lg bg-surface-muted" />
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="shrink-0 cursor-pointer rounded-full border border-border-soft bg-surface-muted p-2 text-ink-muted transition-colors hover:bg-border-soft/60 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {detailQuery.isPending && (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>{t("common.loading")}</span>
            </div>
          )}

          {detailQuery.isError && (
            <div className="rounded-2xl border border-pass/30 bg-pass-soft p-4 text-sm text-pass">
              {t("common.error")}
            </div>
          )}

          {candidate && (
            <>
              {/* Catalog Mentions */}
              {candidate.catalogs.length > 0 && (
                <SectionCard
                  icon={<BookOpen className="h-4 w-4" />}
                  title={t("detail.sections.catalogs")}
                >
                  <div className="flex flex-wrap gap-2">
                    {candidate.catalogs.map((cat) => (
                      <div
                        key={`${cat.catalogId}-${cat.srNo ?? "x"}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-border-soft bg-surface-muted px-3 py-1.5 text-xs"
                      >
                        <span className="font-semibold text-ink">
                          {i18n.language === "en" ? cat.name : (cat.nameMr ?? cat.name)}{" "}
                          <span className="text-ink-muted">({cat.year})</span>
                        </span>
                        {cat.srNo !== null && (
                          <span className="rounded-md bg-berry px-1.5 py-0.5 font-bold tabular-nums text-white">
                            {t("common.srNo")} {cat.srNo}
                          </span>
                        )}
                        {cat.pageNo !== null && (
                          <span className="text-ink-muted">
                            {t("common.page")} {cat.pageNo}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {/* Contacts */}
              {(candidate.phones.length > 0 || candidate.contactHidden) && (
                <SectionCard
                  icon={<Phone className="h-4 w-4" />}
                  title={t("detail.sections.contact")}
                >
                  {candidate.phones.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {candidate.phones.map((p) => (
                        <a
                          key={p.id}
                          href={`tel:${p.phone}`}
                          className="inline-flex items-center gap-2 rounded-xl border border-leaf/25 bg-leaf-soft px-3 py-2 text-sm font-semibold tabular-nums text-leaf transition-colors hover:brightness-95"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>{p.phone}</span>
                          <span className="rounded-full bg-surface/80 px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                            {t(`detail.phoneLabel.${p.label}`)}
                          </span>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-ink/10 bg-cream px-3 py-2 text-xs font-bold text-ink">
                      <Lock className="h-3.5 w-3.5 text-berry" />
                      <span>{t("profile.contactHidden")}</span>
                    </div>
                  )}
                </SectionCard>
              )}

              {/* Personal */}
              <SectionCard
                icon={<User className="h-4 w-4" />}
                title={t("detail.sections.personal")}
              >
                <dl>
                  <DetailRow label={t("detail.fields.dob")} value={candidate.dobRaw} />
                  <DetailRow
                    label={t("detail.fields.birthYear")}
                    value={
                      candidate.birthYear !== null
                        ? `${candidate.birthYear}${age !== null && age >= 18 && age <= 90 ? ` (${age} ${t("common.years")})` : ""}`
                        : null
                    }
                  />
                  <DetailRow label={t("detail.fields.height")} value={candidate.heightRaw} />
                  <DetailRow label={t("detail.fields.subCaste")} value={candidate.subCaste} />
                  <DetailRow
                    label={t("detail.fields.maritalStatus")}
                    value={
                      candidate.maritalStatus === "remarriage"
                        ? t("search.remarriage")
                        : candidate.maritalStatus === "divorced"
                          ? t("search.divorced")
                          : candidate.maritalStatus === "widowed"
                            ? t("search.widowed")
                            : t("search.neverMarried")
                    }
                  />
                  <DetailRow label={t("detail.fields.brothers")} value={candidate.brothersRaw} />
                  <DetailRow label={t("detail.fields.sisters")} value={candidate.sistersRaw} />
                </dl>
              </SectionCard>

              {/* Education & Career */}
              {hasEducationCareer && (
                <SectionCard
                  icon={<Briefcase className="h-4 w-4" />}
                  title={t("detail.sections.educationCareer")}
                >
                  <dl>
                    <DetailRow
                      label={t("detail.fields.education")}
                      value={candidate.educationRaw}
                    />
                    <DetailRow
                      label={t("detail.fields.occupation")}
                      value={candidate.occupationRaw}
                    />
                    <DetailRow label={t("detail.fields.workCity")} value={candidate.workCity} />
                    <DetailRow label={t("detail.fields.income")} value={candidate.incomeRaw} />
                  </dl>
                </SectionCard>
              )}

              {/* Family & Address */}
              {hasFamily && (
                <SectionCard
                  icon={<Users className="h-4 w-4" />}
                  title={t("detail.sections.family")}
                >
                  <dl>
                    <DetailRow label={t("detail.fields.fatherName")} value={candidate.fatherName} />
                    <DetailRow label={t("detail.fields.motherName")} value={candidate.motherName} />
                    <DetailRow
                      label={t("detail.fields.fatherOccupation")}
                      value={candidate.fatherOccupation}
                    />
                    <DetailRow label={t("detail.fields.farmLand")} value={candidate.farmLand} />
                    <DetailRow
                      label={t("detail.fields.maternalFamily")}
                      value={candidate.maternalFamily}
                    />
                    {candidate.address && (
                      <div className="grid grid-cols-1 gap-0.5 border-b border-border-soft/60 py-2.5 last:border-b-0 sm:grid-cols-[140px_1fr] sm:gap-4">
                        <dt className="flex items-center gap-1 text-xs font-semibold text-ink-muted">
                          <MapPin className="h-3.5 w-3.5" />
                          {t("detail.fields.address")}
                        </dt>
                        <dd className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                          {candidate.address}
                        </dd>
                      </div>
                    )}
                  </dl>
                </SectionCard>
              )}

              {/* Expectations & Remarks */}
              {hasExpectations && (
                <SectionCard
                  icon={<Sparkles className="h-4 w-4" />}
                  title={t("detail.sections.expectations")}
                >
                  <dl>
                    <DetailRow label={t("detail.fields.bio")} value={candidate.bio} />
                    <DetailRow
                      label={t("detail.fields.expectations")}
                      value={candidate.expectationsRaw}
                    />
                    <DetailRow label={t("detail.fields.remarks")} value={candidate.remarksRaw} />
                  </dl>
                </SectionCard>
              )}

              {/* Claim Profile Card (for unclaimed book profiles) */}
              {(!candidate.isClaimed || isMyProfile) && (
                <SectionCard
                  icon={<UserCheck className="h-4 w-4" />}
                  title={t("claims.promptTitle")}
                >
                  {isMyProfile ? (
                    <div className="flex items-center gap-2 rounded-xl bg-leaf-soft px-3 py-2.5 text-xs font-semibold text-leaf">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{t("claims.approvedBanner")}</span>
                    </div>
                  ) : !isSignedIn ? (
                    <div className="space-y-3">
                      <p className="text-xs text-ink-muted">{t("claims.promptSubtitle")}</p>
                      <GoogleSignInButton size="sm" label={t("claims.signInToClaim")} />
                    </div>
                  ) : existingClaim?.status === "pending" ? (
                    <div className="flex items-center gap-2 rounded-xl bg-gold-soft px-3 py-2.5 text-xs font-semibold text-gold">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>{t("claims.pendingBanner")}</span>
                    </div>
                  ) : user?.ownedCandidateId ? (
                    <p className="text-xs text-ink-muted">{t("claims.alreadyOwns")}</p>
                  ) : (
                    <div className="space-y-3">
                      {existingClaim?.status === "rejected" && (
                        <div className="rounded-xl bg-pass-soft px-3 py-2 text-xs font-medium text-pass">
                          {t("claims.rejectedBanner")}
                          {existingClaim.adminNote ? ` — ${existingClaim.adminNote}` : ""}
                        </div>
                      )}
                      {claimFeedback && (
                        <div
                          className={cn(
                            "rounded-xl px-3 py-2 text-xs font-semibold",
                            claimFeedback.type === "ok"
                              ? "bg-leaf-soft text-leaf"
                              : "bg-pass-soft text-pass"
                          )}
                        >
                          {claimFeedback.text}
                        </div>
                      )}
                      <p className="text-xs text-ink-muted">{t("claims.promptSubtitle")}</p>

                      {!showClaimForm ? (
                        <button
                          type="button"
                          onClick={() => setShowClaimForm(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-hover"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>{t("claims.claimButton")}</span>
                        </button>
                      ) : (
                        <div className="space-y-2.5">
                          <textarea
                            rows={2}
                            value={claimNote}
                            onChange={(e) => setClaimNote(e.target.value)}
                            placeholder={t("claims.notePlaceholder")}
                            className="glass-inset w-full resize-none rounded-xl px-3 py-2 text-xs text-ink outline-none placeholder:text-ink-muted/75 focus:border-brand focus:bg-surface/90"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={claimMutation.isPending}
                              onClick={() => claimMutation.mutate()}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                            >
                              {claimMutation.isPending && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>{t("claims.submit")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowClaimForm(false)}
                              className="cursor-pointer rounded-full px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
                            >
                              {t("claims.cancel")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {!candidate.isClaimed && (
                    <p className="mt-3 text-[11px] text-ink-muted">{t("chat.unclaimedHint")}</p>
                  )}
                </SectionCard>
              )}
            </>
          )}
          </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
