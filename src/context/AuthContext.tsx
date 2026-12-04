import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { sb } from '../services/supabase';
import { friendlyError, loadProfile } from '../services/api';
import { UserProfile } from '../types/oficiolink';

interface SignUpArgs {
  email: string;
  password: string;
  fullName: string;
  role: 'client' | 'specialist';
  city: string;
  captchaToken?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileError: string | null;
  recovery: boolean;
  updatePassword: (password: string) => Promise<void>;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<void>;
  signUp: (args: SignUpArgs) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string, captchaToken?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const Ctx = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    let active = true;
    sb()
      .auth.getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ?? null);
        if (!data.session) setLoading(false);
      })
      .catch(() => active && setLoading(false));
    const { data: sub } = sb().auth.onAuthStateChange((event, session) => {
      // Se difiere para no hacer llamadas a Supabase dentro del propio callback de autenticación.
      setTimeout(() => {
        if (!active) return;
        if (event === 'PASSWORD_RECOVERY') setRecovery(true);
        setUser(session?.user ?? null);
        if (!session) {
          setProfile(null);
          setLoading(false);
        }
      }, 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      setProfile(await loadProfile(user));
      setProfileError(null);
    } catch (e) {
      setProfileError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) void refreshProfile();
  }, [user, refreshProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      profileError,
      refreshProfile,
      async signIn(email, password, captchaToken) {
        const { error } = await sb().auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error) throw new Error(friendlyError(error));
      },
      async signUp({ email, password, fullName, role, city, captchaToken }) {
        const { data, error } = await sb().auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, role, city }, captchaToken, emailRedirectTo: window.location.origin },
        });
        if (error) throw new Error(friendlyError(error));
        // Con correo ya registrado Supabase devuelve identities vacío (sin revelar que existe).
        return { needsEmailConfirmation: !data.session };
      },
      async signOut() {
        await sb().auth.signOut();
        setProfile(null);
        setUser(null);
      },
      recovery,
      async updatePassword(password) {
        const { error } = await sb().auth.updateUser({ password });
        if (error) throw new Error(friendlyError(error));
        setRecovery(false);
      },
      async resetPassword(email, captchaToken) {
        const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin, captchaToken });
        if (error) throw new Error(friendlyError(error));
      },
    }),
    [user, profile, loading, profileError, recovery, refreshProfile]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useAuth(): AuthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return v;
}
