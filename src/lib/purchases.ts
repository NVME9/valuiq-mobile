// purchases.ts — Apple In-App Purchase via RevenueCat.
// Handles init, fetching offerings, purchasing, restoring, and unlocking the plan
// in our backend (user_plans) so getPlan() reflects the purchase.
import Purchases, { PurchasesOffering, CustomerInfo } from "react-native-purchases";
import { Platform } from "react-native";
import { API_BASE } from "./api";

// TODO: paste your RevenueCat Public SDK key (starts with appl_) here.
const RC_APPLE_KEY = "appl_NNZQuUUREjkiLNoLfPXDfKKXXuN";
const RC_GOOGLE_KEY = "goog_wsYaVraIRkPgChguEMjHzFcGAhM";

// The entitlement identifier configured in RevenueCat that means "has a paid plan".
const ENTITLEMENT = "ValuIQ Pro";

// PURCHASE-PATH BUGFIX (feat/paywall-events): a 502 (RevenueCat slow,
// fail-closed) or any other non-2xx/missing-plan response from
// set-plan-iap used to read back as plan "free", which looked identical to
// a real "no entitlement" answer and told a user who was just charged that
// their purchase might be lost. These delays are how long we wait between
// retries of that *backend sync* call only - never re-run the Apple/RC
// purchase itself - before finally reporting failure.
const SYNC_RETRY_DELAYS_MS = [2000, 5000, 10000, 20000];

let _configured = false;
// Tracks the Supabase user id RevenueCat is currently identified as, so we
// can detect "still anonymous" vs. "identified as a different account"
// (account switch) and react correctly in either case.
let _identifiedUserId: string | undefined;

// IDENTITY FIX (feat/paywall-events bugfix): previously this configured
// RevenueCat even when appUserId was undefined (session still hydrating),
// which permanently anonymized the whole app session - no later call could
// undo it because of the _configured guard, so the purchase could never be
// matched back to the user. Now: never configure anonymously; once a real
// id is known, configure (first time) or logIn/logOut+logIn (already
// configured, as a different or no user) to link it.
export async function configurePurchases(appUserId?: string): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  if (!appUserId) return; // wait for a real user id - never go anonymous

  const apiKey = Platform.OS === "ios" ? RC_APPLE_KEY : RC_GOOGLE_KEY;

  if (!_configured) {
    Purchases.configure({ apiKey, appUserID: appUserId });
    _configured = true;
    _identifiedUserId = appUserId;
    return;
  }

  if (_identifiedUserId === appUserId) return; // already identified as this user

  try {
    if (_identifiedUserId) {
      // Account changed mid-session - clear the old identity first, and
      // drop our own record of it immediately so a failed logIn below
      // doesn't leave us falsely still "identified" as the old user.
      await Purchases.logOut();
      _identifiedUserId = undefined;
    }
    await Purchases.logIn(appUserId);
    _identifiedUserId = appUserId;
  } catch {
    // Leave _identifiedUserId unset so the next call retries from scratch.
  }
}

// Whether RevenueCat is configured AND identified as this exact user -
// callers (the paywall CTA) should stay disabled until this is true so a
// purchase can never happen under an anonymous or stale id.
export function isIdentified(appUserId?: string): boolean {
  return _configured && !!appUserId && _identifiedUserId === appUserId;
}

// First 8 chars of RevenueCat's current app user id, for the on-screen
// purchase debug readout only.
export async function getAppUserIdShort(): Promise<string | null> {
  try {
    const id = await Purchases.getAppUserID();
    return id ? id.slice(0, 8) : null;
  } catch {
    return null;
  }
}

export function __resetPurchasesStateForTests(): void {
  _configured = false;
  _identifiedUserId = undefined;
}

// Fetch the current offering (the set of packages to show on the paywall).
// Returns the real failure reason alongside a null offering (feat/paywall-
// visibility, item 5) - UpgradeScreen's on-screen debug readout needs the
// actual condition ("no current offering configured" vs a thrown RC error),
// not just a bare null that looks identical either way.
export async function getOfferings(): Promise<{ offering: PurchasesOffering | null; error: string | null }> {
  try {
    const offerings = await Purchases.getOfferings();
    const offering = offerings.current ?? null;
    return { offering, error: offering ? null : "no current offering configured" };
  } catch (e: any) {
    return { offering: null, error: e?.message ? String(e.message) : "unknown RevenueCat error" };
  }
}

// Determine the active product id from customer info (for plan mapping).
function activeProductId(info: CustomerInfo): string | null {
  const ent = info.entitlements.active[ENTITLEMENT];
  if (ent) return ent.productIdentifier;
  // fallback: any active subscription
  const subs = info.activeSubscriptions;
  if (subs && subs.length) return subs[0];
  return null;
}

export type SyncStatus = "success" | "failed";

export interface SyncOutcome {
  plan: string;
  status: SyncStatus;
  attempts: number;
  lastHttpStatus: number | null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postSetPlanIap(
  token: string,
  productId: string,
  active: boolean
): Promise<{ httpStatus: number; plan: string | null }> {
  try {
    const r = await fetch(`${API_BASE}/api/set-plan-iap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, productId, active }),
    });
    let plan: string | null = null;
    try {
      const d = await r.json();
      if (d && typeof d.plan === "string") plan = d.plan;
    } catch {
      // Error bodies aren't guaranteed to be JSON with a .plan field -
      // that's exactly the "missing plan" case we treat as pending below.
    }
    return { httpStatus: r.status, plan };
  } catch {
    return { httpStatus: 0, plan: null };
  }
}

// Tell our backend to set the plan based on the customer's entitlements.
// A non-2xx response or a response with no plan field (the set-plan-iap
// 502/fail-closed case) is treated as pending, not failure, and retried
// with backoff - `onPending` lets a caller surface "Finishing your
// upgrade..." during that window. Only after every retry is exhausted do
// we report `status: "failed"`; the purchase itself is never re-run here.
export async function syncPlanToBackend(
  token: string,
  info: CustomerInfo,
  onPending?: (attempt: number, httpStatus: number | null) => void
): Promise<SyncOutcome> {
  const active =
    !!info.entitlements.active[ENTITLEMENT] ||
    (info.activeSubscriptions && info.activeSubscriptions.length > 0) ||
    // non-consumable (lifetime) shows up in allPurchasedProductIdentifiers
    (info.allPurchasedProductIdentifiers || []).some((p) => p.toLowerCase().includes("lifetime"));
  const productId =
    activeProductId(info) ||
    (info.allPurchasedProductIdentifiers || []).find((p) => p.toLowerCase().includes("lifetime")) ||
    "";

  let lastHttpStatus: number | null = null;
  const totalAttempts = SYNC_RETRY_DELAYS_MS.length + 1;
  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    const { httpStatus, plan } = await postSetPlanIap(token, productId, active);
    lastHttpStatus = httpStatus;
    const ok = httpStatus >= 200 && httpStatus < 300 && plan != null;
    if (ok) {
      return { plan: plan as string, status: "success", attempts: attempt, lastHttpStatus };
    }
    const nextDelay = SYNC_RETRY_DELAYS_MS[attempt - 1];
    if (nextDelay !== undefined) {
      onPending?.(attempt, lastHttpStatus);
      await delay(nextDelay);
    }
  }
  return { plan: "free", status: "failed", attempts: totalAttempts, lastHttpStatus };
}

// Purchase a package. Returns the new plan on success, or throws on real errors.
export async function purchasePackage(
  token: string,
  pkg: any,
  onSyncPending?: (attempt: number, httpStatus: number | null) => void
): Promise<{
  plan: string;
  cancelled?: boolean;
  // PURCHASE TRAIL FIX: which step the cancellation happened at, for the
  // purchase_cancelled event's `step` prop - RC's userCancelled error is
  // always the native Apple payment sheet's own Cancel button, as opposed
  // to some other RC error code getting treated as a cancel.
  cancelStep?: string;
  errorCode?: string | null;
  syncStatus?: SyncStatus;
  attempts?: number;
  lastHttpStatus?: number | null;
}> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    // The Apple/RC charge above has already happened - everything from
    // here on is only retrying our own backend's acknowledgement of it.
    const outcome = await syncPlanToBackend(token, customerInfo, onSyncPending);
    return {
      plan: outcome.plan,
      syncStatus: outcome.status,
      attempts: outcome.attempts,
      lastHttpStatus: outcome.lastHttpStatus,
    };
  } catch (e: any) {
    if (e.userCancelled) {
      return {
        plan: "free",
        cancelled: true,
        cancelStep: "payment_sheet",
        errorCode: e?.code != null ? String(e.code) : null,
      };
    }
    throw e;
  }
}

// Restore purchases (Apple requires this). Returns the resulting sync outcome.
export async function restorePurchases(
  token: string,
  onSyncPending?: (attempt: number, httpStatus: number | null) => void
): Promise<SyncOutcome> {
  const info = await Purchases.restorePurchases();
  return syncPlanToBackend(token, info, onSyncPending);
}

// On app launch (after login), refresh entitlement state and sync to backend.
export async function refreshEntitlements(token: string): Promise<string> {
  try {
    const info = await Purchases.getCustomerInfo();
    const outcome = await syncPlanToBackend(token, info);
    return outcome.plan;
  } catch {
    return "free";
  }
}
