import { createAuthClient } from '@neon/auth';

/**
 * Neon Auth (managed Better Auth). The endpoint is a public URL, not a secret; set
 * VITE_NEON_AUTH_URL to point the app at a different Neon branch.
 */
const DEFAULT_NEON_AUTH_URL =
  'https://ep-morning-hat-ae6u57bw.neonauth.c-2.us-east-2.aws.neon.tech/neondb/auth';

export const NEON_AUTH_URL: string = import.meta.env.VITE_NEON_AUTH_URL || DEFAULT_NEON_AUTH_URL;

export const authClient = createAuthClient(NEON_AUTH_URL);

/** Bearer header (a short-lived JWT the API verifies), or {} when nobody is signed in. */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await authClient.getSession();
    const token = data?.session?.token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
