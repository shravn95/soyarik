import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { CandidatePhoto } from "@/components/CandidatePhoto";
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
  Ruler,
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
    <div className="grid grid-cols-1 gap-0.5 border-b border-border-soft/60 py-2.5 last:border-b-0 sm:grid-cols-[135px_1fr] sm:gap-4">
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
    <section className="rounded-[20px] border border-border-soft bg-white p-4 shadow-2xs">
      <div className="mb-2 flex items-center gap-2 border-b border-border-soft/70 pb-2 text-sm font-bold text-ink">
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

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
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
    setActivePhotoIdx(0);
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
  const validAge = age !== null && age >= 18 && age <= 90 ? age : null;
  const photos = candidate?.photos ?? [];
  const activePhotoUrl = photos[activePhotoIdx]?.url ?? photos[0]?.url ?? null;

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
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          {/* Animated Frosted Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-ink/45 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Bumble-Style Photo-First Split Modal (Mobile: vertical hero sheet; Desktop: sticky portrait + details) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="glass-modal relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] bg-white md:grid md:h-[min(86vh,720px)] md:grid-cols-[350px_1fr]"
          >
            {/* Floating Close Button (always reachable over photo on mobile, top-right on desktop) */}
            <button
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="absolute right-3.5 top-3.5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border-soft bg-white/95 text-ink shadow-md transition-colors hover:bg-brand hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Mobile: Single scrollable column / Desktop: Independent left hero + right details */}
            <div className="flex flex-1 flex-col overflow-y-auto md:contents">
              {/* Left Sticky Portrait Hero Pane */}
              <div className="relative flex shrink-0 flex-col bg-surface-muted md:h-full md:overflow-hidden">
                {candidate ? (
                  <div className="relative h-[380px] w-full shrink-0 sm:h-[420px] md:h-full">
                    <CandidatePhoto
                      src={activePhotoUrl}
                      alt={candidate.nameMr}
                      nameEn={candidate.nameEn}
                      category={candidate.category}
                      priority
                      className="h-full w-full"
                      initialsClassName="h-28 w-28 text-4xl"
                    />

                    {/* Top-Left Identity Pills */}
                    <div className="absolute left-3.5 top-3.5 right-14 z-10 flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-ink shadow-sm",
                          candidate.category === "bride" ? "bg-petal/95" : "bg-aqua/95"
                        )}
                      >
                        {candidate.category === "bride" ? t("common.bride") : t("common.groom")}
                      </span>
                      {candidate.maritalStatus === "remarriage" && (
                        <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-coral shadow-sm">
                          {t("card.remarriage")}
                        </span>
                      )}
                      {candidate.hasDisability && (
                        <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-info shadow-sm">
                          {t("card.disability")}
                        </span>
                      )}
                      {candidate.isClaimed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-leaf shadow-sm">
                          <ShieldCheck className="h-3 w-3" />
                          {t("card.claimed")}
                        </span>
                      )}
                    </div>

                    {/* Multi-photo switcher dots/thumbs */}
                    {photos.length > 1 && (
                      <div className="absolute inset-x-4 top-14 z-10 flex gap-1.5">
                        {photos.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setActivePhotoIdx(idx)}
                            aria-label={`Photo ${idx + 1}`}
                            className={cn(
                              "h-1.5 flex-1 cursor-pointer rounded-full transition-colors",
                              idx === activePhotoIdx ? "bg-white" : "bg-white/40 hover:bg-white/70"
                            )}
                          />
                        ))}
                      </div>
                    )}

                    {/* Rich Bottom Scrim Caption */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-ink/95 via-ink/55 to-transparent"
                    />
                    <div className="absolute inset-x-4 bottom-4 z-10 text-white">
                      <h3 className="text-2xl font-extrabold leading-tight tracking-[-0.03em] drop-shadow-sm">
                        {candidate.nameMr}
                        {validAge !== null ? (
                          <span className="font-semibold text-white/90">, {validAge}</span>
                        ) : null}
                      </h3>
                      {candidate.nameEn &&
                        candidate.nameEn.toLowerCase() !== candidate.nameMr.toLowerCase() && (
                          <p className="mt-0.5 text-xs font-medium capitalize text-white/80">
                            {candidate.nameEn}
                          </p>
                        )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {candidate.workCity && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-white backdrop-blur-xs">
                            <MapPin className="h-3 w-3" />
                            {candidate.workCity}
                          </span>
                        )}
                        {candidate.heightRaw && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-white backdrop-blur-xs">
                            <Ruler className="h-3 w-3" />
                            {candidate.heightRaw}
                          </span>
                        )}
                        {candidate.subCaste && (
                          <span className="rounded-full bg-cream px-2.5 py-0.5 text-ink">
                            {candidate.subCaste}
                          </span>
                        )}
                      </div>

                      {candidate.isClaimed && !isMyProfile && isSignedIn && onOpenChat && (
                        <button
                          type="button"
                          disabled={messageMutation.isPending}
                          onClick={() => messageMutation.mutate()}
                          className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-accent-hover disabled:opacity-50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{t("chat.messageButton")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-[320px] items-center justify-center md:h-full">
                    <Loader2 className="h-6 w-6 animate-spin text-accent" />
                  </div>
                )}
              </div>

              {/* Right Scrollable Details Pane */}
              <div className="flex-1 space-y-4 bg-canvas px-4 py-5 sm:px-6 md:overflow-y-auto md:pt-14">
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
                                <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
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
                              ? `${candidate.birthYear}${validAge !== null ? ` (${validAge} ${t("common.years")})` : ""}`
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
                            <div className="grid grid-cols-1 gap-0.5 border-b border-border-soft/60 py-2.5 last:border-b-0 sm:grid-cols-[135px_1fr] sm:gap-4">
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
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
