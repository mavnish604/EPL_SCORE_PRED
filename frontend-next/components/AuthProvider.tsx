"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authClient, isAuthConfigured } from "@/lib/auth";
import { fetchCurrentUser } from "@/lib/api/predictor";

export interface AuthUser {
  id: string;
  email?: string | null;
  name?: string | null;
  backendUserId?: string | null;
}

export type AuthModalMode = "signin" | "signup";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAuthConfigured: boolean;
  backendVerified: boolean;
  backendError: string | null;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(isAuthConfigured);
  const [backendVerified, setBackendVerified] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("signin");

  const syncSession = useCallback(async (signal?: AbortSignal) => {
    if (!authClient) {
      setUser(null);
      setBackendVerified(false);
      setBackendError(null);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await authClient.getSession();
      if (signal?.aborted) return;

      if (error || !data?.user) {
        setUser(null);
        setBackendVerified(false);
        setBackendError(null);
        return;
      }

      const sessionUser = data.user;
      const token = (data.session as { token?: string } | null | undefined)?.token;

      let backendUserId: string | null = null;
      let verified = false;
      let meError: string | null = null;

      if (token) {
        try {
          const me = await fetchCurrentUser(token, signal);
          if (signal?.aborted) return;
          backendUserId = me.user_id;
          verified = true;
        } catch (err: unknown) {
          if (signal?.aborted) return;
          meError = err instanceof Error ? err.message : "Could not verify backend session";
        }
      } else {
        meError = "Session token unavailable";
      }

      setUser({
        id: sessionUser.id,
        email: sessionUser.email ?? null,
        name: sessionUser.name ?? null,
        backendUserId,
      });
      setBackendVerified(verified);
      setBackendError(meError);
    } catch {
      if (!signal?.aborted) {
        setUser(null);
        setBackendVerified(false);
        setBackendError(null);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isAuthConfigured) return;
    const controller = new AbortController();
    syncSession(controller.signal);
    return () => controller.abort();
  }, [syncSession]);

  const openAuthModal = useCallback((mode: AuthModalMode = "signin") => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!authClient) {
        throw new Error("Authentication is not configured. Set NEXT_PUBLIC_NEON_AUTH_URL.");
      }
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (error) {
        throw new Error(error.message ?? "Could not sign in");
      }
      await syncSession();
      setAuthModalOpen(false);
    },
    [syncSession]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!authClient) {
      throw new Error("Authentication is not configured. Set NEXT_PUBLIC_NEON_AUTH_URL.");
    }
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: typeof window !== "undefined" ? window.location.href : "/",
    });
    if (error) {
      throw new Error(error.message ?? "Could not sign in with Google");
    }
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      if (!authClient) {
        throw new Error("Authentication is not configured. Set NEXT_PUBLIC_NEON_AUTH_URL.");
      }
      const { data, error } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (error) {
        throw new Error(error.message ?? "Could not create account");
      }
      const hasSession = Boolean((data as { session?: unknown } | null | undefined)?.session);
      if (hasSession) {
        await syncSession();
        setAuthModalOpen(false);
        return { needsVerification: false };
      }
      // Check if getSession returns an active session; otherwise email verification is required
      const sessionCheck = await authClient.getSession();
      if (sessionCheck.data?.user) {
        await syncSession();
        setAuthModalOpen(false);
        return { needsVerification: false };
      }
      return { needsVerification: true };
    },
    [syncSession]
  );

  const signOut = useCallback(async () => {
    try {
      if (authClient) {
        await authClient.signOut();
      }
    } finally {
      setUser(null);
      setBackendVerified(false);
      setBackendError(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthConfigured,
      backendVerified,
      backendError,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      signIn,
      signInWithGoogle,
      signUp,
      signOut,
      refreshSession: () => syncSession(),
    }),
    [
      user,
      loading,
      backendVerified,
      backendError,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      signIn,
      signInWithGoogle,
      signUp,
      signOut,
      syncSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
