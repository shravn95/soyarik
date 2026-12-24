import { useCallback } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import type { CurrentUser } from "@soyarik/contracts";
import { fetchCurrentUser } from "./api";

export interface UseCurrentUserResult {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: CurrentUser | null;
  isLoadingUser: boolean;
  refetchUser: () => Promise<unknown>;
  getToken: () => Promise<string | null>;
}

/**
 * Syncs and retrieves the authenticated user row from our Fastify/Postgres backend.
 * Automatically returns null when signed out.
 */
export function useCurrentUser(): UseCurrentUserResult {
  const { isLoaded, isSignedIn, getToken } = useAuth();

  const stableGetToken = useCallback(() => getToken(), [getToken]);

  const query = useQuery({
    queryKey: ["auth", "me", isSignedIn],
    queryFn: async () => {
      const token = await stableGetToken();
      if (!token) throw new Error("Missing Clerk session token");
      return fetchCurrentUser(token);
    },
    enabled: isLoaded && Boolean(isSignedIn),
    staleTime: 60_000,
    retry: 1,
  });

  const refetchUser = useCallback(async () => query.refetch(), [query.refetch]);

  return {
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    user: isSignedIn ? (query.data ?? null) : null,
    isLoadingUser: isLoaded && Boolean(isSignedIn) && query.isPending,
    refetchUser,
    getToken: stableGetToken,
  };
}
