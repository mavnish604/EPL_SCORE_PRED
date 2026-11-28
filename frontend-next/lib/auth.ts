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
