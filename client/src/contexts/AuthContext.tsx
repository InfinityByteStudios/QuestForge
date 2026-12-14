import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authClient } from '@/lib/auth';
import { queryClient } from '@/lib/queryClient';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export type SocialProvider = 'google' | 'github';

interface AuthResult {
  error?: string;
}

type AuthCtx = {
  user: AuthUser | null;
  /** True until the first session check finishes. */
  loading: boolean;
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  /** Redirects to the provider's sign-in page. Resolves only if it could not start. */
  signInWithProvider: (provider: SocialProvider) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | undefined>(undefined);

const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', github: 'GitHub' };

function providerError(provider: SocialProvider, detail?: string): string {
  const name = PROVIDER_NAMES[provider];
  const lower = (detail || '').toLowerCase();
  if (lower.includes('provider not found') || lower.includes('not configured') || lower.includes('not enabled')) {
    return `${name} sign-in isn't set up yet. Use email and password for now.`;
  }
  return `Could not start ${name} sign-in${detail ? `: ${detail}` : ''}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const { data } = await authClient.getSession();
      const u = data?.user;
      const next = u ? { id: u.id, email: u.email, name: u.name } : null;
      setUser(next);
      return next;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const signUp: AuthCtx['signUp'] = async (name, email, password) => {
    const { error } = await authClient.signUp.email({ name, email, password });
    if (error) return { error: error.message || 'Could not create the account' };
    const u = await refresh();
    return u ? {} : { error: 'Account created, but sign-in did not complete. Try signing in.' };
  };

  const signIn: AuthCtx['signIn'] = async (email, password) => {
    const { error } = await authClient.signIn.email({ email, password });
    if (error) return { error: error.message || 'Could not sign in' };
    const u = await refresh();
    return u ? {} : { error: 'Sign-in did not complete. Check that cookies are allowed.' };
  };

  const signInWithProvider: AuthCtx['signInWithProvider'] = async (provider) => {
    try {
      // The browser leaves for the provider and comes back to the home page, where the
      // session check above picks up the new sign-in.
      const { error } = await authClient.signIn.social({
        provider,
        callbackURL: window.location.origin + '/',
      });
      if (error) return { error: providerError(provider, error.message) };
      return {};
    } catch (err) {
      return { error: providerError(provider, err instanceof Error ? err.message : undefined) };
    }
  };

  const signOut = async () => {
    try {
      await authClient.signOut();
    } finally {
      setUser(null);
      queryClient.clear(); // never show one player's data to the next
      localStorage.removeItem('adventureQuestCharacter');
    }
  };

  return <Ctx.Provider value={{ user, loading, signUp, signIn, signInWithProvider, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
