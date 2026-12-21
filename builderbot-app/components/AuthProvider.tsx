"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import type { User, Session } from "@supabase/supabase-js";
import {
  getSupabase,
  isSupabaseConfigured,
  pullUserDataFromCloud,
  fetchCloudRates,
  syncRatesToCloud,
} from "@/lib/supabase";
import {
  hydrateLocalCache,
  clearLocalData,
  getPricingMemory,
  getSavedPricingMemory,
  savePricingMemory,
} from "@/lib/storage";
import { chooseRates, memoryFromRateColumns, rateColumnsFromMemory } from "@/lib/account-rates.mjs";
import { setAnalyticsUser } from "@/lib/analytics";
import { emailCodeDigits, emailCodeError } from "@/lib/email-code.mjs";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  isDemoMode: boolean;
  signInWithOtp: (email: string) => Promise<{ error: string | null }>;
  verifyEmailCode: (email: string, code: string) => Promise<{ error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  sendPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshCloudData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  isConfigured: false,
  isDemoMode: true,
  signInWithOtp: async () => ({ error: "Not initialized" }),
  verifyEmailCode: async () => ({ error: "Not initialized" }),
  signInWithPassword: async () => ({ error: "Not initialized" }),
  signUp: async () => ({ error: "Not initialized" }),
  sendPasswordReset: async () => ({ error: "Not initialized" }),
  updatePassword: async () => ({ error: "Not initialized" }),
  signOut: async () => {},
  refreshCloudData: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState(() => (isSupabaseConfigured() ? true : false));

  const syncFromCloud = useCallback(async () => {
    if (!configured) return;
    try {
      const cloudData = await pullUserDataFromCloud();
      if (cloudData) {
        hydrateLocalCache({
          profile: cloudData.profile,
          customers: cloudData.customers,
          quotes: cloudData.quotes,
          jobs: cloudData.jobs,
          invoices: cloudData.invoices,
          templates: cloudData.templates,
        });
      }
      // Rates: the newer choice wins, so a second phone prices quotes the same way.
      const accountRates = memoryFromRateColumns(await fetchCloudRates());
      const phoneRates = getSavedPricingMemory();
      const pick = chooseRates(phoneRates, accountRates);
      if (pick === "account" && accountRates) {
        pullingRates.current = true;
        savePricingMemory({ ...getPricingMemory(), ...accountRates }, { fromAccount: true });
        pullingRates.current = false;
      } else if (pick === "phone") {
        await syncRatesToCloud(rateColumnsFromMemory(phoneRates));
      }
    } catch (err) {
      console.warn("Failed to synchronize cloud data on auth:", err);
    }
  }, [configured]);

  const syncedUserId = useRef<string | null>(null);
  const pullingRates = useRef(false);

  // A rate chosen in Settings, the calculator, or the confirm box goes to the account too.
  useEffect(() => {
    if (!configured || !user) return;
    const push = () => {
      if (pullingRates.current) return;
      const columns = rateColumnsFromMemory(getSavedPricingMemory());
      if (columns) void syncRatesToCloud(columns);
    };
    window.addEventListener("trademate_pricing_memory_updated", push);
    return () => window.removeEventListener("trademate_pricing_memory_updated", push);
  }, [configured, user]);

  useEffect(() => {
    setAnalyticsUser(
      user?.id
        ? {
            id: user.id,
            createdAt: user.created_at,
            lastSignInAt: user.last_sign_in_at,
          }
        : null
    );
  }, [user]);

  useEffect(() => {
    if (!configured) return;

    const sb = getSupabase();
    if (!sb) return;

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);

      const userId = newSession?.user?.id ?? null;
      if ((event === "INITIAL_SESSION" || event === "SIGNED_IN") && userId) {
        if (syncedUserId.current !== userId) {
          syncedUserId.current = userId;
          // Do not await Supabase calls inside this callback.
          window.setTimeout(() => {
            void syncFromCloud();
          }, 0);
        }
      } else if (event === "SIGNED_OUT") {
        syncedUserId.current = null;
        clearLocalData();
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured, syncFromCloud]);

  const emailRedirectTo = (): string | undefined => {
    if (typeof window === "undefined") return undefined;
    return `${window.location.origin}/auth/callback`;
  };

  const signInWithOtp = async (email: string): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const { error } = await sb.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: emailRedirectTo(),
      },
    });

    if (error) return { error: error.message };
    return { error: null };
  };

  const verifyEmailCode = async (email: string, code: string): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const token = emailCodeDigits(code);
    const rejected = emailCodeError(token);
    if (rejected) return { error: rejected };

    // Type "email" is the code in the sign-in message. Supabase checks both
    // the confirmation token and the magic-link token for that type.
    const { error } = await sb.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token,
      type: "email",
    });

    if (error) return { error: error.message };
    return { error: null };
  };

  const signInWithPassword = async (
    email: string,
    password: string
  ): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const { error } = await sb.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) return { error: error.message };
    return { error: null };
  };

  const signUp = async (
    email: string,
    password: string
  ): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const { error } = await sb.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: emailRedirectTo(),
      },
    });

    if (error) return { error: error.message };
    return { error: null };
  };

  const sendPasswordReset = async (email: string): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: emailRedirectTo(),
    });

    if (error) return { error: error.message };
    return { error: null };
  };

  const updatePassword = async (password: string): Promise<{ error: string | null }> => {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase authentication is not configured in this environment." };

    const { error } = await sb.auth.updateUser({ password });

    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async (): Promise<void> => {
    const sb = getSupabase();
    if (sb) {
      await sb.auth.signOut();
    }
    setUser(null);
    setSession(null);
    clearLocalData();
  };

  const isDemoMode = !user;

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isConfigured: configured,
        isDemoMode,
        signInWithOtp,
        verifyEmailCode,
        signInWithPassword,
        signUp,
        sendPasswordReset,
        updatePassword,
        signOut,
        refreshCloudData: syncFromCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
