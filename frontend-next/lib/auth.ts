import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

const NEON_AUTH_URL = (process.env.NEXT_PUBLIC_NEON_AUTH_URL ?? "").trim().replace(/\/+$/, "");

export const isAuthConfigured = Boolean(NEON_AUTH_URL);

export const authClient = NEON_AUTH_URL
  ? createAuthClient(NEON_AUTH_URL, {
      adapter: BetterAuthReactAdapter({
        fetchOptions: { credentials: "include" },
      }),
    })
  : null;

export const verifierParam = "neon_auth_session_verifier";

export function cleanCallbackURL(href: string) {
  const url = new URL(href);
  url.searchParams.delete(verifierParam);
  return url.href;
}

type SessionResult = Awaited<ReturnType<NonNullable<typeof authClient>["getSession"]>>;
let exchange: { verifier: string; promise: Promise<SessionResult> } | undefined;

export async function readAuthSession(force = false): Promise<SessionResult> {
  if (!authClient) throw new Error("Sign-in is unavailable.");
  const client = authClient;
  const read = () => client.getSession(force ? { fetchOptions: { headers: { "X-Force-Fetch": "true" } } } : undefined);
  const verifier = typeof window === "undefined" ? null : new URL(window.location.href).searchParams.get(verifierParam);
  if (!verifier) return read();
  if (exchange?.verifier === verifier) return exchange.promise;

  function cleanNavigation() {
    const url = new URL(window.location.href);
    const current = url.searchParams.get(verifierParam);
    if (current && current !== verifier) return;
    // Passing the SDK's history.state here bypasses the Next App Router update.
    // Sync the router even when Neon has already cleaned the address bar.
    window.history.replaceState(null, "", cleanCallbackURL(url.href));
  }

  async function consume() {
    try {
      const result = await read();
      if (result.error?.status !== 400) {
        if (!result.error) cleanNavigation();
        return result;
      }
    } catch (error) {
      if (!(error && typeof error === "object" && "status" in error && error.status === 400)) throw error;
    }
    // A spent verifier can remain in an old link while the session cookie is valid.
    cleanNavigation();
    return client.getSession({ fetchOptions: { headers: { "X-Force-Fetch": "true" } } });
  }
  const promise = consume().finally(() => {
    if (exchange?.verifier === verifier) exchange = undefined;
  });
  exchange = { verifier, promise };
  return promise;
}
