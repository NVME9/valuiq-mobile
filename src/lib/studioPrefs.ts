// studioPrefs.ts — on-device personalization for the Share Studio: the
// handle and the last-chosen hook. Remembered in AsyncStorage - the handle
// is OFF by default until the user explicitly turns it on (per the card
// spec), while the hook defaults ON (DEFAULT_HOOK) since "Would you flip
// it?" is the product's default pitch. look/format/crop prefs are gone
// along with the on-device card drawing they used to configure.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_HOOK, DEFAULT_PHOTO_MODE, DEFAULT_PHOTO_ON, PhotoMode } from "./shareStudio";

export interface StudioPrefs {
  handleEnabled: boolean; // must be explicitly turned on - a saved handle string alone never shows it
  handle: string;
  hook: string | null; // last-chosen hook (preset or custom text) - null means the user explicitly picked "None"
  // Photo mode only - zoom/focus are deliberately session-only (never saved).
  // Optional (older saved blobs predate this field) - absence means
  // DEFAULT_PHOTO_MODE, same "missing key = fresh-install default" rule
  // `hook` already follows above.
  photoMode?: PhotoMode;
  // PHOTO ON/OFF (optional - older saved blobs predate this field, absence
  // means DEFAULT_PHOTO_ON, same convention as photoMode above). A row with
  // no photo at all always opens off regardless of this saved value - see
  // ShareStudio.tsx's own hasPhoto gating.
  photoOn?: boolean;
  // ACCENT IS DELIBERATELY NEVER PERSISTED (v5, founder device bug): a lime
  // swatch picked in an earlier session used to be restored on the next
  // open and silently override the verdict color - a PASS/red card could
  // render with a LIME hero because a stale saved accent outlived the scan
  // that picked it. Every open now starts at Auto (the tone color); within
  // a session a picked swatch applies to hero+stamp only until the Studio
  // closes. No `accent` field exists on this interface any more, and
  // loadStudioPrefs/saveStudioPrefs never read or write one - even a legacy
  // saved blob that still has an `accent` key from before this fix is
  // simply never looked at.
}

const STORAGE_KEY = "@valuiq_share_studio_prefs";

// INVITE LINK DEFAULT (2026-12-02, invite-friends growth loop): a device
// that has never touched the handle control gets the user's own invite
// link as the footer text, shown by default (not just seeded off) - this
// is the one piece of the approved share-card design that's allowed to
// start "on" with no tap, since it's how the sold-data-backed card itself
// carries the referral loop (see deal-ai-pro/lib/referrals.ts). A
// displayName-derived "@handle" has no such urgency and stays off by
// default, same as before. Falls back to the old @handle behavior when no
// invite link is available yet (e.g. the fetch hasn't resolved).
function defaultHandle(displayName?: string | null, inviteLink?: string | null): string {
  if (inviteLink) return inviteLink;
  if (!displayName) return "";
  const slug = displayName.trim().replace(/\s+/g, "").replace(/[^A-Za-z0-9_]/g, "");
  return slug ? `@${slug}` : "";
}
function defaultHandleEnabled(inviteLink?: string | null): boolean {
  return !!inviteLink;
}

// `fallbackDisplayName`/`fallbackInviteLink` only seed the handle TEXT (and,
// for the invite link only, the toggle itself) the first time this device
// opens the Studio with no relevant saved preference yet - once the user
// has ever explicitly saved a handleEnabled value, THEIRS always wins,
// invite link or not.
export async function loadStudioPrefs(fallbackDisplayName?: string | null, fallbackInviteLink?: string | null): Promise<StudioPrefs> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // `hook` only existed in prefs blobs written AFTER this field was
      // added - its absence (an older saved blob) means "never chosen yet",
      // which defaults to DEFAULT_HOOK, same as a fresh install. A PRESENT
      // but null value is the user's own explicit "None" choice and must be
      // honored, not treated as "missing."
      const hasHook = !!parsed && Object.prototype.hasOwnProperty.call(parsed, "hook");
      return {
        handleEnabled: typeof parsed?.handleEnabled === "boolean" ? parsed.handleEnabled : defaultHandleEnabled(fallbackInviteLink),
        handle: typeof parsed?.handle === "string" ? parsed.handle : defaultHandle(fallbackDisplayName, fallbackInviteLink),
        hook: hasHook ? (typeof parsed.hook === "string" ? parsed.hook : null) : DEFAULT_HOOK,
        photoMode: parsed?.photoMode === "fill" ? "fill" : DEFAULT_PHOTO_MODE,
        photoOn: typeof parsed?.photoOn === "boolean" ? parsed.photoOn : DEFAULT_PHOTO_ON,
        // `parsed.accent` is intentionally never read, even when a legacy
        // saved blob still carries one - see this file's header comment.
      };
    }
  } catch {}
  return {
    handleEnabled: defaultHandleEnabled(fallbackInviteLink),
    handle: defaultHandle(fallbackDisplayName, fallbackInviteLink),
    hook: DEFAULT_HOOK,
    photoMode: DEFAULT_PHOTO_MODE,
    photoOn: DEFAULT_PHOTO_ON,
  };
}

export async function saveStudioPrefs(prefs: StudioPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}
