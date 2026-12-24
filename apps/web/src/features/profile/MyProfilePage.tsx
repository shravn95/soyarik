import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import {
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Save,
  Trash2,
  UserCircle2,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  CandidateCategory,
  MaritalStatus,
  OwnedCandidateProfile,
} from "@soyarik/contracts";
import {
  apiUrl,
  createMyProfile,
  deleteMyProfilePhoto,
  fetchMyProfile,
  updateMyProfile,
  uploadMyProfilePhoto,
} from "@/lib/api";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { cn } from "@/lib/utils";

interface FormState {
  category: CandidateCategory;
  nameMr: string;
  phone: string;
  dobRaw: string;
  birthYear: string;
  heightRaw: string;
  maritalStatus: MaritalStatus;
  hasDisability: boolean;
  subCaste: string;
  brothersRaw: string;
  sistersRaw: string;
  educationRaw: string;
  occupationRaw: string;
  incomeRaw: string;
  fatherName: string;
  motherName: string;
  fatherOccupation: string;
  farmLand: string;
  address: string;
  maternalFamily: string;
  expectationsRaw: string;
  remarksRaw: string;
  bio: string;
  hideContactUntilMatch: boolean;
}

const EMPTY_FORM: FormState = {
  category: "bride",
  nameMr: "",
  phone: "",
  dobRaw: "",
  birthYear: "",
  heightRaw: "",
  maritalStatus: "never_married",
  hasDisability: false,
  subCaste: "",
  brothersRaw: "",
  sistersRaw: "",
  educationRaw: "",
  occupationRaw: "",
  incomeRaw: "",
  fatherName: "",
  motherName: "",
  fatherOccupation: "",
  farmLand: "",
  address: "",
  maternalFamily: "",
  expectationsRaw: "",
  remarksRaw: "",
  bio: "",
  hideContactUntilMatch: false,
};

function profileToForm(p: OwnedCandidateProfile): FormState {
  return {
    category: p.category,
    nameMr: p.nameMr,
    phone: p.phones[0]?.phone ?? "",
    dobRaw: p.dobRaw ?? "",
    birthYear: p.birthYear !== null ? String(p.birthYear) : "",
    heightRaw: p.heightRaw ?? "",
    maritalStatus: p.maritalStatus,
    hasDisability: p.hasDisability,
    subCaste: p.subCaste ?? "",
    brothersRaw: p.brothersRaw ?? "",
    sistersRaw: p.sistersRaw ?? "",
    educationRaw: p.educationRaw ?? "",
    occupationRaw: p.occupationRaw ?? "",
    incomeRaw: p.incomeRaw ?? "",
    fatherName: p.fatherName ?? "",
    motherName: p.motherName ?? "",
    fatherOccupation: p.fatherOccupation ?? "",
    farmLand: p.farmLand ?? "",
    address: p.address ?? "",
    maternalFamily: p.maternalFamily ?? "",
    expectationsRaw: p.expectationsRaw ?? "",
    remarksRaw: p.remarksRaw ?? "",
    bio: p.bio ?? "",
    hideContactUntilMatch: p.hideContactUntilMatch ?? false,
  };
}

function nullable(v: string): string | null {
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
}

export function MyProfilePage() {
  const { t } = useTranslation();
  const { isSignedIn, user, getToken, refetchUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const profileQuery = useQuery({
    queryKey: ["profiles", "mine"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return fetchMyProfile(token);
    },
    enabled: isSignedIn,
  });

  const existing = profileQuery.data?.profile ?? null;

  useEffect(() => {
    if (existing) {
      setForm(profileToForm(existing));
    } else if (user) {
      const realPhone =
        user.phone && !user.phone.startsWith("clerk_") ? user.phone : "";
      setForm((prev) => ({
        ...prev,
        phone: prev.phone || realPhone,
        nameMr: prev.nameMr || (user.fullName === "Soyarik Member" ? "" : user.fullName),
      }));
    }
  }, [existing, user]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");

      const payload = {
        category: form.category,
        nameMr: form.nameMr.trim(),
        dobRaw: nullable(form.dobRaw),
        birthYear: form.birthYear.trim() ? Number.parseInt(form.birthYear.trim(), 10) : null,
        heightRaw: nullable(form.heightRaw),
        maritalStatus: form.maritalStatus,
        hasDisability: form.hasDisability,
        subCaste: nullable(form.subCaste),
        brothersRaw: nullable(form.brothersRaw),
        sistersRaw: nullable(form.sistersRaw),
        educationRaw: nullable(form.educationRaw),
        occupationRaw: nullable(form.occupationRaw),
        incomeRaw: nullable(form.incomeRaw),
        fatherName: nullable(form.fatherName),
        motherName: nullable(form.motherName),
        fatherOccupation: nullable(form.fatherOccupation),
        farmLand: nullable(form.farmLand),
        address: nullable(form.address),
        maternalFamily: nullable(form.maternalFamily),
        expectationsRaw: nullable(form.expectationsRaw),
        remarksRaw: nullable(form.remarksRaw),
        bio: nullable(form.bio),
        hideContactUntilMatch: form.hideContactUntilMatch,
        phones: form.phone.trim()
          ? [{ phone: form.phone.trim(), label: "candidate" as const, isPrimary: true }]
          : undefined,
      };

      if (existing) {
        return updateMyProfile(token, existing.id, payload);
      }
      return createMyProfile(token, payload);
    },
    onSuccess: () => {
      setFeedback({
        type: "ok",
        text: existing ? t("profile.savedToast") : t("profile.submittedToast"),
      });
      void queryClient.invalidateQueries({ queryKey: ["profiles", "mine"] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      void queryClient.invalidateQueries({ queryKey: ["candidate"] });
      void refetchUser();
    },
    onError: (err: Error) => {
      setFeedback({ type: "err", text: err.message });
    },
  });

  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!existing) throw new Error("Save profile first before uploading photos");
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      const dataUrl = await fileToDataUrl(file);
      return uploadMyProfilePhoto(token, existing.id, dataUrl);
    },
    onSuccess: () => {
      setFeedback(null);
      void queryClient.invalidateQueries({ queryKey: ["profiles", "mine"] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      void queryClient.invalidateQueries({ queryKey: ["candidate"] });
    },
    onError: (err: Error) => {
      setFeedback({ type: "err", text: err.message });
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: async (photoId: string) => {
      if (!existing) return;
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      await deleteMyProfilePhoto(token, existing.id, photoId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["profiles", "mine"] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      void queryClient.invalidateQueries({ queryKey: ["candidate"] });
    },
  });

  if (!isSignedIn) {
    return (
      <div className="glass-card mx-auto max-w-lg rounded-[2rem] p-8 text-center sm:p-10">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-accent-soft shadow-md">
          <UserCircle2 className="h-7 w-7" />
        </div>
        <h2 className="text-2xl font-bold text-ink">{t("profile.signInTitle")}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t("profile.signInSubtitle")}</p>
        <div className="mt-6 flex justify-center">
          <GoogleSignInButton />
        </div>
      </div>
    );
  }

  if (profileQuery.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-ink-muted">
        <Loader2 className="h-5 w-5 animate-spin text-brand" />
        <span>{t("common.loading")}</span>
      </div>
    );
  }

  const inputClass =
    "glass-inset w-full rounded-xl px-3.5 py-2.5 text-sm text-ink outline-none transition-all placeholder:text-ink-muted/75 focus:border-brand focus:bg-surface/90 focus:ring-2 focus:ring-brand/15";

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header & Status Banner */}
      <div className="glass-card rounded-[26px] p-5 sm:p-6">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink">
          {existing ? t("profile.editTitle") : t("profile.createTitle")}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          {existing ? t("profile.editSubtitle") : t("profile.createSubtitle")}
        </p>

        {existing && (
          <div
            className={cn(
              "mt-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold",
              existing.approvalStatus === "approved"
                ? "bg-leaf-soft text-leaf"
                : existing.approvalStatus === "rejected"
                  ? "bg-pass-soft text-pass"
                  : "bg-gold-soft text-gold"
            )}
          >
            {existing.approvalStatus === "approved" && <CheckCircle2 className="h-4 w-4" />}
            {existing.approvalStatus === "pending" && <Clock className="h-4 w-4" />}
            {existing.approvalStatus === "rejected" && <XCircle className="h-4 w-4" />}
            <span>
              {existing.approvalStatus === "approved"
                ? t("profile.statusApproved")
                : existing.approvalStatus === "rejected"
                  ? t("profile.statusRejected")
                  : t("profile.statusPending")}
            </span>
          </div>
        )}

        {existing?.approvalStatus === "rejected" && existing.rejectionReason && (
          <p className="mt-2 rounded-xl bg-pass-soft px-3 py-2 text-xs text-pass">
            {existing.rejectionReason}
          </p>
        )}
      </div>

      {/* Photo Gallery (once profile exists) */}
      {existing && (
        <section className="glass-card rounded-[26px] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">{t("profile.photos")}</h3>
            {existing.photos.length < 5 && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadPhotoMutation.mutate(file);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={uploadPhotoMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  {uploadPhotoMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <span>{t("profile.addPhoto")}</span>
                </button>
              </>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {existing.photos.map((photo) => (
              <div
                key={photo.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-border-soft bg-surface-muted"
              >
                <img src={apiUrl(photo.url)} alt="" className="h-full w-full object-cover" />
                {photo.isPrimary && (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                    {t("profile.primary")}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => deletePhotoMutation.mutate(photo.id)}
                  aria-label="Delete photo"
                  className="absolute bottom-1.5 right-1.5 cursor-pointer rounded-full bg-ink/80 p-1.5 text-white opacity-90 hover:bg-pass"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Biodata Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="glass-card space-y-5 rounded-[26px] p-5 sm:p-6"
      >
        {feedback && (
          <div
            className={cn(
              "rounded-2xl px-4 py-3 text-xs font-semibold",
              feedback.type === "ok" ? "bg-leaf-soft text-leaf" : "bg-pass-soft text-pass"
            )}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">{t("profile.nameMr")} *</span>
            <input
              required
              type="text"
              value={form.nameMr}
              onChange={(e) => setField("nameMr", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">{t("common.bride")} / {t("common.groom")}</span>
            <select
              value={form.category}
              onChange={(e) => setField("category", e.target.value as CandidateCategory)}
              className={inputClass}
            >
              <option value="bride">{t("common.bride")}</option>
              <option value="groom">{t("common.groom")}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">{t("profile.phonePrimary")}</span>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">{t("detail.fields.dob")}</span>
            <input
              type="text"
              placeholder="DD-MM-YYYY"
              value={form.dobRaw}
              onChange={(e) => setField("dobRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.birthYear")}
            </span>
            <input
              type="number"
              min={1950}
              max={2015}
              value={form.birthYear}
              onChange={(e) => setField("birthYear", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">{t("detail.fields.height")}</span>
            <input
              type="text"
              placeholder="5.6"
              value={form.heightRaw}
              onChange={(e) => setField("heightRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.subCaste")}
            </span>
            <input
              type="text"
              placeholder="फुलमाळी"
              value={form.subCaste}
              onChange={(e) => setField("subCaste", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.maritalStatus")}
            </span>
            <select
              value={form.maritalStatus}
              onChange={(e) => setField("maritalStatus", e.target.value as MaritalStatus)}
              className={inputClass}
            >
              <option value="never_married">{t("search.neverMarried")}</option>
              <option value="remarriage">{t("search.remarriage")}</option>
              <option value="divorced">{t("search.divorced")}</option>
              <option value="widowed">{t("search.widowed")}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">{t("detail.fields.income")}</span>
            <input
              type="text"
              placeholder="उदा. 10 लक्ष वार्षिक"
              value={form.incomeRaw}
              onChange={(e) => setField("incomeRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.education")}
            </span>
            <input
              type="text"
              value={form.educationRaw}
              onChange={(e) => setField("educationRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.occupation")}
            </span>
            <input
              type="text"
              value={form.occupationRaw}
              onChange={(e) => setField("occupationRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.fatherName")}
            </span>
            <input
              type="text"
              value={form.fatherName}
              onChange={(e) => setField("fatherName", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.motherName")}
            </span>
            <input
              type="text"
              value={form.motherName}
              onChange={(e) => setField("motherName", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.fatherOccupation")}
            </span>
            <input
              type="text"
              value={form.fatherOccupation}
              onChange={(e) => setField("fatherOccupation", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.farmLand")}
            </span>
            <input
              type="text"
              value={form.farmLand}
              onChange={(e) => setField("farmLand", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.brothers")}
            </span>
            <input
              type="text"
              value={form.brothersRaw}
              onChange={(e) => setField("brothersRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.sisters")}
            </span>
            <input
              type="text"
              value={form.sistersRaw}
              onChange={(e) => setField("sistersRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.maternalFamily")}
            </span>
            <input
              type="text"
              value={form.maternalFamily}
              onChange={(e) => setField("maternalFamily", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.address")}
            </span>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">{t("detail.fields.bio")}</span>
            <textarea
              rows={2}
              value={form.bio}
              onChange={(e) => setField("bio", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.expectations")}
            </span>
            <textarea
              rows={2}
              value={form.expectationsRaw}
              onChange={(e) => setField("expectationsRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-muted">
              {t("detail.fields.remarks")}
            </span>
            <input
              type="text"
              value={form.remarksRaw}
              onChange={(e) => setField("remarksRaw", e.target.value)}
              className={inputClass}
            />
          </label>

          {/* Opt-in Privacy Toggle */}
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border-soft bg-cream/65 p-3.5 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.hideContactUntilMatch}
              onChange={(e) => setField("hideContactUntilMatch", e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-accent"
            />
            <span className="min-w-0 space-y-0.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                <Lock className="h-3.5 w-3.5 text-berry" />
                {t("profile.hideContact")}
              </span>
              <span className="block text-xs text-ink-muted">
                {t("profile.hideContactHint")}
              </span>
            </span>
          </label>
        </div>

        <div className="flex justify-end border-t border-border-soft/70 pt-4">
          <button
            type="submit"
            disabled={saveMutation.isPending || !form.nameMr.trim()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:bg-brand-hover disabled:opacity-50"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{existing ? t("profile.saveChanges") : t("profile.submitCreate")}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
