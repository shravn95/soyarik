import { useCallback, useEffect, useState } from "react";
import {
  PartnerPreferencesSchema,
  type PartnerPreferences,
  type SwipeAction,
} from "@soyarik/contracts";

export interface LocalSwipeRecord {
  candidateId: string;
  action: SwipeAction;
  at: number;
}

export interface LocalShortlistRecord {
  candidateId: string;
  note: string;
  at: number;
}

export interface LocalMatchState {
  preferences: PartnerPreferences | null;
  swipes: LocalSwipeRecord[];
  shortlists: Record<string, LocalShortlistRecord>;
}

const STORAGE_KEY = "soyarik.matchState.v1";

const EMPTY_STATE: LocalMatchState = {
  preferences: null,
  swipes: [],
  shortlists: {},
};

export function getDefaultPreferences(
  targetCategory: "bride" | "groom" = "bride"
): PartnerPreferences {
  return targetCategory === "bride"
    ? {
        targetCategory: "bride",
        preferredCatalogSlugs: [],
        minBirthYear: 1996,
        maxBirthYear: 2005,
        minHeightInches: 60, // 5'0"
        maxHeightInches: 67, // 5'7"
        preferredSubCastes: [],
        preferredCities: [],
        minEducationLevel: null,
        minIncomeAnnualInr: null,
        acceptRemarriage: true,
        acceptDisability: true,
      }
    : {
        targetCategory: "groom",
        preferredCatalogSlugs: [],
        minBirthYear: 1992,
        maxBirthYear: 2001,
        minHeightInches: 64, // 5'4"
        maxHeightInches: 74, // 6'2"
        preferredSubCastes: [],
        preferredCities: [],
        minEducationLevel: null,
        minIncomeAnnualInr: null,
        acceptRemarriage: true,
        acceptDisability: true,
      };
}

function readLocalMatchState(): LocalMatchState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalMatchState>;
    const prefsParsed = parsed.preferences
      ? PartnerPreferencesSchema.safeParse(parsed.preferences)
      : null;

    return {
      preferences: prefsParsed?.success ? prefsParsed.data : null,
      swipes: Array.isArray(parsed.swipes) ? parsed.swipes : [],
      shortlists:
        parsed.shortlists && typeof parsed.shortlists === "object" ? parsed.shortlists : {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

function writeLocalMatchState(state: LocalMatchState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Local persistence hook for Path A (pre-auth UX).
 * Encapsulated so Chunk/Phase 6 swaps straight to Fastify/Postgres endpoints.
 */
export function useLocalMatchState() {
  const [state, setState] = useState<LocalMatchState>(() => readLocalMatchState());

  useEffect(() => {
    writeLocalMatchState(state);
  }, [state]);

  const savePreferences = useCallback((preferences: PartnerPreferences) => {
    setState((prev) => ({ ...prev, preferences }));
  }, []);

  const recordSwipe = useCallback((candidateId: string, action: SwipeAction) => {
    setState((prev) => {
      const filtered = prev.swipes.filter((s) => s.candidateId !== candidateId);
      return {
        ...prev,
        swipes: [...filtered, { candidateId, action, at: Date.now() }],
      };
    });
  }, []);

  const undoLastSwipe = useCallback((): LocalSwipeRecord | null => {
    let popped: LocalSwipeRecord | null = null;
    setState((prev) => {
      if (prev.swipes.length === 0) return prev;
      popped = prev.swipes[prev.swipes.length - 1] ?? null;
      return {
        ...prev,
        swipes: prev.swipes.slice(0, -1),
      };
    });
    return popped;
  }, []);

  const clearSwipes = useCallback(() => {
    setState((prev) => ({ ...prev, swipes: [] }));
  }, []);

  const toggleShortlist = useCallback((candidateId: string) => {
    setState((prev) => {
      const next = { ...prev.shortlists };
      if (next[candidateId]) {
        delete next[candidateId];
      } else {
        next[candidateId] = { candidateId, note: "", at: Date.now() };
      }
      return { ...prev, shortlists: next };
    });
  }, []);

  const updateShortlistNote = useCallback((candidateId: string, note: string) => {
    setState((prev) => {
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
  }, []);

  return {
    preferences: state.preferences,
    swipes: state.swipes,
    shortlists: state.shortlists,
    savePreferences,
    recordSwipe,
    undoLastSwipe,
    clearSwipes,
    toggleShortlist,
    updateShortlistNote,
  };
}
