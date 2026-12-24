import { useCallback, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MatchEvent,
  MeMatchState,
  PartnerPreferences,
  SwipeAction,
} from "@soyarik/contracts";
import {
  addMeShortlist,
  clearMeSwipes,
  fetchMeMatchState,
  removeMeShortlist,
  saveMePreferences,
  undoMeLastSwipe,
  updateMeShortlistNote,
  upsertMeSwipe,
} from "./api";
import {
  useLocalMatchState,
  type LocalShortlistRecord,
  type LocalSwipeRecord,
} from "./localStore";
import { useCurrentUser } from "./useCurrentUser";

const QUERY_KEY = ["me", "match-state"] as const;

export interface MatchStateApi {
  preferences: PartnerPreferences | null;
  swipes: LocalSwipeRecord[];
  shortlists: Record<string, LocalShortlistRecord>;
  isSyncedToCloud: boolean;
  savePreferences: (prefs: PartnerPreferences) => void;
  recordSwipe: (candidateId: string, action: SwipeAction) => void;
  undoLastSwipe: () => void;
  clearSwipes: () => void;
  toggleShortlist: (candidateId: string) => void;
  updateShortlistNote: (candidateId: string, note: string) => void;
}

/**
 * Unified matchmaking state hook:
 * - Signed in (Clerk): persists preferences, swipes & shortlists to Postgres (/api/me/*)
 *   with instant optimistic UI updates + debounced family note saves.
 * - Signed out (guest): seamlessly falls back to localStorage.
 */
export function useMatchState(onMatch?: (match: MatchEvent) => void): MatchStateApi {
  const { isSignedIn, getToken } = useCurrentUser();
  const local = useLocalMatchState();
  const queryClient = useQueryClient();
  const noteTimersRef = useRef<Map<string, number>>(new Map());

  const remoteQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Missing Clerk token");
      return fetchMeMatchState(token);
    },
    enabled: isSignedIn,
    staleTime: 60_000,
  });

  const patchCache = useCallback(
    (updater: (prev: MeMatchState) => MeMatchState) => {
      queryClient.setQueryData<MeMatchState>(QUERY_KEY, (prev) =>
        updater(prev ?? { preferences: null, swipes: [], shortlists: {} })
      );
    },
    [queryClient]
  );

  const savePreferences = useCallback(
    (prefs: PartnerPreferences) => {
      if (!isSignedIn) {
        local.savePreferences(prefs);
        return;
      }
      patchCache((prev) => ({ ...prev, preferences: prefs }));
      void (async () => {
        const token = await getToken();
        if (!token) return;
        await saveMePreferences(token, prefs);
      })();
    },
    [isSignedIn, local, patchCache, getToken]
  );

  const recordSwipe = useCallback(
    (candidateId: string, action: SwipeAction) => {
      if (!isSignedIn) {
        local.recordSwipe(candidateId, action);
        return;
      }
      const at = Date.now();
      patchCache((prev) => ({
        ...prev,
        swipes: [
          ...prev.swipes.filter((s) => s.candidateId !== candidateId),
          { candidateId, action, at },
        ],
      }));
      void (async () => {
        const token = await getToken();
        if (!token) return;
        const result = await upsertMeSwipe(token, candidateId, action);
        if (result.match && onMatch) {
          onMatch(result.match);
        }
      })();
    },
    [isSignedIn, local, patchCache, getToken, onMatch]
  );

  const undoLastSwipe = useCallback(() => {
    if (!isSignedIn) {
      local.undoLastSwipe();
      return;
    }
    patchCache((prev) => ({
      ...prev,
      swipes: prev.swipes.slice(0, -1),
    }));
    void (async () => {
      const token = await getToken();
      if (!token) return;
      await undoMeLastSwipe(token);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    })();
  }, [isSignedIn, local, patchCache, getToken, queryClient]);

  const clearSwipes = useCallback(() => {
    if (!isSignedIn) {
      local.clearSwipes();
      return;
    }
    patchCache((prev) => ({ ...prev, swipes: [] }));
    void (async () => {
      const token = await getToken();
      if (!token) return;
      await clearMeSwipes(token);
    })();
  }, [isSignedIn, local, patchCache, getToken]);

  const toggleShortlist = useCallback(
    (candidateId: string) => {
      if (!isSignedIn) {
        local.toggleShortlist(candidateId);
        return;
      }

      const current = queryClient.getQueryData<MeMatchState>(QUERY_KEY);
      const exists = Boolean(current?.shortlists[candidateId]);

      patchCache((prev) => {
        const next = { ...prev.shortlists };
        if (exists) {
          delete next[candidateId];
        } else {
          next[candidateId] = { candidateId, note: "", at: Date.now() };
        }
        return { ...prev, shortlists: next };
      });

      void (async () => {
        const token = await getToken();
        if (!token) return;
        if (exists) {
          await removeMeShortlist(token, candidateId);
        } else {
          await addMeShortlist(token, candidateId);
        }
      })();
    },
    [isSignedIn, local, queryClient, patchCache, getToken]
  );

  const updateShortlistNote = useCallback(
    (candidateId: string, note: string) => {
      if (!isSignedIn) {
        local.updateShortlistNote(candidateId, note);
        return;
      }

      patchCache((prev) => {
        const existing = prev.shortlists[candidateId];
        if (!existing) return prev;
        return {
          ...prev,
          shortlists: {
            ...prev.shortlists,
            [candidateId]: { ...existing, note },
          },
        };
      });

      const prevTimer = noteTimersRef.current.get(candidateId);
      if (prevTimer) window.clearTimeout(prevTimer);

      const timer = window.setTimeout(() => {
        void (async () => {
          const token = await getToken();
          if (!token) return;
          await updateMeShortlistNote(token, candidateId, note);
        })();
      }, 500);
      noteTimersRef.current.set(candidateId, timer);
    },
    [isSignedIn, local, patchCache, getToken]
  );

  if (isSignedIn && remoteQuery.data) {
    return {
      preferences: remoteQuery.data.preferences,
      swipes: remoteQuery.data.swipes,
      shortlists: remoteQuery.data.shortlists,
      isSyncedToCloud: true,
      savePreferences,
      recordSwipe,
      undoLastSwipe,
      clearSwipes,
      toggleShortlist,
      updateShortlistNote,
    };
  }

  return {
    preferences: local.preferences,
    swipes: local.swipes,
    shortlists: local.shortlists,
    isSyncedToCloud: false,
    savePreferences,
    recordSwipe,
    undoLastSwipe,
    clearSwipes,
    toggleShortlist,
    updateShortlistNote,
  };
}
