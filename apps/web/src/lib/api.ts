import type {
  AdminProfileSummary,
  CandidateCategory,
  CandidateDetail,
  CandidateMeta,
  CandidatePhoto,
  CandidateSearchResponse,
  CandidateSearchSort,
  ChatMessage,
  ClaimStatus,
  ClaimSummary,
  ConversationSummary,
  CreateCandidateProfile,
  CreateClaimRequest,
  CurrentUser,
  DeckRequest,
  DeckResponse,
  MaritalStatus,
  MatchEvent,
  MeMatchState,
  OwnedCandidateProfile,
  PartnerPreferences,
  ReviewClaimRequest,
  ReviewProfileRequest,
  ShortlistRecord,
  SwipeAction,
  SwipeRecord,
  SyncUserProfile,
  UpdateCandidateProfile,
} from "@soyarik/contracts";

const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "")
  .trim()
  .replace(/\/+$/, "");

/**
 * Resolves a relative API or upload path against VITE_API_BASE_URL in production
 * (falls back to same-origin relative paths during local Vite dev proxy).
 */
export function apiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function wsUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (API_BASE_URL) {
    return `${API_BASE_URL.replace(/^http/i, "ws")}${normalizedPath}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}${normalizedPath}`;
}

export interface CandidateSearchParams {
  q?: string;
  catalogSlug?: string;
  category?: CandidateCategory;
  subCaste?: string;
  workCity?: string;
  birthYearMin?: number;
  birthYearMax?: number;
  heightMinInches?: number;
  heightMaxInches?: number;
  educationLevelMin?: number;
  incomeMinAnnualInr?: number;
  maritalStatus?: MaritalStatus;
  hasDisability?: boolean;
  sort?: CandidateSearchSort;
  limit?: number;
  offset?: number;
}

export interface DbHealthResponse {
  status: string;
  database: string;
  latencyMs?: number;
  extensions?: string[];
}

export async function fetchDbHealth(): Promise<DbHealthResponse> {
  const res = await fetch(apiUrl("/health/db"));
  if (!res.ok) throw new Error("API health check failed");
  return res.json() as Promise<DbHealthResponse>;
}

export async function fetchCandidateMeta(): Promise<CandidateMeta> {
  const res = await fetch(apiUrl("/api/candidates/meta"));
  if (!res.ok) throw new Error("Failed to load directory metadata");
  return res.json() as Promise<CandidateMeta>;
}

export async function fetchCandidatesSearch(
  params: CandidateSearchParams,
  token?: string | null
): Promise<CandidateSearchResponse> {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.catalogSlug) sp.set("catalogSlug", params.catalogSlug);
  if (params.category) sp.set("category", params.category);
  if (params.subCaste) sp.set("subCaste", params.subCaste);
  if (params.workCity) sp.set("workCity", params.workCity);
  if (params.birthYearMin !== undefined) sp.set("birthYearMin", String(params.birthYearMin));
  if (params.birthYearMax !== undefined) sp.set("birthYearMax", String(params.birthYearMax));
  if (params.heightMinInches !== undefined) {
    sp.set("heightMinInches", String(params.heightMinInches));
  }
  if (params.heightMaxInches !== undefined) {
    sp.set("heightMaxInches", String(params.heightMaxInches));
  }
  if (params.educationLevelMin !== undefined) {
    sp.set("educationLevelMin", String(params.educationLevelMin));
  }
  if (params.incomeMinAnnualInr !== undefined) {
    sp.set("incomeMinAnnualInr", String(params.incomeMinAnnualInr));
  }
  if (params.maritalStatus) sp.set("maritalStatus", params.maritalStatus);
  if (params.hasDisability !== undefined) sp.set("hasDisability", String(params.hasDisability));
  if (params.sort) sp.set("sort", params.sort);
  if (params.limit !== undefined) sp.set("limit", String(params.limit));
  if (params.offset !== undefined) sp.set("offset", String(params.offset));

  const res = await fetch(apiUrl(`/api/candidates/search?${sp.toString()}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error("Failed to search candidates");
  return res.json() as Promise<CandidateSearchResponse>;
}

export async function fetchCandidateDetail(
  id: string,
  token?: string | null
): Promise<CandidateDetail> {
  const res = await fetch(apiUrl(`/api/candidates/${encodeURIComponent(id)}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error("Failed to load candidate details");
  return res.json() as Promise<CandidateDetail>;
}

export async function fetchCandidateDeck(
  body: DeckRequest,
  token?: string | null
): Promise<DeckResponse> {
  const res = await fetch(apiUrl("/api/candidates/deck"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Failed to load candidate deck");
  return res.json() as Promise<DeckResponse>;
}

export async function fetchCurrentUser(token: string): Promise<CurrentUser> {
  const res = await fetch(apiUrl("/api/auth/me"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load signed-in user");
  return res.json() as Promise<CurrentUser>;
}

export async function updateCurrentUser(
  token: string,
  payload: SyncUserProfile
): Promise<CurrentUser> {
  const res = await fetch(apiUrl("/api/auth/me"), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to update user profile");
  return res.json() as Promise<CurrentUser>;
}

export async function fetchMeMatchState(token: string): Promise<MeMatchState> {
  const res = await fetch(apiUrl("/api/me/match-state"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load match state");
  return res.json() as Promise<MeMatchState>;
}

export async function saveMePreferences(
  token: string,
  preferences: PartnerPreferences
): Promise<PartnerPreferences> {
  const res = await fetch(apiUrl("/api/me/preferences"), {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(preferences),
  });
  if (!res.ok) throw new Error("Failed to save preferences");
  return res.json() as Promise<PartnerPreferences>;
}

export async function upsertMeSwipe(
  token: string,
  candidateId: string,
  action: SwipeAction
): Promise<SwipeRecord & { match?: MatchEvent | null }> {
  const res = await fetch(apiUrl("/api/me/swipes"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ candidateId, action }),
  });
  if (!res.ok) throw new Error("Failed to save swipe");
  return res.json() as Promise<SwipeRecord & { match?: MatchEvent | null }>;
}

export async function undoMeLastSwipe(token: string): Promise<{ undone: SwipeRecord | null }> {
  const res = await fetch(apiUrl("/api/me/swipes/last"), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to undo swipe");
  return res.json() as Promise<{ undone: SwipeRecord | null }>;
}

export async function clearMeSwipes(token: string): Promise<void> {
  const res = await fetch(apiUrl("/api/me/swipes"), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to clear swipes");
}

export async function addMeShortlist(
  token: string,
  candidateId: string
): Promise<ShortlistRecord> {
  const res = await fetch(apiUrl(`/api/me/shortlists/${encodeURIComponent(candidateId)}`), {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to shortlist candidate");
  return res.json() as Promise<ShortlistRecord>;
}

export async function updateMeShortlistNote(
  token: string,
  candidateId: string,
  note: string
): Promise<void> {
  const res = await fetch(apiUrl(`/api/me/shortlists/${encodeURIComponent(candidateId)}`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ note }),
  });
  if (!res.ok) throw new Error("Failed to save shortlist note");
}

export async function removeMeShortlist(token: string, candidateId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/me/shortlists/${encodeURIComponent(candidateId)}`), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to remove shortlist");
}

export async function createClaimRequest(
  token: string,
  payload: CreateClaimRequest
): Promise<ClaimSummary> {
  const res = await fetch(apiUrl("/api/claims"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to submit claim request");
  }
  return res.json() as Promise<ClaimSummary>;
}

export async function fetchMyClaims(token: string): Promise<ClaimSummary[]> {
  const res = await fetch(apiUrl("/api/claims/mine"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load claim requests");
  return res.json() as Promise<ClaimSummary[]>;
}

export async function fetchAdminClaims(
  token: string,
  status?: ClaimStatus
): Promise<ClaimSummary[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await fetch(apiUrl(`/api/admin/claims${qs}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load admin claim queue");
  return res.json() as Promise<ClaimSummary[]>;
}

export async function reviewAdminClaim(
  token: string,
  claimId: string,
  payload: ReviewClaimRequest
): Promise<ClaimSummary> {
  const res = await fetch(apiUrl(`/api/admin/claims/${encodeURIComponent(claimId)}`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to review claim");
  }
  return res.json() as Promise<ClaimSummary>;
}

export async function fetchMyProfile(
  token: string
): Promise<{ profile: OwnedCandidateProfile | null }> {
  const res = await fetch(apiUrl("/api/profiles/mine"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load profile");
  return res.json() as Promise<{ profile: OwnedCandidateProfile | null }>;
}

export async function createMyProfile(
  token: string,
  payload: CreateCandidateProfile
): Promise<{ id: string; profile: OwnedCandidateProfile }> {
  const res = await fetch(apiUrl("/api/profiles"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to create profile");
  }
  return res.json() as Promise<{ id: string; profile: OwnedCandidateProfile }>;
}

export async function updateMyProfile(
  token: string,
  profileId: string,
  payload: UpdateCandidateProfile
): Promise<{ profile: OwnedCandidateProfile }> {
  const res = await fetch(apiUrl(`/api/profiles/${encodeURIComponent(profileId)}`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to update profile");
  }
  return res.json() as Promise<{ profile: OwnedCandidateProfile }>;
}

export async function uploadMyProfilePhoto(
  token: string,
  profileId: string,
  dataUrl: string
): Promise<CandidatePhoto> {
  const res = await fetch(apiUrl(`/api/profiles/${encodeURIComponent(profileId)}/photos`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to upload photo");
  }
  return res.json() as Promise<CandidatePhoto>;
}

export async function deleteMyProfilePhoto(
  token: string,
  profileId: string,
  photoId: string
): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/profiles/${encodeURIComponent(profileId)}/photos/${encodeURIComponent(photoId)}`),
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) throw new Error("Failed to delete photo");
}

export async function fetchAdminProfiles(
  token: string,
  status?: "pending" | "approved" | "rejected"
): Promise<AdminProfileSummary[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await fetch(apiUrl(`/api/admin/profiles${qs}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load admin profiles queue");
  return res.json() as Promise<AdminProfileSummary[]>;
}

export async function reviewAdminProfile(
  token: string,
  profileId: string,
  payload: ReviewProfileRequest
): Promise<{ id: string; approvalStatus: string }> {
  const res = await fetch(apiUrl(`/api/admin/profiles/${encodeURIComponent(profileId)}`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to review profile");
  }
  return res.json() as Promise<{ id: string; approvalStatus: string }>;
}

export async function fetchConversations(token: string): Promise<ConversationSummary[]> {
  const res = await fetch(apiUrl("/api/conversations"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load conversations");
  return res.json() as Promise<ConversationSummary[]>;
}

export async function startConversation(
  token: string,
  candidateId: string
): Promise<{ conversationId: string }> {
  const res = await fetch(apiUrl("/api/conversations"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ candidateId }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? "Failed to start conversation");
  }
  return res.json() as Promise<{ conversationId: string }>;
}

export async function fetchMessages(
  token: string,
  conversationId: string
): Promise<ChatMessage[]> {
  const res = await fetch(
    apiUrl(`/api/conversations/${encodeURIComponent(conversationId)}/messages`),
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) throw new Error("Failed to load messages");
  return res.json() as Promise<ChatMessage[]>;
}

export async function sendMessage(
  token: string,
  conversationId: string,
  body: string
): Promise<ChatMessage> {
  const res = await fetch(
    apiUrl(`/api/conversations/${encodeURIComponent(conversationId)}/messages`),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ body }),
    }
  );
  if (!res.ok) throw new Error("Failed to send message");
  return res.json() as Promise<ChatMessage>;
}

export async function markConversationRead(
  token: string,
  conversationId: string
): Promise<void> {
  await fetch(apiUrl(`/api/conversations/${encodeURIComponent(conversationId)}/read`), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}
