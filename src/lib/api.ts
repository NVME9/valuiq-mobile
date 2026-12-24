import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";
import * as ImageManipulator from "expo-image-manipulator";
import { CONDITION_TO_DB } from "./condition";
import { GIT_COMMIT } from "./buildInfo.generated";

export const SUPABASE_URL = "https://tylrcmczbvcvxkbuwnhf.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR5bHJjbWN6YnZjdnhrYnV3bmhmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4OTMxMDgsImV4cCI6MjA5MDQ2OTEwOH0.RkllmmOBfdfhzC9s_3PyKrhFre9QpvzFVC-aY2xhsN4";
// RETAIL-SPINE (2026-09-09): was hardcoded to prod with no way for a device
// build to hit anything else, including a preview backend meant to
// validate a branch before merge. EXPO_PUBLIC_* vars are inlined into the
// JS bundle at build/bundle time (Expo/Metro convention) - unset (every
// existing build/channel, unchanged) still resolves to the exact same prod
// literal as before. Reversible in one line: delete/comment the
// EXPO_PUBLIC_API_BASE line wherever it's set (a local .env.local, or an
// EAS build profile's env block) and reload - no code change needed to
// flip back.
export const API_BASE = process.env.EXPO_PUBLIC_API_BASE || "https://www.getvaluiq.com";
// RETAIL-SPINE: a non-prod API_BASE (Vercel Preview) sits behind Vercel's
// SSO Deployment Protection - a bare fetch gets redirected to a login page
// instead of JSON. EXPO_PUBLIC_VERCEL_BYPASS carries the project's
// "Protection Bypass for Automation" secret for that case. Patching global
// fetch ONCE here (rather than touching this file's ~25 individual fetch
// call sites) and gating the header to requests actually targeting
// API_BASE keeps this inert on prod (both env vars unset there) and never
// leaks the secret to a different host (Supabase, etc). Reversible the
// same way as API_BASE above: unset the env var, no code change needed.
const VERCEL_BYPASS_SECRET = process.env.EXPO_PUBLIC_VERCEL_BYPASS;
if (VERCEL_BYPASS_SECRET) {
  const _rawFetch = global.fetch;
  global.fetch = ((input: RequestInfo, init?: RequestInit) => {
    const url = typeof input === "string" ? input : (input as Request)?.url;
    if (url && url.startsWith(API_BASE)) {
      init = { ...(init || {}), headers: { ...(init?.headers || {}), "x-vercel-protection-bypass": VERCEL_BYPASS_SECRET } };
    }
    return _rawFetch(input, init);
  }) as typeof fetch;
}
// Full Titan-suite access: paid Titan, founder Lifetime, or comped VIP.
export const hasTitanAccess = (plan: string): boolean => ["titan","lifetime","vip"].includes(plan);
export const hasProAccess = (plan: string): boolean => ["pro","titan","lifetime","vip"].includes(plan);


const SB = { "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY, "Content-Type": "application/json" };



export type Session = { access_token: string; refresh_token: string; user: { id: string; email: string } };

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ AUTH (direct REST ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â no SDK) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

// REMOTE FEATURE FLAGS (2026-12-08): tiny, no-auth, env-var-backed flags the
// app polls at launch (App.tsx's init()) - see deal-ai-pro's
// app/api/app-config/route.ts for the full reasoning. Fails to the
// all-off default on any network/parse error - a flag-check failure must
// never accidentally ENABLE something that was meant to stay gated.
export interface AppConfig { guestScanEnabled: boolean }
const APP_CONFIG_DEFAULT: AppConfig = { guestScanEnabled: false };
export async function getAppConfig(): Promise<AppConfig> {
  try {
    const r = await fetchWithTimeout(`${API_BASE}/api/app-config`, {}, DATA_FETCH_TIMEOUT_MS);
    if (!r.ok) return APP_CONFIG_DEFAULT;
    const data = await r.json();
    return { guestScanEnabled: data?.guestScanEnabled === true };
  } catch {
    return APP_CONFIG_DEFAULT;
  }
}
// GUEST MOBILE SCAN RESET (2026-12-08b): server side of App.tsx's "Reset
// guest-scan state" (dev) button - see deal-ai-pro's app/api/guest-scan-
// reset/route.ts for why this requires guestOverride:true unconditionally
// (not just GUEST_SCAN_ENABLED) and deletes only THIS device's row in
// guest_mobile_scans, letting the owner's own phone re-test the real
// (non-override) 1-free-scan gate from a clean state. Never throws - same
// best-effort reasoning every other fire-and-forget dev-only call in this
// file uses; a failed reset just means the next scan still shows
// "device_used" until retried.
export async function resetGuestScanServerState(): Promise<{ success: boolean; error?: string }> {
  try {
    const deviceId = await getDeviceId();
    const r = await fetch(`${API_BASE}/api/guest-scan-reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, guestOverride: true }),
    });
    const d = await r.json().catch(() => ({}));
    return { success: !!d?.success, error: d?.error };
  } catch {
    return { success: false, error: "Network error" };
  }
}

// Device management
const DEVICE_KEY = "@valuiq_device_id";
let _deviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (_deviceId) return _deviceId;
  try {
    const existing = await AsyncStorage.getItem(DEVICE_KEY);
    if (existing) { _deviceId = existing; return existing; }
    // Generate new device ID
    const id = "dev_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    await AsyncStorage.setItem(DEVICE_KEY, id);
    _deviceId = id;
    return id;
  } catch { return "dev_unknown"; }
}

export async function registerDevice(token: string): Promise<{ allowed: boolean; reason?: string }> {
  try {
    const deviceId = await getDeviceId();
    const r = await fetch(`${API_BASE}/api/usage?token=${token}&deviceId=${deviceId}&action=register`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
    const d = await r.json();
    return { allowed: d.allowed !== false, reason: d.reason };
  } catch { return { allowed: true }; }
}

export async function signIn(email: string, password: string): Promise<Session> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, { method:"POST", headers:SB, body:JSON.stringify({email,password}) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error_description || d.message || "Sign in failed");
  return d;
}
export async function signUp(email: string, password: string): Promise<Session> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/signup`, { method:"POST", headers:SB, body:JSON.stringify({email,password}) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error_description || d.message || "Sign up failed");
  if (!d.access_token) throw new Error("Check your email to confirm your account, then sign in.");
  return d;
}
export async function confirmPasswordReset(email: string, code: string, password: string): Promise<void> {
  const r = await fetch(`${API_BASE}/api/confirm-reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code, password }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Could not reset password. Check your code and try again.");
}
export async function resetPasswordForEmail(email: string): Promise<void> {
  // Use our web API which sends via Resend (instant) instead of Supabase's slow email
  const r = await fetch(`${API_BASE}/api/request-reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d.error || "Failed to send reset email. Please try again.");
  }
}

export async function sendMagicLink(email: string): Promise<void> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/otp`, { method:"POST", headers:SB, body:JSON.stringify({email,create_user:true}) });
  if (!r.ok) { const d = await r.json(); throw new Error(d.error_description || "Failed to send"); }
}
// Session restore must never hang the launch screen on a cold/slow backend -
// a short timeout here means App.tsx's init() always reaches setAppReady()
// quickly, falling back to "session expired" (re-login) rather than a black
// screen if Supabase doesn't answer in time.
//
// MEASURED BUG: Supabase refresh tokens are single-use/rotating - the OLD
// token is invalidated the instant a refresh succeeds and a NEW one is
// issued. App.tsx has two independent callers of this function with the
// SAME stored refresh_token (init()'s session-restore on launch, and the
// AppState "active" foreground-resume listener) - if both fire close
// together (exactly what an OTA update's reloadAsync() can trigger: the
// reload effectively re-launches the app, which can register as "active"
// around the same moment init() re-runs), whichever request reaches
// Supabase SECOND gets rejected as an already-consumed token, throwing
// "Session expired" and logging the user out - a routine update reload
// must never do that. Coalescing by token: a second caller with the SAME
// refresh_token while a request is already in flight gets the SAME promise
// instead of firing a duplicate request that can only lose the race.
let _refreshInFlight: { token: string; promise: Promise<Session> } | null = null;
// Thrown when the refresh attempt couldn't get a real verdict from Supabase
// at all - a timeout/abort, a plain network failure, or Supabase itself
// returning 5xx (Auth service unhealthy, as in the 2026-10-06 outage). None
// of these say anything about whether refresh_token is actually valid - only
// an explicit 4xx (invalid_grant/expired/revoked) does. App.tsx's init()
// relies on this distinction: a NetworkError must never clear a stored
// session or drop the user onto the sign-in screen - only a genuine
// rejection may.
export class SessionRestoreNetworkError extends Error {}

export async function refreshToken(refresh_token: string): Promise<Session> {
  if (_refreshInFlight && _refreshInFlight.token === refresh_token) {
    return _refreshInFlight.promise;
  }
  const promise = (async () => {
    let r: Response;
    try {
      r = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method:"POST", headers:SB, body:JSON.stringify({refresh_token}) });
    } catch (e: any) {
      throw new SessionRestoreNetworkError(e?.message || "Network error");
    }
    const d = await r.json().catch(() => ({}));
    console.log("[DIAG refreshToken] status=" + r.status + " ok=" + r.ok + " resp=" + JSON.stringify(d).slice(0,300));
    if (!r.ok) {
      // Only a 4xx is Supabase actually telling us the token is bad - a 5xx
      // (or anything else) means the Auth service itself is unhealthy, which
      // is a server problem, not a verdict on this refresh_token.
      if (r.status >= 400 && r.status < 500) throw new Error("Session expired");
      throw new SessionRestoreNetworkError(`Supabase auth returned ${r.status}`);
    }
    return d;
  })();
  _refreshInFlight = { token: refresh_token, promise };
  try {
    return await promise;
  } finally {
    if (_refreshInFlight?.promise === promise) _refreshInFlight = null;
  }
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ SESSION ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
const KEY = "viq_session_v2";
export async function saveSession(s: Session): Promise<void> { await AsyncStorage.setItem(KEY, JSON.stringify(s)); }
export async function loadSession(): Promise<Session | null> {
  try { const raw = await AsyncStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export async function refreshSessionWithToken(refreshToken: string): Promise<Session | null> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: SB,
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d.access_token) return null;
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token || refreshToken,
      user: d.user,
    };
  } catch { return null; }
}

export async function clearSession(): Promise<void> { await AsyncStorage.removeItem(KEY); }

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ VALUIQ API ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
export async function getPlan(token: string): Promise<string | null> {
  const key = `get-plan:${stableIdFromToken(token)}`;
  try {
    const d = await dedupedCall("getPlan", key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/get-plan?token=${token}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    });
    return d?.plan || "free";
  } catch {
    return null;
  }
}
export async function getScanCount(token: string): Promise<number> {
  const key = `get-scan-count:${stableIdFromToken(token)}`;
  try {
    const d = await dedupedCall("getScanCount", key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/scan-count?token=${token}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    });
    return d?.count ?? 0;
  } catch {
    return 0;
  }
}
export async function updateThriftItem(token: string, payload: any): Promise<any> {
  const r = await fetch(`${API_BASE}/api/thrift-run?token=${token}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  return r.json();
}
// status is surfaced alongside whatever JSON the server returns (2026-10-11)
// specifically so the caller can tell a real 403 (owner/admin/seed
// protection - app/api/delete-account/route.ts) apart from every other
// failure shape and show a distinct, accurate message instead of a generic
// "please try again."
//
// confirm: "DELETE" (2026-10-11b) - the server will soon start rejecting
// any deletion request that doesn't carry this exact literal, so it's sent
// unconditionally here. Harmless to send before that lands; this function
// has exactly one caller in the app - ProfileScreen.tsx's
// handleConfirmDelete(), itself only ever invoked by DeleteAccountModal's
// fireDelete() after its 2-second press-and-hold completes - so this is
// never on a path a stray tap can reach.
export async function deleteAccount(token: string): Promise<{ success: boolean; error?: string; status?: number; warning?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/delete-account`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userToken: token, confirm: "DELETE" }),
    });
    const d = await r.json().catch(() => ({}));
    return { ...d, status: r.status };
  } catch {
    return { success: false, error: "Network error" };
  }
}
// INVITE-FRIENDS PROGRAM (2026-12-01) — a distinct system from the creator
// partner program above (different tables/codes server-side, see deal-ai-
// pro's lib/referrals.ts). getInviteInfo lazily creates this user's own
// code and returns it + their invite link + how many friends they've
// brought in; submitInviteCode attaches a FRIEND's code to this (newly
// signed-up) account once. Neither ever throws - both callers (Profile
// screen's invite card) show a graceful fallback/message instead.
export async function getInviteInfo(token: string): Promise<{ success: boolean; code?: string; link?: string; referredCount?: number; rewardedCount?: number; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/invite/code?token=${encodeURIComponent(token)}`);
    const d = await r.json().catch(() => ({}));
    return d;
  } catch {
    return { success: false, error: "Network error" };
  }
}
export async function submitInviteCode(token: string, code: string): Promise<{ success: boolean; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/invite/attribute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code }),
    });
    const d = await r.json().catch(() => ({}));
    return { success: !!d?.success, error: d?.error };
  } catch {
    return { success: false, error: "Network error" };
  }
}
// GIVEAWAY REDEEM CODE (2026-12-24): POST /api/redeem-code — see deal-ai-
// pro's app/api/redeem-code/route.ts. Opposite shape from the creator
// partner program below: THIS code's redeemer is the one who gets free
// lifetime Pro (up to 100 redemptions total, enforced server-side). Tried
// FIRST in ReferralCodeEntry.submit(), before the creator-code path, so
// the one "have a code?" field in the app handles both without new UI.
export async function redeemGiftCode(token: string, code: string): Promise<{ success: boolean; error?: string; plan?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/redeem-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code }),
    });
    const d = await r.json().catch(() => ({}));
    return { success: !!d?.success, error: d?.error, plan: d?.plan };
  } catch {
    return { success: false, error: "Network error" };
  }
}
// CREATOR PARTNER PROGRAM (2026-11-09): POST /api/referral — see
// deal-ai-pro's app/api/referral/route.ts for the full rule set (approved
// codes only, self-referral rejected, never overwrites an existing
// attribution). Never throws - a failed submit must never break signup or
// the Profile screen around it; the caller shows whatever message comes
// back (or the network-error fallback) and moves on either way.
export async function submitReferralCode(token: string, code: string): Promise<{ success: boolean; error?: string; code?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/referral`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code, source: "app_code" }),
    });
    const d = await r.json().catch(() => ({}));
    return { success: !!d?.success, error: d?.error, code: d?.code };
  } catch {
    return { success: false, error: "Network error" };
  }
}
// UNGATED CREATOR ATTRIBUTION (2026-12-05): POST /api/creator-referral —
// see deal-ai-pro's app/api/creator-referral/route.ts. Unlike
// submitReferralCode above, there's no partner approval to fail - any
// handle gets recorded (or silently no-ops server-side). ReferralCodeEntry
// calls this as a fallback when submitReferralCode doesn't succeed, so a
// typed-in creator handle that isn't an approved partner code still gets
// attributed instead of just erroring out. Never throws, same reasoning as
// every other fire-and-forget attribution call in this file.
export async function submitCreatorReferral(token: string, ref: string): Promise<{ success: boolean; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/creator-referral`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ref }),
    });
    const d = await r.json().catch(() => ({}));
    return { success: !!d?.success, error: d?.error };
  } catch {
    return { success: false, error: "Network error" };
  }
}
export async function updateScan(token: string, id: string, updates: any): Promise<any> {
  const r = await fetch(`${API_BASE}/api/scan-history?token=${token}&id=${id}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(updates),
  });
  return r.json();
}
export async function rerunScan(token: string, opts: {
  // CONDITION FIX (2026-10-25, AUDIT-PROVEN BUG - scan priced against used
  // sales with five matching NEW sales in range): opts.condition is now a
  // CONDITION_OPTIONS chip VALUE ("new-in-box"/"new-no-tags"/"used-good"/
  // "used-heavy" - see lib/condition.ts), not a `scans.condition` DB
  // string. Previously this function only ever sent the DB string
  // (confirmedItem.condition - lens/route.ts's own comments call this the
  // old COSMETIC field, never wired to pricing) and never sent
  // conditionAssessment at all - the ONE field actually wired to the
  // new-vs-used sales filter (see scanBarcodeFast below, which already
  // sends both). A rerun of a "New" item with no conditionAssessment at
  // all left the server to default the sales filter to used, exactly the
  // measured bug. Both fields are now derived from the SAME chip value
  // below, so they can never disagree again.
  itemName: string; brand?: string; category?: string; condition?: string; buyPrice?: number;
  extraDescription?: string; newPhotosBase64?: string[];
}): Promise<any> {
  // storedResale REMOVED (2026-09-14 - 2026-10-24, HISTORY RERUN FIX #2):
  // this used to pin the server's sellPrice to the scan-being-edited's OLD
  // final value instead of re-deriving it through resolvePriceBasis -
  // AUDIT-PROVEN BUG (scan ddf17d11-5c53-42aa-bcb3-f6098943f099, a NECA
  // figure): the pin skipped the server's shipping estimate entirely
  // (silently -> $0) and swapped the scan's real price tier for a
  // hardcoded "already confirmed" read of the full un-discounted price, so
  // a rerun of the SAME $57 resale went from PASS/$14 max-buy to BUY/$38
  // max-buy with no edit at all. A rerun now always calls this exact same
  // endpoint a fresh scan would, with no stale-resale escape hatch - see
  // ScanConfirmScreen.tsx's confirmAndRerun for the "nothing actually
  // changed" check that skips calling this at all instead.
  const body: any = {
    userToken: token,
    textInput: `${opts.brand ? opts.brand + " " : ""}${opts.itemName}`,
    extraDescription: opts.extraDescription || undefined,
    buyPrice: opts.buyPrice || 0,
    confirmedIdentification: true,
    isReanalyze: true,
    confirmedItem: {
      itemName: opts.itemName,
      brand: opts.brand || "Unknown",
      category: opts.category || "Other",
      // Both derived from the same chip value - see this function's own
      // comment above for why sending only `condition` (the cosmetic DB
      // string) was the bug.
      condition: (opts.condition && CONDITION_TO_DB[opts.condition]) || "Good",
      conditionAssessment: opts.condition || "used-good",
      size: null,
    },
  };
  const hasNewPhotos = !!opts.newPhotosBase64 && opts.newPhotosBase64.length > 0;
  if (hasNewPhotos) {
    body.images = opts.newPhotosBase64!.map(b => b.startsWith("data:") ? b : `data:image/jpeg;base64,${b}`);
  }
  const r = await fetch(`${API_BASE}/api/lens`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}
// SCAN RETRY (2026-11-12, store-aisle weak-signal fix; TIMEOUT/CRASH FIX
// 2026-11-14): a typed error for every way a /api/lens request can fail,
// carrying enough metadata (stage, HTTP status, elapsed ms, requestId) for
// ScannerScreen.tsx to decide whether to silently auto-retry and for the
// owner-only on-screen diagnostic line to show exactly what happened.
// "timeout" is now its OWN stage, split out from "network" - a timeout
// means the client gave up waiting, not that the request failed before any
// response; the server may well have finished (and saved the scan) right
// after the client stopped listening, so retrying it would double-count
// toward the monthly scan cap. "network" is now reserved for a connection
// that failed before any response at all (offline, DNS, connection
// refused) - genuinely safe to retry, since the server never got far enough
// to do anything the retry could double up on.
export class ScanRequestError extends Error {
  stage: "network" | "timeout" | "http" | "parse" | "api";
  status: number | null;
  elapsedMs: number;
  requestId: string | null;
  constructor(message: string, opts: { name?: string; stage: "network" | "timeout" | "http" | "parse" | "api"; status?: number | null; elapsedMs: number; requestId?: string | null }) {
    super(message);
    this.name = opts.name || "ScanRequestError";
    this.stage = opts.stage;
    this.status = opts.status ?? null;
    this.elapsedMs = opts.elapsedMs;
    this.requestId = opts.requestId ?? null;
  }
}
// TIMEOUT FIX (2026-11-14, MEASURED: real scans taking 13-18s - well under
// the OLD 30s client timeout - were showing failure cards anyway, while the
// server itself finished and saved every one of them successfully; route
// maxDuration is 60s server-side). 55s leaves real headroom under that
// server limit while still being long enough that a genuinely slow-but-
// working request (cold start + Vision + Claude + pricing, all
// sequential) isn't mistaken for a hang.
const SCAN_FETCH_TIMEOUT_MS = 55000;
// Shared by scanImage/scanBarcodeFast/scanThriftRunItem - every /api/lens
// caller that feeds a result the user is actually waiting on. Every other
// /api/lens-adjacent caller (rerunScan, scanBarcode, refineScan) keeps its
// own plain fetch - unchanged, out of scope for this fix.
async function postScanRequest(url: string, body: any): Promise<any> {
  const t0 = Date.now();
  let r: Response;
  try {
    r = await fetchWithTimeout(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }, SCAN_FETCH_TIMEOUT_MS);
  } catch (e: any) {
    const elapsedMs = Date.now() - t0;
    if (e?.name === "AbortError") {
      throw new ScanRequestError("Request timed out.", { name: "TimeoutError", stage: "timeout", elapsedMs });
    }
    throw new ScanRequestError(e?.message || "Network error.", { name: e?.name || "NetworkError", stage: "network", elapsedMs });
  }
  const elapsedMs = Date.now() - t0;
  const requestId = r.headers.get("x-vercel-id") || r.headers.get("x-request-id") || null;
  let data: any;
  try {
    data = await r.json();
  } catch (e: any) {
    throw new ScanRequestError("Couldn't read the server's response.", { name: "ParseError", stage: "parse", status: r.status, elapsedMs, requestId });
  }
  if (!r.ok) {
    throw new ScanRequestError(data?.error || `Request failed (${r.status}).`, { name: "HTTPError", stage: "http", status: r.status, elapsedMs, requestId: data?.requestId || requestId });
  }
  data.__meta = { status: r.status, elapsedMs, requestId: data?.requestId || requestId };
  return data;
}
// REAL UPLOAD TIMING (2026-11-14, honest-scan-progress items 1/3): plain
// fetch (postScanRequest above) gives one elapsedMs covering upload AND
// server processing lumped together - there's no way to tell "the network
// is slow" apart from "the server is slow" from that alone, which is
// exactly the ambiguity that let the loading screen's "Uploading your
// photos" step stay a pure timer (StagedProgress.tsx) instead of ending on
// a real signal. XMLHttpRequest's upload.onprogress is the one RN-exposed
// event for "the request body has actually left the device" - loaded>=
// total on THAT event (or, if it never fires reliably on a given network
// stack, xhr.onload itself as a fallback) marks the real end of the
// upload; everything after it up to onload is server time. onUploadDone
// fires at most once, the instant that's known, so the caller can flip its
// progress UI off a real event instead of a guess.
function postScanRequestXHR(url: string, body: any, onUploadDone?: () => void): Promise<any> {
  const payload = JSON.stringify(body);
  const bytes = payload.length;
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    let uploadDoneAt: number | null = null;
    let settled = false;
    const markUploadDone = () => {
      if (uploadDoneAt != null) return;
      uploadDoneAt = Date.now();
      try { onUploadDone && onUploadDone(); } catch {}
    };
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.timeout = SCAN_FETCH_TIMEOUT_MS;
    xhr.upload.onprogress = (e: any) => {
      if (e && e.total > 0 && e.loaded >= e.total) markUploadDone();
    };
    xhr.onload = () => {
      if (settled) return;
      settled = true;
      markUploadDone();
      const elapsedMs = Date.now() - t0;
      const uploadMs = Math.min(elapsedMs, Math.max(0, (uploadDoneAt as number) - t0));
      const serverMs = Math.max(0, elapsedMs - uploadMs);
      const requestId = xhr.getResponseHeader("x-vercel-id") || xhr.getResponseHeader("x-request-id") || null;
      let data: any;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        reject(new ScanRequestError("Couldn't read the server's response.", { name: "ParseError", stage: "parse", status: xhr.status, elapsedMs, requestId }));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ScanRequestError(data?.error || `Request failed (${xhr.status}).`, { name: "HTTPError", stage: "http", status: xhr.status, elapsedMs, requestId: data?.requestId || requestId }));
        return;
      }
      data.__meta = { status: xhr.status, elapsedMs, requestId: data?.requestId || requestId, uploadMs, serverMs, bytes };
      resolve(data);
    };
    xhr.ontimeout = () => {
      if (settled) return;
      settled = true;
      reject(new ScanRequestError("Request timed out.", { name: "TimeoutError", stage: "timeout", elapsedMs: Date.now() - t0 }));
    };
    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      reject(new ScanRequestError("Network error.", { name: "NetworkError", stage: "network", elapsedMs: Date.now() - t0 }));
    };
    try {
      xhr.send(payload);
    } catch (e: any) {
      if (!settled) {
        settled = true;
        reject(new ScanRequestError(e?.message || "Network error.", { name: "NetworkError", stage: "network", elapsedMs: Date.now() - t0 }));
      }
    }
  });
}
export async function scanImage(token: string, photos: string[], description?: string, buyPrice?: number, clientCompressMs?: number, onUploadDone?: () => void, guestOverride?: boolean): Promise<any> {
  // CLIENT TIMING INSTRUMENTATION (2026-09-11): _t0 marks entry to this
  // function (photos are already captured+compressed by now - see
  // ScannerScreen.tsx's compressMsTotalRef for that cost); clientPrepMs
  // below covers what was previously invisible: the thumbnail generation
  // and JSON.stringify of a base64 body that can run several hundred KB.
  // Both this and clientCompressMs ride in the request body so the
  // server's [lens timing] log can show real client-side seconds instead
  // of the estimates the identifyMs/upload latency investigation had to
  // fall back on.
  const _t0 = Date.now();
  const body: any = {
    userToken: token,
    // lens/route.ts now sends ALL captured photos into ONE identify call -
    // a user deliberately takes extra photos (e.g. a close-up of the brand
    // tag) to help identification, and only uploading photos[0] was why
    // that close-up never reached the model. Each photo is already
    // compressed (see compressPhoto in lib/image.ts) before it ever reaches
    // this array, so the full set stays a reasonable payload.
    images: photos.map(b => `data:image/jpeg;base64,${b}`),
    textInput: description || "",
    buyPrice: buyPrice || 0,
    // Surfaces _debug.timing (per-stage ms) on every scan - the on-screen
    // DEBUG readout reads this. Cheap (a few extra JSON fields), always on.
    debug: true,
    clientCompressMs: clientCompressMs ?? null,
  };
  // GUEST MOBILE SCAN (2026-12-08): a guest has no userToken (App.tsx passes
  // token="") - deal-ai-pro's app/api/lens identifies this as anonymous
  // either way (requiresAnonymousScanGate), but its WEB cookie gate
  // (lib/anonScanGate.ts) falsely blocks every guest attempt after the
  // first on this app: RN's native networking persists/resends that
  // cookie regardless of fetch options, so a guest's second-ever session
  // on the same phone gets rejected as "already used" with no result. See
  // deal-ai-pro's lib/guestMobileScanGate.ts for the deviceId-based gate
  // this app now uses instead. guestOverride mirrors the owner's local
  // "Force guest-scan flow (dev)" toggle so Nate's own device can test
  // this path while GUEST_SCAN_ENABLED stays off for everyone else.
  if (!token) {
    body.deviceId = await getDeviceId();
    body.guestOverride = !!guestOverride;
  }
  try {
    const t = await ImageManipulator.manipulateAsync(
      `data:image/jpeg;base64,${photos[0]}`,
      [{ resize: { width: 200 } }],
      { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    if (t.base64) body.thumb = `data:image/jpeg;base64,${t.base64}`;
  } catch {}
  body.clientPrepMs = Date.now() - _t0;
  const data = await postScanRequestXHR(`${API_BASE}/api/lens`, body, onUploadDone);
  if (data.__meta) data.__meta.prepareMs = body.clientPrepMs;
  return data;
}
// TWO-STAGE SCAN RENDER (2026-09-11): the background "stage 2" call - see
// app/api/lens/refine/route.ts's header comment for the full design. Fired
// fire-and-forget by ScannerScreen.tsx ONLY when the scan response's own
// needsRefine flag said to (moat didn't confirm the price AND the item is
// worth >$50) - callers must check that flag themselves, this function
// doesn't gate anything. Resends the same photos scanImage() already sent
// (no server-side image cache - see the plan this was built from) since
// they're already sitting in ScannerScreen's own state at this point in the
// flow. Never throws: a network failure here must be silently swallowed by
// the caller exactly like a timeout/no-op response - stage 1 already stands
// as a complete result either way.
export async function refineScan(token: string, scanId: string, photos: string[], description: string | undefined, buyPrice: number, plan: string): Promise<any> {
  const r = await fetch(`${API_BASE}/api/lens/refine`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scanId,
      userToken: token,
      images: photos.map(b => `data:image/jpeg;base64,${b}`),
      textInput: description || "",
      buyPrice: buyPrice || 0,
      plan,
    }),
  });
  return r.json();
}
export async function scanBarcode(token: string, upc: string): Promise<any> {
  const r = await fetch(`${API_BASE}/api/lens`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({userToken:token, upc}) });
  return r.json();
}
// BARCODE FAST PATH (2026-10-08): the SPEED fix - ScannerScreen's barcode
// mode calls lookupUpcFast() FIRST (a narrow, fast /api/upc-lookup call,
// target <1s) to get the product identity, then THIS with that already-
// resolved identity via confirmedIdentification - server-side this skips
// BOTH AI vision identify (same as the old scanBarcode()) AND a second,
// slower lookupUPC() round trip (unlike the old scanBarcode(), which only
// ever sent the raw upc and made /api/lens do that lookup itself, measured
// at 6.2s for "identify" alone). Runs the real price-basis hierarchy (see
// deal-ai-pro's lib/priceBasis.ts) exactly like a photo scan, with gtin
// feeding the exact-item eBay tier's GTIN-first search and the canonical
// product key - see that file's header for "one item, one answer."
export async function scanBarcodeFast(token: string, upc: string, product: { itemName: string; brand: string; category: string; itemType?: string | null }): Promise<any> {
  return postScanRequest(`${API_BASE}/api/lens`, {
    userToken: token,
    confirmedIdentification: true,
    confirmedItem: {
      itemName: product.itemName, brand: product.brand, category: product.category,
      itemType: product.itemType || null, gtin: upc,
      condition: "New", conditionAssessment: "new-in-box",
    },
  });
}
// SAMPLE SCAN (first-scan onboarding, 2026-11-30): "Try a Sample" on the
// first-run scanner - one tap through the real confirmedIdentification
// pricing path (no photo, no camera permission needed) for a fixed item
// VERIFIED server-side to clear the item_moat tier (deal-ai-pro's
// lib/profitOracle.ts queryOracleMoat: 63 condition-matched agreeing sold
// records for "Coach purse"/Handbags as of 2026-11-30 - confirmedByMoat:true,
// not a live eBay exact-item or segment fallback). buyPrice is a plausible
// thrift-store price for this item (the real sold range is ~$11-$95), not
// zero - a $0 buy price would make "profit after fees" read as the full
// sale price, which misrepresents what a real flip looks like. Server-side
// isSample:true (app/api/lens/route.ts) means this never decrements the
// scan cap, never writes a `scans` row, and is excluded from every metric
// that already filters is_test.
export async function runSampleScan(token: string): Promise<any> {
  return postScanRequest(`${API_BASE}/api/lens`, {
    userToken: token,
    isSample: true,
    confirmedIdentification: true,
    buyPrice: 10,
    confirmedItem: {
      itemName: "Coach purse", brand: "Coach", category: "Handbags",
      itemType: "purse", condition: "Good", conditionAssessment: "used-good",
    },
  });
}
// SCAN TIMEOUT FIX (2026-11-14): ThriftRunScreen.tsx used to fire its own
// bare fetch() straight at /api/lens - no AbortController, no timeout at
// all (would hang indefinitely on a dropped connection), and no structured
// error for the auto-retry/owner-diagnostic machinery scanImage/
// scanBarcodeFast already had. Same request shape that bare fetch sent
// (isThriftRun:true, a single already-compressed photo), now through the
// same postScanRequest() every other scan call uses - same 55s timeout,
// same ScanRequestError shape.
export async function scanThriftRunItem(token: string, base64: string): Promise<any> {
  return postScanRequest(`${API_BASE}/api/lens`, {
    userToken: token, images: [`data:image/jpeg;base64,${base64}`], isThriftRun: true,
  });
}
// SPIKE (2026-10-07): the "M listed now" half of sell-through for the
// eBay-sold-webview debug screen - owner-gated server-side (see
// deal-ai-pro's app/api/ebay-active-count/route.ts) via a real user JWT,
// not a shared secret, since this call originates from the app bundle.
export async function getEbayActiveCount(token: string, opts: { upc?: string; query?: string }): Promise<{ success: boolean; count?: number; source?: string; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/ebay-active-count`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userToken: token, upc: opts.upc, query: opts.query }),
    });
    return await r.json();
  } catch {
    return { success: false, error: "Network error" };
  }
}
// FAST UPC->product lookup (originally a 2026-10-07 owner-only debug-screen
// spike, promoted 2026-10-08 to the real barcode scan mode's identify
// step - see scanBarcodeFast above). Does ONLY lookupUPC() server-side (see
// deal-ai-pro's app/api/upc-lookup/route.ts), skipping the full /api/lens
// pricing-oracle/scan-save pipeline a real scan needs but an identity
// lookup doesn't. category/itemType feed scanBarcodeFast's confirmedItem;
// retailPrice is a plain retail FACT (never a sale price, never fed into
// any pricing - see lookupUPC's own header) shown as "Retail $X" only.
export async function lookupUpcFast(token: string, upc: string): Promise<{ success: boolean; itemName?: string; brand?: string; category?: string; itemType?: string | null; listingTitle?: string; gtin?: string; retailPrice?: number | null; upcSource?: string; ms?: number; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/upc-lookup`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userToken: token, upc }),
    });
    return await r.json();
  } catch {
    return { success: false, error: "Network error" };
  }
}
// SPIKE (2026-10-07): uploads the raw HTML a debug fetch received so the
// owner can inspect it server-side (see deal-ai-pro's app/api/debug-
// capture/route.ts + supabase/migrations/add_debug_html_captures.sql) -
// a 200/not-blocked/~43KB response with 0 parsed listings needs the real
// bytes to diagnose, not just the parsed-side summary this screen already
// shows.
export async function sendDebugCapture(token: string, payload: {
  label: string; url: string; userAgent: string; httpStatus: number; bytes: number; isBlockedPage: boolean; html: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/debug-capture`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userToken: token, ...payload }),
    });
    return await r.json();
  } catch {
    return { success: false, error: "Network error" };
  }
}
export async function analyzeSales(token: string, csvText: string, targetProfit?: number): Promise<any> {
  let r: Response;
  try {
    r = await fetch(`${API_BASE}/api/analyze-sales`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userToken: token, csvText, targetProfit }),
    });
  } catch {
    return { success: false, error: "Network error. Check your connection and try again." };
  }
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, error: r.status === 504 || r.status === 502 ? "Analysis timed out. Try a smaller file." : "Analysis failed. Try again." };
  }
}
export async function priceBattle(token: string, itemName: string, brand: string, category: string, condition: string, buyPrice: number): Promise<any> {
  const r = await fetch(`${API_BASE}/api/price-battle`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({userToken:token, itemName, brand, category, condition, buyPrice}) });
  return r.json();
}
export async function analyzeSpecialty(token: string, category: string, fields: Record<string,string>, photos?: string[], buyPrice?: number, debug?: boolean): Promise<any> {
  // Resize each photo to keep the request small + fast (avoids vision timeout)
  const images: string[] = [];
  for (const p of (photos || [])) {
    const raw = p.startsWith("data:") ? p : `data:image/jpeg;base64,${p}`;
    try {
      const t = await ImageManipulator.manipulateAsync(raw, [{ resize: { width: 1024 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      images.push(`data:image/jpeg;base64,${t.base64}`);
    } catch { images.push(raw); }
  }
  // Small thumb for history/My Flips - same pattern as scanImage()'s `thumb`,
  // otherwise a specialty appraisal never gets a photo saved anywhere.
  let thumb: string | undefined;
  if (photos && photos[0]) {
    try {
      const raw = photos[0].startsWith("data:") ? photos[0] : `data:image/jpeg;base64,${photos[0]}`;
      const t = await ImageManipulator.manipulateAsync(raw, [{ resize: { width: 200 } }], { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      if (t.base64) thumb = `data:image/jpeg;base64,${t.base64}`;
    } catch {}
  }
  let r: Response;
  try {
    r = await fetch(`${API_BASE}/api/specialty`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({userToken:token, category, fields, photos: images, thumb, buyPrice: buyPrice || 0, debug: !!debug}) });
  } catch {
    return { success: false, error: "Network error. Check your connection and try again." };
  }
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    return { success: false, error: r.status === 504 || r.status === 502 ? "Analysis timed out. Try fewer photos or add details by text." : "Analysis failed. Try again." };
  }
}
export async function analyzeManifest(token: string, text: string, imageBase64?: string): Promise<any> {
  const r = await fetch(`${API_BASE}/api/manifest`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({userToken:token, manifest:text, imageData:imageBase64 ? `data:image/jpeg;base64,${imageBase64}` : undefined}) });
  return r.json();
}
export async function analyzeDeathPile(token: string, item: string, photoBase64?: string): Promise<any> {
  const r = await fetch(`${API_BASE}/api/deathpile`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({userToken:token, item, photo:photoBase64 ? `data:image/jpeg;base64,${photoBase64}` : undefined}) });
  return r.json();
}
export interface CommunityFlip {
  // Only present on real user-submitted wins - the "report this post"
  // target. Seed/mined rows have no id: not a moderatable post, just a
  // real sold-price fact.
  id?: string;
  item_name: string; brand: string | null; profit: number;
  // Only populated for seed/mined rows - real user submissions
  // (community_wins) don't store a buy/sell pair, only the profit.
  buy_price: number | null; sell_price: number | null;
  days_to_sale: number | null; platform: string | null;
  username: string; created_at: string;
}
// THE single anonymized real-flips source - dashboard ticker, community
// feed, and leaderboard tab all read from this one function/endpoint, so
// there's exactly one place fake data could sneak back in. Every row is
// anonymized server-side (see deal-ai-pro's /api/community-flips):
// username is always a generic "A reseller", never a real name, whether
// the row is scraped/seed data or a real user's own submitted win.
// OUTAGE FIX (2026-10-07): was 20000 - under the 60s floor. The endpoint
// deliberately serves a random window of the mined pool so a revisit sees
// genuine variety (see its own comment in deal-ai-pro/app/api/community-
// flips/route.ts); that variety now refreshes every 60s instead of 20s -
// an acceptable tradeoff against hammering a degraded backend on every
// tab switch, which is the higher-priority failure mode right now. This
// just absorbs the common case of Dashboard/Community mounting and
// unmounting again within the window (no persistent tab navigator - see
// the profile cache comment above), not repeat visits minutes apart.
// Public data, no token, so one cache entry per limit.
const COMMUNITY_FLIPS_TTL = 60000;
export async function getCommunityFlips(limit = 20): Promise<CommunityFlip[]> {
  const key = `community-flips:${limit}`;
  const cached = cacheGet<CommunityFlip[]>(key, COMMUNITY_FLIPS_TTL);
  if (cached) return cached;
  try {
    const flips = await dedupedCall("getCommunityFlips", key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/community-flips?limit=${limit}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      return d?.success && Array.isArray(d.flips) ? d.flips : [];
    });
    cacheSet(key, flips);
    return flips;
  } catch {
    // Same stale-over-empty rule as getScanHistory/getProfileData: a timed-
    // out ticker must never flash empty when it already had real flips a
    // moment ago - only a cold cache (nothing fetched yet this session)
    // falls through to [].
    const stale = _cache.get(key);
    return stale ? (stale.data as CommunityFlip[]) : [];
  }
}
// Synchronous cache peek - lets Dashboard/Community paint their ticker/feed
// instantly on mount, before deciding whether they even need to call
// getCommunityFlips at all. Mirrors peekProfileData/peekScanHistory.
export function peekCommunityFlips(limit = 20): CommunityFlip[] | undefined {
  return _cache.get(`community-flips:${limit}`)?.data as CommunityFlip[] | undefined;
}

export interface DemoFlip {
  itemName: string; brand: string | null; category: string;
  buyPrice: number; sellPrice: number; profit: number; daysToSale: number;
  platform: string | null;
}
// One real, resolved sold outcome from the community/moat pool (seed
// account's mined "what sold" data - never a real user's private flip) -
// powers the empty-Wins "here's what your wins will look like" demo card.
export async function getDemoFlip(): Promise<DemoFlip | null> {
  try {
    const r = await fetch(`${API_BASE}/api/moat-demo-flip`);
    const d = await r.json();
    return d?.success && d.flip ? d.flip as DemoFlip : null;
  } catch { return null; }
}

// ---- tiny in-memory response cache ----
// Dashboard/History/Profile each get fully unmounted and remounted on every
// tab switch (no persistent tab navigator in this app), which used to mean
// every single visit re-hit /api/profile from scratch even seconds after
// the last visit - the main source of Wins/Profile feeling slow. A short
// TTL here lets a revisit within the window paint instantly from cache
// with zero network, while a visit after the window still gets a real
// refresh (see PROFILE_TTL below).
const _cache = new Map<string, { data: any; ts: number }>();
function cacheGet<T>(key: string, ttlMs: number): T | undefined {
  const hit = _cache.get(key);
  if (!hit || Date.now() - hit.ts > ttlMs) return undefined;
  return hit.data as T;
}
function cacheSet(key: string, data: any) { _cache.set(key, { data, ts: Date.now() }); }

// ── CALL LOG + IN-FLIGHT DEDUP (2026-10-07 outage hardening) ──────────────
// OUTAGE: Supabase went unhealthy whenever the app was used. Part of the
// measured cause (see deal-ai-pro's matching fix) was duplicate requests -
// logs showed the same 5000-row /api/profile query fired 2x within
// seconds. A short cache TTL alone doesn't catch this: Wins' getWinsSummary
// and Profile's own load() both call getProfileData, and if a user
// switches tabs fast enough that the FIRST call hasn't resolved yet (so
// nothing is cached yet for the second caller to find), both fire their
// own independent request. dedupedCall fixes that directly: a second
// caller arriving while a request for the same key is still in flight gets
// the exact same promise, never a duplicate network call.
//
// This also backs the owner-only debug readout on Wins/Feed/Profile
// (getCallLog) - name, status/error, ms, and whether a call was served by
// dedup instead of firing its own request.
// retries is always 0 today - none of the six functions this backs retry
// internally anymore (see App.tsx's loadUserData header comment on the
// getPlan retry this incident removed). Kept as a real field, not omitted,
// so the owner-only panel can show "0 retries" as a direct, visible
// confirmation that the fix held, rather than silently dropping the signal.
export type CallLogEntry = { name: string; status: string; ms: number; deduped: boolean; retries: number; at: number };
const CALL_LOG_MAX = 40;
const _callLog: CallLogEntry[] = [];
function recordCall(entry: CallLogEntry) {
  _callLog.unshift(entry);
  if (_callLog.length > CALL_LOG_MAX) _callLog.length = CALL_LOG_MAX;
}
// Most recent first. Owner-only debug panels read this directly - nothing
// here is gated server-side, so the UI itself must only render it for
// OWNER_EMAILS (same pattern ProfileScreen.tsx already uses).
export function getCallLog(): CallLogEntry[] { return _callLog.slice(); }

const _inFlight = new Map<string, Promise<any>>();
async function dedupedCall<T>(logName: string, key: string, fn: () => Promise<T>): Promise<T> {
  const existing = _inFlight.get(key);
  if (existing) {
    recordCall({ name: logName, status: "deduped (already in flight)", ms: 0, deduped: true, retries: 0, at: Date.now() });
    return existing as Promise<T>;
  }
  const t0 = Date.now();
  const p = (async () => {
    try {
      const result = await fn();
      recordCall({ name: logName, status: "ok", ms: Date.now() - t0, deduped: false, retries: 0, at: Date.now() });
      return result;
    } catch (e: any) {
      recordCall({ name: logName, status: e?.message || String(e), ms: Date.now() - t0, deduped: false, retries: 0, at: Date.now() });
      throw e;
    } finally {
      _inFlight.delete(key);
    }
  })();
  _inFlight.set(key, p);
  return p;
}

// Decodes a JWT's payload without verifying the signature - purely a LOCAL
// read of claims already trusted because we just got the token from
// Supabase (verification happens server-side on every authenticated
// request). Used below to key caches on the stable `sub` claim and to check
// `exp` before deciding whether a token refresh is actually needed.
function decodeJwtPayload(token: string): any {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64 + "===".slice(0, (4 - b64.length % 4) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(pad))));
  } catch {
    return null;
  }
}
// Local-only read of the token's own `email` claim - lets a screen that
// only receives `token` (HistoryScreen/CommunityScreen) compute its own
// OWNER_EMAILS check (same pattern ProfileScreen.tsx/App.tsx already use
// off a separately-tracked userEmail) without a network round trip.
export function emailFromToken(token: string): string {
  return decodeJwtPayload(token)?.email || "";
}

// MEASURED BUG (2026-08-31): every cache below used to be keyed on the raw
// access token, but that token is opaque and changes on EVERY
// refreshToken() call - Supabase always mints a brand-new JWT on the
// refresh grant, even when the old one still had most of its life left. The
// AppState foreground-resume handler in App.tsx calls refreshToken() on
// every single background->active transition, so a routine app-switch
// silently orphaned the whole cache (profile/scan-history/thrift-runs) even
// though the account hadn't changed - the next screen mount found a
// genuinely cold cache under the new token, and a slow/failed re-fetch had
// nothing real to fall back to, rendering empty "Newbie/0 XP" defaults for
// an account that actually has real data sitting uselessly under the OLD
// token's key. The JWT's `sub` claim is the stable Supabase user id
// embedded in every token issued for that user - keying on it instead means
// a token refresh no longer changes which cache entry a screen reads.
// Falls back to the raw token if it can't be decoded (defensive only -
// every real token here is a Supabase-issued JWT).
function stableIdFromToken(token: string): string {
  return decodeJwtPayload(token)?.sub || token;
}

// See the AppState foreground-resume handler in App.tsx: refreshing a token
// that still has most of its life left is pointless network + latency on
// every single foreground - this lets that handler skip the refresh
// entirely unless the CURRENT token is actually close to expiring.
export function isTokenNearExpiry(token: string, bufferSeconds = 300): boolean {
  const exp = decodeJwtPayload(token)?.exp;
  if (!exp) return true; // can't tell - safer to refresh than risk running on an expired token
  return exp * 1000 - Date.now() < bufferSeconds * 1000;
}

export function invalidateProfileCache(token: string) { _cache.delete(`profile:${stableIdFromToken(token)}`); }

// INCIDENT (2026-08-30): a plain fetch() has no default timeout in React
// Native - when /api/profile briefly hung server-side (next/server's
// after() misbehaving on deploy), every screen that awaits it (Dashboard,
// Profile, History all block on getProfileData/getScanHistory before their
// own `loading` flips false) hung right along with it - no spinner timeout,
// no error, just stuck. Worse, App.tsx's boot sequence awaited getPlan/
// getScanCount (also plain fetch, no timeout) before ever rendering the
// main UI, so a cold/slow backend meant a multi-second BLACK screen on
// every launch, not just a stuck spinner. AbortController-backed timeout on
// every launch-path + data call now, so a slow/hung backend degrades
// gracefully instead of bricking the screen.
//
// Two different budgets on purpose:
// - AUTH_FETCH_TIMEOUT_MS (4s) - refreshToken only, still on App.tsx's boot
//   path (init() awaits it before setAppReady()) - has to stay short so a
//   cold backend can never reintroduce the black-screen-on-launch bug.
// - DATA_FETCH_TIMEOUT_MS (8s) - getProfileData/getScanHistory/getPlan/
//   getScanCount. MEASURED BUG: at 4s (this used to be one shared constant),
//   a merely-slow-but-VALID scan-history response got cut off just as often
//   as a genuinely hung one, and getScanHistory's catch-all returned []  -
//   which every caller renders as "0 scans" / "No scans yet" - CONTRADICTING
//   the real "$56 Made" total sitting right next to it from a separately-
//   cached /api/profile call. None of these four calls are on the boot
//   path anymore (App.tsx's loadUserData is fire-and-forget; every screen
//   that calls these already renders its own shell first and fills data in
//   after), so they can afford a longer budget before giving up.
const AUTH_FETCH_TIMEOUT_MS = 4000;
const DATA_FETCH_TIMEOUT_MS = 8000;
async function fetchWithTimeout(url: string, options?: RequestInit, timeoutMs: number = AUTH_FETCH_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export interface ProfileData { profile: any; stats: any; badges: any[] }
// NAV SPEED FIX (2026-09-11): 30s -> 3min. This app fully unmounts/remounts
// every screen on every tab switch (see App.tsx), so this cache is the ONLY
// thing standing between a normal Scan -> Profile hop and a full re-fetch -
// but a scan itself now commonly takes 8-20s+ (identify/search), so a real
// "scan an item, then check Profile" flow was routinely landing past the
// old 30s window and missing the cache it was built for. 3min covers a
// normal single scan comfortably while still refreshing within any one
// active session.
const PROFILE_TTL = 180000;

// MEASURED BUG (2026-08-31): the Dashboard header read the avatar off
// peekProfileData, which is TTL-gated at PROFILE_TTL (30s) - a screen that
// fully unmounts/remounts on every tab switch (see ProfileScreen's `load()`
// comment) re-ran its useState initializer on every single remount, and any
// revisit more than 30s after the last /api/profile fetch found peek
// returning undefined even though the real value was still sitting in
// `_cache`, just past the freshness window. The header rendered the
// generic placeholder for that gap every time, then popped in the real
// avatar once a fresh fetch landed. avatar_url/avatar_emoji barely ever
// change - unlike stats, there's no correctness reason to ever treat a
// last-known avatar as "unknown" just because it's stale. This is a
// separate, never-TTL-gated, AsyncStorage-backed cache used ONLY for the
// avatar fields, so a remount is instant regardless of how long it's been
// since the last fetch. AsyncStorage.getItem has no synchronous form, so
// the durable copy is mirrored into `_avatarMem` (a plain in-memory Map)
// which IS readable synchronously - hydrateAvatarCache() fills that mirror
// from disk once at boot; every fetch after that keeps it current in RAM.
const _avatarMem = new Map<string, { avatar_url: string | null; avatar_emoji: string | null }>();
const AVATAR_STORAGE_PREFIX = "@valuiq_avatar:";

// Exported so a screen that just changed the avatar (ProfileScreen's save())
// can update this cache directly the moment the PATCH succeeds, instead of
// waiting on the next getProfileData fetch to notice - the point of the
// cache is that Dashboard is instant on the VERY NEXT mount, including one
// that happens seconds after an edit, before any refetch would happen.
export function setCachedAvatar(token: string, avatar_url: string | null, avatar_emoji: string | null) {
  const userId = stableIdFromToken(token);
  _avatarMem.set(userId, { avatar_url, avatar_emoji });
  AsyncStorage.setItem(AVATAR_STORAGE_PREFIX + userId, JSON.stringify({ avatar_url, avatar_emoji })).catch(() => {});
}

// Synchronous - reads the in-memory mirror only, never touches disk. Never
// TTL-gated: the last avatar this session (or, once hydrateAvatarCache has
// run, the last one from a previous session) is always considered current
// enough - see the MEASURED BUG note above for why.
export function peekAvatar(token: string): { avatar_url: string | null; avatar_emoji: string | null } | undefined {
  return _avatarMem.get(stableIdFromToken(token));
}

// Fire-and-forget, called once at boot (App.tsx's init(), right after a
// session is restored) so a COLD start - where nothing has been fetched
// this session yet and _avatarMem is empty - can still have a real avatar
// ready in the mirror by the time Dashboard first mounts, instead of only
// warming up after the first /api/profile round trip.
export async function hydrateAvatarCache(token: string): Promise<void> {
  const userId = stableIdFromToken(token);
  if (_avatarMem.has(userId)) return;
  try {
    const raw = await AsyncStorage.getItem(AVATAR_STORAGE_PREFIX + userId);
    if (raw) _avatarMem.set(userId, JSON.parse(raw));
  } catch {}
}

// THE single source of truth for both the full profile payload AND "money
// made" - Dashboard, Profile, and History all read through this one cached
// fetcher instead of each independently hitting /api/profile, so their
// headline wins figures can never disagree AND a revisit within 30s of any
// of the three screens fetching it is instant, no network, no spinner.
export async function getProfileData(token: string): Promise<ProfileData | null> {
  const key = `profile:${stableIdFromToken(token)}`;
  const cached = cacheGet<ProfileData>(key, PROFILE_TTL);
  if (cached) return cached;
  // dedupedCall keyed on the SAME key as the cache above - a second caller
  // (Wins and Profile both read this) arriving before the first request
  // resolves gets that exact in-flight request instead of firing its own -
  // see dedupedCall's own header comment for the measured bug this closes.
  try {
    const d = await dedupedCall("getProfileData", key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/profile?token=${token}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      if (!body?.success) throw new Error(body?.error || "profile fetch failed");
      return body;
    });
    const data: ProfileData = { profile: d.profile || {}, stats: d.stats || {}, badges: d.badges || [] };
    cacheSet(key, data);
    setCachedAvatar(token, data.profile?.avatar_url ?? null, data.profile?.avatar_emoji ?? null);
    return data;
  } catch {
    // Timeout/network failure/non-success response - fall back to the last
    // real value fetched THIS SESSION (even past its TTL) rather than null,
    // which every caller renders as a zeroed-out "$0 made." A stale real
    // number is more honest than a fabricated zero for a user who actually
    // has real stats on file; only a genuinely cold cache (nothing fetched
    // yet this session) falls through to null.
    const stale = _cache.get(key);
    return stale ? (stale.data as ProfileData) : null;
  }
}
// Synchronous cache peek - lets a screen paint its LAST-known data on the
// very first render (no blank/spinner frame) before deciding whether it
// even needs to call getProfileData at all.
export function peekProfileData(token: string): ProfileData | undefined {
  return cacheGet<ProfileData>(`profile:${stableIdFromToken(token)}`, PROFILE_TTL);
}

// Returns null (not a fabricated zeroed-out shape) when getProfileData has
// genuinely nothing to report - a timed-out/failed fetch with a cold cache -
// so callers can tell "we don't know" apart from "this account really has
// zero wins" and keep whatever real number was already on screen instead of
// stomping it with a fake zero.
//
// trueScans/trueBuyFinds/trueRuns (2026-10-07 fix): the SAME unbounded
// (up to /api/profile's SCANS_CEILING, not a 50/20-row page) totals that
// soldCount/soldTotal (count/total) already were - HistoryScreen's header
// used to compute these three by taking .length of its own page-capped
// lists (getScanHistory(..., 50), getThriftRuns's 20-row page), which
// under-reported for any account past those page sizes. scansCeilingHit
// flags the rare case where even /api/profile's own ceiling was hit, so the
// header can show "5000+" instead of a falsely-exact-looking number.
export async function getWinsSummary(token: string): Promise<{ count: number; total: number; trueScans: number; trueBuyFinds: number; trueRuns: number; scansCeilingHit: boolean } | null> {
  const d = await getProfileData(token);
  if (d?.stats) return {
    count: Number(d.stats.soldCount) || 0,
    total: Number(d.stats.soldTotal) || 0,
    trueScans: Number(d.stats.trueScans) || 0,
    trueBuyFinds: Number(d.stats.trueBuyFinds) || 0,
    trueRuns: Number(d.stats.trueRuns) || 0,
    scansCeilingHit: !!d.stats.scansCeilingHit,
  };
  return null;
}

// Same shape as getProfileData's cache above: History re-fetches this
// (up to 500 rows, filtered server-side) on every single mount, with zero
// caching, and this app fully unmounts/remounts every screen on every tab
// switch - so hopping Home -> Wins -> Home re-paid that cost every time.
// A short TTL lets a revisit within the window paint instantly.
//
// Unlike the profile stat (read-only-ish, changes slowly), THIS list gets
// directly mutated by the same screen (delete/edit/re-run/log-sale) - a
// blind cache here would make "I just deleted this" or "I just logged this
// sale" look like it silently didn't work for up to the TTL. Callers that
// mutate MUST call invalidateScanHistoryCache(token) right after, before
// re-fetching - that contract is what makes raising this safe.
// NAV SPEED FIX (2026-09-11): 30s -> 3min, same reasoning as PROFILE_TTL
// above - a scan now commonly takes 8-20s+, so a real Scan -> History hop
// was routinely missing the old 30s window.
const SCAN_HISTORY_TTL = 180000;
export async function getScanHistory(token: string, type: string, limit: number): Promise<any[]> {
  const key = `scan-history:${stableIdFromToken(token)}:${type}:${limit}`;
  const cached = cacheGet<any[]>(key, SCAN_HISTORY_TTL);
  if (cached) return cached;
  try {
    const list = await dedupedCall(`getScanHistory:${type}`, key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/scan-history?token=${encodeURIComponent(token)}&type=${type}&limit=${limit}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    });
    cacheSet(key, list);
    return list;
  } catch {
    // MEASURED BUG: this used to return [] unconditionally on a timeout,
    // which every caller (HistoryScreen's stat bar/empty state) renders as
    // "0 Scans" / "No scans yet" - indistinguishable from a real empty
    // account, even sitting right next to a real "$56 Made" from a
    // separately-cached call that happened to succeed. Falling back to the
    // last list this exact query fetched successfully (even past its TTL)
    // is strictly more honest than a fabricated empty list; only a query
    // that's never once succeeded this session (a genuinely cold cache)
    // still has nothing to fall back to and returns [].
    const stale = _cache.get(key);
    return stale ? (stale.data as any[]) : [];
  }
}
// Synchronous cache peek (any freshness, unlike getScanHistory's own TTL-
// gated cacheGet above) - lets a screen paint its LAST-known list on the
// very first render, before deciding whether it even needs to call
// getScanHistory at all. Mirrors peekProfileData.
export function peekScanHistory(token: string, type: string, limit: number): any[] | undefined {
  const hit = _cache.get(`scan-history:${stableIdFromToken(token)}:${type}:${limit}`);
  return hit ? (hit.data as any[]) : undefined;
}
export function invalidateScanHistoryCache(token: string) {
  const id = stableIdFromToken(token);
  for (const k of Array.from(_cache.keys())) {
    if (k.startsWith(`scan-history:${id}:`)) _cache.delete(k);
  }
}

// Fetch one scan by id, regardless of type/age - used to resolve a
// notification tap's scanId into the full row LogSaleModal needs. Not cached
// (a single-row lookup on a rare event, no reason to occupy the list-cache
// keyspace above).
export async function getScanById(token: string, id: string): Promise<any | null> {
  try {
    const r = await fetchWithTimeout(`${API_BASE}/api/scan-history?token=${encodeURIComponent(token)}&id=${encodeURIComponent(id)}`, undefined, DATA_FETCH_TIMEOUT_MS);
    const d = await r.json();
    return Array.isArray(d) && d[0] ? d[0] : null;
  } catch {
    return null;
  }
}

// MEASURED BUG: HistoryScreen's loadData() used to fetch this with a plain,
// un-timed, un-cached fetch() sitting inside the same Promise.allSettled as
// the (properly timed+cached) scan/specialty/profile calls - allSettled
// waits for EVERY promise to settle before the caller can proceed, so a
// merely-slow thrift-run response held up `loading` flipping false for the
// WHOLE screen even though the other three calls had already resolved (or
// were being served from cache). Same timeout+cache+stale-fallback
// treatment as getScanHistory now closes that gap.
// OUTAGE FIX (2026-10-07): was 30000 - under the 60s floor. Bumped to match
// SCAN_HISTORY_TTL's reasoning: this app fully unmounts/remounts every
// screen on every tab switch, so a short TTL here meant a routine Wins ->
// something -> Wins hop inside a minute still refetched from scratch.
const THRIFT_RUNS_TTL = 60000;
export async function getThriftRuns(token: string): Promise<any[]> {
  const key = `thrift-runs:${stableIdFromToken(token)}`;
  const cached = cacheGet<any[]>(key, THRIFT_RUNS_TTL);
  if (cached) return cached;
  try {
    const list = await dedupedCall("getThriftRuns", key, async () => {
      const r = await fetchWithTimeout(`${API_BASE}/api/thrift-run?token=${token}`, undefined, DATA_FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      return d?.success && Array.isArray(d.runs) ? d.runs : [];
    });
    cacheSet(key, list);
    return list;
  } catch {
    const stale = _cache.get(key);
    return stale ? (stale.data as any[]) : [];
  }
}
export function peekThriftRuns(token: string): any[] | undefined {
  const hit = _cache.get(`thrift-runs:${stableIdFromToken(token)}`);
  return hit ? (hit.data as any[]) : undefined;
}
export function invalidateThriftRunsCache(token: string) { _cache.delete(`thrift-runs:${stableIdFromToken(token)}`); }

export async function getProfitOracle(token: string, item: { category?: string; brand?: string; itemName?: string; buyPrice?: number; estValue?: number; bestPlatform?: string; lensBuyTarget?: number; lensNetProfit?: number; lensSellPrice?: number }): Promise<any> {
  try {
    const r = await fetch(`${API_BASE}/api/profit-oracle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, debug: true, ...item }),
    });
    return await r.json();
  } catch {
    return { success: false };
  }
}

// ============ OAUTH: Apple + Google ============
export async function signInWithApple(): Promise<Session> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  if (!credential.identityToken) throw new Error("Apple sign in failed - no identity token");
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token: credential.identityToken,
  });
  if (error) throw new Error(error.message || "Apple sign in failed");
  if (!data.session) throw new Error("Apple sign in failed - no session");
  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    user: { id: data.session.user.id, email: data.session.user.email || "" },
  };
}

export async function signInWithGoogle(): Promise<Session> {
  const redirectTo = "valuiq://auth-callback";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw new Error(error.message || "Google sign in failed");
  if (!data?.url) throw new Error("Google sign in failed - no auth URL");
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success" || !result.url) throw new Error("Google sign in cancelled");
  const url = result.url;
  // Implicit flow returns tokens in the URL fragment (#access_token=...&refresh_token=...)
  const frag = url.split("#")[1] || url.split("?")[1] || "";
  const params = new URLSearchParams(frag);
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (access_token) {
    // Set the session on the client so it persists + auto-refreshes
    await supabase.auth.setSession({
      access_token,
      refresh_token: refresh_token || "",
    });
    const { data: sess } = await supabase.auth.getUser(access_token);
    return {
      access_token,
      refresh_token: refresh_token || "",
      user: { id: sess.user?.id || "", email: sess.user?.email || "" },
    };
  }
  // Fallback: PKCE code exchange (in case provider returns a code)
  const code = params.get("code");
  if (code) {
    const { data: ex, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
    if (exErr) throw new Error(exErr.message || "Google sign in failed");
    if (!ex.session) throw new Error("Google sign in failed - no session");
    return {
      access_token: ex.session.access_token,
      refresh_token: ex.session.refresh_token,
      user: { id: ex.session.user.id, email: ex.session.user.email || "" },
    };
  }
  throw new Error("Google sign in failed - no code or token returned");
}

// Share a win to the in-app Community feed (populates the real community_wins table).
export async function reportWin(
  token: string, winId: string, reason?: string
): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}/api/community-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userToken: token,
        winId,
        reason: reason || "Inappropriate content",
      }),
    });
    const d = await r.json().catch(() => ({}));
    return !!d?.success;
  } catch {
    return false;
  }
}

export async function shareWin(
  token: string, itemName: string, profit: number,
  platform?: string, storeName?: string
): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}/api/community-wins`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userToken: token,
        itemName,
        profit: Math.round(profit),
        // HONESTY SWEEP (2026-09-18): no "eBay" default - an unspecified
        // platform should post with none shown, not a fabricated guess.
        platform: platform || undefined,
        storeName: storeName || "",
      }),
    });
    const d = await r.json().catch(() => ({}));
    return d?.success === true;
  } catch {
    return false;
  }
}

// MEASUREMENT (2026-10-21, Max Buy paywall funnel) - fire-and-forget, same
// "never affects the real feature" contract every other best-effort logger
// in this app follows (see recordSaleOutcome's own fetch). token may be
// empty for a genuinely anonymous caller - /api/events treats that as
// user_id:null rather than rejecting the call.
export async function logEvent(token: string, event: "lock_tap" | "paywall_view" | "paywall_cta_tap" | "purchase_started" | "purchase_cancelled" | "purchase_succeeded" | "purchase_failed" | "restore_tapped" | "restore_succeeded" | "first_scan" | "client_error" | "client_crash_suspected" | "reveal_opened" | "reveal_shared" | "share_studio_opened" | "share_studio_shared" | "guest_scan_complete" | "signup_prompt_shown" | "signup_completed", props: Record<string, any> = {}): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, event, props }),
    });
  } catch {
    // best-effort only
  }
}

// CRASH HARDENING (2026-11-08, scan->result flow crash): reports a caught
// render error to /api/events as "client_error" so a bad/unexpected server
// field that breaks rendering leaves a trail, instead of only ever being
// visible as a silent on-screen fallback. Needs the matching
// ALLOWED_EVENTS entry server-side (app/api/events/route.ts) - until that
// ships, this still never throws (logEvent swallows the 400), it just
// silently fails to persist. Best-effort only, same as every other logger
// here - never let error reporting itself become a second crash.
export function logClientError(token: string, error: Error, context: Record<string, any> = {}): void {
  logEvent(token, "client_error", {
    message: error?.message ? String(error.message).slice(0, 500) : "unknown",
    stack: error?.stack ? String(error.stack).slice(0, 2000) : undefined,
    ...context,
  }).catch(() => {});
}

// REPORT CLIENT ERROR (2026-11-14, crash-reporting item 1) — a richer,
// dedicated crash-telemetry pipeline alongside logClientError/logEvent
// above (/api/events): that path is a generic analytics event with a short
// message+stack; this one is purpose-built for actually diagnosing a crash
// the owner currently "cannot see the cause" of (random "Couldn't read that
// one" cards) - it carries the full context a report needs (build/update
// identity, platform, screen, timing, requestId) and, critically, survives
// being OFFLINE: a scan failure or crash is exactly the moment a device is
// most likely to have weak/no signal (a store aisle, per this app's own
// scan-retry comments), and a report that only works when the network is
// already fine would miss the cases that matter most.
//
// Contract: NEVER throws, NEVER awaited by its callers (every call site
// below fires this and moves on), and never blocks the UI - every internal
// step is try/catched independently so a failure in one (AsyncStorage, the
// fetch itself, even require("expo-updates")) can't stop the others.
const CLIENT_ERROR_ENDPOINT = "/api/client-error";
const CLIENT_ERROR_QUEUE_KEY = "@valuiq_client_error_queue";
const CLIENT_ERROR_QUEUE_MAX = 30;

export type ClientErrorKind =
  | "render_crash"        // an ErrorBoundary caught a React render error
  | "global_error"        // ErrorUtils.setGlobalHandler caught an otherwise-uncaught JS error
  | "scan_failure"        // a scan (photo, barcode, or Thrift Run) failed - network/timeout/http/parse/api
  | "scan_timing"         // honest-scan-progress: prepare/compress/upload/server ms split for every scan, success or failure
  | "startup_error";      // reported via startupErrorTrap.ts's stored record

interface ClientErrorDetails {
  // Pulled out below, used for the Authorization header only - never
  // included in the serialized report body itself.
  token?: string;
  screen?: string;
  message?: string;
  stack?: string;
  componentStack?: string;
  requestId?: string | null;
  elapsedMs?: number;
  [key: string]: any;
}

function buildClientErrorPayload(kind: string, details: ClientErrorDetails) {
  const { token, message, stack, componentStack, ...rest } = details;
  let updateId: string | null = null;
  let channel: string | null = null;
  let runtimeVersion: string | null = null;
  try {
    // Deferred require, not a top-level import - mirrors startupErrorTrap.ts's
    // own reasoning: expo-updates must never be the thing that makes error
    // REPORTING itself throw.
    const Updates = require("expo-updates");
    updateId = Updates && typeof Updates.updateId === "string" ? Updates.updateId : null;
    channel = Updates && typeof Updates.channel === "string" ? Updates.channel : null;
    runtimeVersion = Updates && typeof Updates.runtimeVersion === "string" ? Updates.runtimeVersion : null;
  } catch {}
  return {
    kind,
    at: Date.now(),
    appVersion: GIT_COMMIT,
    updateId,
    channel,
    runtimeVersion,
    platform: `${Platform.OS} ${Platform.Version}`,
    message: message != null ? String(message).slice(0, 1500) : null,
    stack: stack != null ? String(stack).slice(0, 1500) : null,
    componentStack: componentStack != null ? String(componentStack).slice(0, 1500) : null,
    ...rest,
  };
}

async function postClientErrorPayload(token: string | undefined, payload: any): Promise<boolean> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const r = await fetchWithTimeout(`${API_BASE}${CLIENT_ERROR_ENDPOINT}`, {
      method: "POST", headers, body: JSON.stringify(payload),
    }, DATA_FETCH_TIMEOUT_MS);
    return r.ok;
  } catch {
    return false;
  }
}

async function queueClientError(token: string | undefined, payload: any): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CLIENT_ERROR_QUEUE_KEY);
    const existing: Array<{ token?: string; payload: any }> = raw ? JSON.parse(raw) : [];
    const next = [...existing, { token, payload }].slice(-CLIENT_ERROR_QUEUE_MAX);
    await AsyncStorage.setItem(CLIENT_ERROR_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Nothing left to fall back to - this report is lost, same as any
    // other best-effort logger here on a hard AsyncStorage failure.
  }
}

// Fire-and-forget, as documented above - callers never await this.
export function reportClientError(kind: ClientErrorKind | string, details: ClientErrorDetails = {}): void {
  (async () => {
    const { token } = details;
    let payload: any;
    try {
      payload = buildClientErrorPayload(kind, details);
    } catch {
      // Building the payload itself failed (a wildly malformed `details`) -
      // still worth a minimal report rather than losing the signal outright.
      payload = { kind, at: Date.now(), appVersion: GIT_COMMIT, message: "reportClientError: failed to build payload" };
    }
    const sent = await postClientErrorPayload(token, payload);
    if (!sent) await queueClientError(token, payload);
  })().catch(() => {});
}

// FLUSH ON NEXT LAUNCH (2026-11-14, crash-reporting item 1) - called from
// App.tsx's init(), same fire-and-forget posture as the other cold-start
// diagnostic checks there (crash-suspected, startup-error-trap). Sends
// whatever queued offline (a crash/scan-failure report that couldn't reach
// the server at the time) and clears each entry only once it actually sends
// - a report that fails to flush this launch simply stays queued for the
// next one, rather than being silently dropped.
export async function flushQueuedClientErrors(): Promise<void> {
  let queued: Array<{ token?: string; payload: any }> = [];
  try {
    const raw = await AsyncStorage.getItem(CLIENT_ERROR_QUEUE_KEY);
    queued = raw ? JSON.parse(raw) : [];
  } catch {
    return;
  }
  if (!queued.length) return;
  const stillQueued: Array<{ token?: string; payload: any }> = [];
  for (const item of queued) {
    const sent = await postClientErrorPayload(item?.token, item?.payload);
    if (!sent) stillQueued.push(item);
  }
  try {
    if (stillQueued.length) {
      await AsyncStorage.setItem(CLIENT_ERROR_QUEUE_KEY, JSON.stringify(stillQueued));
    } else {
      await AsyncStorage.removeItem(CLIENT_ERROR_QUEUE_KEY);
    }
  } catch {}
}
