import { createBrowserClient } from "@supabase/ssr";

import { createAuthError, mapAuthProviderError } from "./errors";
import type {
  AuthResult,
  AuthService,
  AuthSession,
  SignInInput,
  SignUpInput,
} from "./types";

const wait = (milliseconds = 500) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const unavailable = async <T>(): Promise<AuthResult<T>> => ({
  ok: false,
  error: createAuthError("not_configured"),
});

const unconfiguredAuthService: AuthService = {
  signIn: () => unavailable<AuthSession>(),
  signUp: () => unavailable<{ verificationRequired: boolean }>(),
  signInWithGoogle: () => unavailable<undefined>(),
  requestPasswordReset: () => unavailable<undefined>(),
  updatePassword: () => unavailable<undefined>(),
  resendVerification: () => unavailable<undefined>(),
  signOut: () => unavailable<undefined>(),
  getSession: async () => ({ ok: true, data: null }),
};

function emailDrivenError(email: string) {
  const normalized = email.toLowerCase();
  if (normalized.includes("wrong")) return createAuthError("invalid_credentials");
  if (normalized.includes("unverified")) return createAuthError("email_unverified");
  if (normalized.includes("locked")) return createAuthError("rate_limited");
  if (normalized.includes("offline")) return createAuthError("service_unavailable");
  if (normalized.includes("existing")) return createAuthError("email_in_use");
  return undefined;
}

const mockAuthService: AuthService = {
  async signIn(input: SignInInput): Promise<AuthResult<AuthSession>> {
    await wait();
    const error = emailDrivenError(input.email);
    if (error) return { ok: false, error };
    return { ok: true, data: { user: { id: "development-user", email: input.email.trim() } } };
  },
  async signUp(input: SignUpInput) {
    await wait();
    const error = emailDrivenError(input.email);
    if (error?.code === "email_in_use") return { ok: false as const, error };
    return { ok: true as const, data: { verificationRequired: true } };
  },
  async signInWithGoogle() {
    await wait(300);
    return { ok: false as const, error: createAuthError("not_configured") };
  },
  async requestPasswordReset() {
    await wait();
    return { ok: true as const, data: undefined };
  },
  async updatePassword() {
    await wait();
    return { ok: true as const, data: undefined };
  },
  async resendVerification() {
    await wait(300);
    return { ok: true as const, data: undefined };
  },
  async signOut() {
    await wait(200);
    return { ok: true as const, data: undefined };
  },
  async getSession() {
    return { ok: true as const, data: null };
  },
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const hasPublicSupabaseConfig = Boolean(supabaseUrl && supabaseKey);
const explicitMockMode =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_AUTH_MODE === "mock";
const developmentFallback =
  process.env.NODE_ENV === "development" && !hasPublicSupabaseConfig;

function getBrowserClient() {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase public environment variables are missing.");
  }
  return createBrowserClient(supabaseUrl, supabaseKey);
}

function getRedirectUrl(path: string) {
  if (typeof window === "undefined") return path;
  return new URL(path, window.location.origin).toString();
}

function toSession(user: { id: string; email?: string; user_metadata?: Record<string, unknown> }): AuthSession {
  const firstName = user.user_metadata?.first_name;
  const lastName = user.user_metadata?.last_name;
  return {
    user: {
      id: user.id,
      email: user.email ?? "",
      ...(typeof firstName === "string" ? { firstName } : {}),
      ...(typeof lastName === "string" ? { lastName } : {}),
    },
  };
}

const supabaseAuthService: AuthService = {
  async signIn(input: SignInInput) {
    const { data, error } = await getBrowserClient().auth.signInWithPassword({
      email: input.email.trim(),
      password: input.password,
    });
    if (error) return { ok: false, error: mapAuthProviderError(error) };
    if (!data.user) return { ok: false, error: createAuthError("unknown") };
    return { ok: true, data: toSession(data.user) };
  },

  async signUp(input: SignUpInput) {
    const { data, error } = await getBrowserClient().auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        emailRedirectTo: getRedirectUrl("/auth/callback?next=/verify-email&state=verified"),
        data: {
          first_name: input.firstName.trim(),
          last_name: input.lastName.trim(),
          preferences: [...input.preferences],
        },
      },
    });
    if (error) return { ok: false, error: mapAuthProviderError(error) };
    return { ok: true, data: { verificationRequired: !data.session } };
  },

  async signInWithGoogle() {
    const { error } = await getBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: getRedirectUrl("/auth/callback") },
    });
    if (error) return { ok: false, error: mapAuthProviderError(error) };
    return { ok: true, data: undefined };
  },

  async requestPasswordReset(email: string) {
    const { error } = await getBrowserClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getRedirectUrl("/auth/callback?next=/reset-password"),
    });
    return error
      ? { ok: false, error: mapAuthProviderError(error) }
      : { ok: true, data: undefined };
  },

  async updatePassword(password: string) {
    const { error } = await getBrowserClient().auth.updateUser({ password });
    return error
      ? { ok: false, error: mapAuthProviderError(error) }
      : { ok: true, data: undefined };
  },

  async resendVerification(email: string) {
    const { error } = await getBrowserClient().auth.resend({
      type: "signup",
      email: email.trim(),
      options: {
        emailRedirectTo: getRedirectUrl("/auth/callback?next=/verify-email&state=verified"),
      },
    });
    return error
      ? { ok: false, error: mapAuthProviderError(error) }
      : { ok: true, data: undefined };
  },

  async signOut() {
    const { error } = await getBrowserClient().auth.signOut();
    return error
      ? { ok: false, error: mapAuthProviderError(error) }
      : { ok: true, data: undefined };
  },

  async getSession() {
    const { data, error } = await getBrowserClient().auth.getUser();
    if (error) {
      if (error.name === "AuthSessionMissingError") return { ok: true, data: null };
      return { ok: false, error: mapAuthProviderError(error) };
    }
    return { ok: true, data: data.user ? toSession(data.user) : null };
  },
};

export const authService: AuthService =
  explicitMockMode || developmentFallback
    ? mockAuthService
    : hasPublicSupabaseConfig
      ? supabaseAuthService
      : unconfiguredAuthService;

export const authRuntime = {
  mode: explicitMockMode || developmentFallback ? "mock" : hasPublicSupabaseConfig ? "supabase" : "unconfigured",
  supabaseConfigured: hasPublicSupabaseConfig,
} as const;
