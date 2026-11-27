// storeReview.ts — in-app store review prompt (expo-store-review).
// Two triggers only, both wired at their single authoritative call site so
// this can't be duplicated/drifted across screens:
//   - ScannerScreen.tsx: the result-screen hero verdict resolves to SOLID or
//     WORTH A LOOK (real-data tier - the headline is null for ai_only, see
//     that screen's RESULT-SCREEN HERO VERDICT block).
//   - saleCapture.ts's recordSaleOutcome(): a "sold" outcome lands with a
//     positive server-computed net_profit.
// Both call requestReviewIfEligible() after a 1.5s delay so the native
// modal never covers the thing the user just saw render. evaluateReview()
// is the same eligibility check with no side effects (no StoreReview call,
// no AsyncStorage write) - used by the owner-only debug readout so it can
// show live eligibility/failing-condition state without actually spending
// one of the limited OS-level review prompts.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getScanCount } from "./api";

// OTA-SAFE IMPORT (2026-11-11, crash incident): expo-store-review's native
// entry point calls `requireNativeModule('ExpoStoreReview')` at MODULE
// SCOPE (see node_modules/expo-store-review/src/ExpoStoreReview.native.ts)
// - that throws immediately, before React even mounts, if this binary
// doesn't have the module registered. A static top-level `import` can't be
// wrapped in try/catch (Metro hoists and evaluates it unconditionally); a
// guarded require() can. See scripts/check-native-modules.ts for the
// mechanical check this also guards against going forward.
let StoreReview: typeof import("expo-store-review") | null = null;
try {
  StoreReview = require("expo-store-review");
} catch {
  StoreReview = null;
}

export type ReviewTrigger = "verdict" | "sale";

const LAST_ASKED_KEY = "@valuiq_review_last_asked";
// Set the first time this module ever runs on this install (persisted, so
// it survives the cold start it was set on) - lets evaluate() tell "this is
// literally the user's first session" apart from every session after,
// without adding a whole app-open/session-tracking system for one gate.
const SEEN_BEFORE_KEY = "@valuiq_review_app_opened_before";
const MIN_LIFETIME_SCANS = 3;
const COOLDOWN_DAYS = 60;
// "Wait 1.5 seconds after the result renders so it doesn't cover the
// answer" - applied uniformly to both triggers (the sale-log confirmation
// is also something a review modal shouldn't stomp on mid-render).
export const REVIEW_PROMPT_DELAY_MS = 1500;

export interface ReviewDebugState {
  eligible: boolean;
  failingCondition: string | null;
  lastAskedAt: string | null;
  lifetimeScans: number | null;
  isAvailable: boolean | null;
  trigger: ReviewTrigger | null;
  checkedAt: string;
}

let _lastDebugState: ReviewDebugState = {
  eligible: false,
  failingCondition: "not yet evaluated",
  lastAskedAt: null,
  lifetimeScans: null,
  isAvailable: null,
  trigger: null,
  checkedAt: new Date(0).toISOString(),
};

// Owner-only debug readout reads this - last evaluation's result, win or
// lose, with the exact failing condition. Never gated on isOwner here
// (gating is the caller's/ApiDebugPanel's job, same pattern as every other
// owner-only readout in this app) - this module just tracks state.
export function getReviewDebugState(): ReviewDebugState {
  return _lastDebugState;
}

// Resolved ONCE, at module load (= once per cold start = once per session,
// since Metro only re-evaluates module scope on a fresh process, never on
// backgrounding/foregrounding). Checks-then-marks SEEN_BEFORE_KEY exactly
// once per session, so every evaluate() call this session - real trigger or
// read-only debug readout alike - awaits the SAME resolved value instead of
// re-touching AsyncStorage. That's what keeps evaluateReview() genuinely
// side-effect-free: it never causes this read+write, it just awaits
// whatever this promise already settled to. Fails OPEN (false) on a storage
// error so a broken AsyncStorage can never permanently wedge reviews off.
const firstSessionPromise: Promise<boolean> = (async () => {
  try {
    const seenBefore = await AsyncStorage.getItem(SEEN_BEFORE_KEY);
    if (seenBefore) return false;
    await AsyncStorage.setItem(SEEN_BEFORE_KEY, "1");
    return true;
  } catch {
    return false;
  }
})();

async function evaluate(token: string, trigger: ReviewTrigger): Promise<ReviewDebugState> {
  let lastAskedAt: string | null = null;
  try { lastAskedAt = await AsyncStorage.getItem(LAST_ASKED_KEY); } catch {}

  // hasAction() (not isAvailableAsync()): the real question is "will
  // requestReview() actually do anything" - hasAction() also confirms the
  // store URLs/native capability are wired, not just the platform version.
  let isAvailable: boolean | null = null;
  try { isAvailable = StoreReview ? await StoreReview.hasAction() : false; } catch { isAvailable = false; }

  let lifetimeScans: number | null = null;
  try { lifetimeScans = await getScanCount(token); } catch {}

  const firstSession = await firstSessionPromise;

  let failingCondition: string | null = null;
  if (!isAvailable) {
    failingCondition = "StoreReview.hasAction() is false";
  } else if (firstSession) {
    failingCondition = "first session - never prompt on first session";
  } else if (lifetimeScans == null || lifetimeScans < MIN_LIFETIME_SCANS) {
    failingCondition = `lifetime scans ${lifetimeScans ?? "unknown"} < ${MIN_LIFETIME_SCANS}`;
  } else if (lastAskedAt) {
    const daysSince = (Date.now() - new Date(lastAskedAt).getTime()) / 86400000;
    if (daysSince < COOLDOWN_DAYS) {
      failingCondition = `last asked ${Math.floor(daysSince)}d ago - < ${COOLDOWN_DAYS}d cooldown`;
    }
  }

  _lastDebugState = {
    eligible: failingCondition == null,
    failingCondition,
    lastAskedAt,
    lifetimeScans,
    isAvailable,
    trigger,
    checkedAt: new Date().toISOString(),
  };
  return _lastDebugState;
}

// Side-effect-free - safe to call on every owner-only render to keep the
// debug readout live, never consumes one of the OS's limited review-prompt
// slots and never writes last-asked.
export async function evaluateReview(token: string, trigger: ReviewTrigger = "verdict"): Promise<ReviewDebugState> {
  return evaluate(token, trigger);
}

// The real thing: re-evaluates, and ONLY if eligible actually opens the
// native review modal and stamps last-asked. Call sites apply their own
// REVIEW_PROMPT_DELAY_MS delay (via setTimeout) before calling this, so the
// eligibility check itself always reflects the moment the prompt would
// actually show, not the moment the triggering event fired.
export async function requestReviewIfEligible(token: string, trigger: ReviewTrigger): Promise<ReviewDebugState> {
  const state = await evaluate(token, trigger);
  if (!state.eligible || !StoreReview) return state;
  try {
    await StoreReview.requestReview();
    const now = new Date().toISOString();
    await AsyncStorage.setItem(LAST_ASKED_KEY, now);
    _lastDebugState = { ..._lastDebugState, lastAskedAt: now };
  } catch {}
  return _lastDebugState;
}
