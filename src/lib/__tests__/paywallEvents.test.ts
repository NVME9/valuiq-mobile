// paywallEvents.test.ts (feat/paywall-events) — coverage for the new
// purchase-funnel events logEvent sends: paywall_view, paywall_cta_tap,
// purchase_started, purchase_cancelled, purchase_succeeded, purchase_failed,
// restore_tapped, restore_succeeded. Asserts the exact POST body logEvent
// sends to /api/events for each - token/event/props, matching what
// deal-ai-pro's app/api/events/route.ts reads off `body`.
//
// api.ts itself pulls in supabase/apple-auth/web-browser/image-manipulator -
// none of which logEvent touches - so those are stubbed the same way
// shareCardApi.test.ts stubs "../api" for normalizePhotoOrientation: keep
// this suite from needing a real Supabase project or native module shims.
jest.mock("../supabase", () => ({ supabase: {} }));
jest.mock("expo-apple-authentication", () => ({}));
jest.mock("expo-web-browser", () => ({}));
jest.mock("expo-image-manipulator", () => ({}));

import { logEvent } from "../api";

const PAYWALL_EVENTS = [
  "paywall_view",
  "paywall_cta_tap",
  "purchase_started",
  "purchase_cancelled",
  "purchase_succeeded",
  "purchase_failed",
  "restore_tapped",
  "restore_succeeded",
] as const;

describe("logEvent - paywall/purchase funnel", () => {
  let mockFetch: jest.Mock;

  beforeEach(() => {
    mockFetch = jest.fn().mockResolvedValue({ json: async () => ({ success: true }) });
    (global as any).fetch = mockFetch;
  });

  test.each(PAYWALL_EVENTS)("sends %s as {token, event, props} JSON to /api/events", async (event) => {
    const props = { tier: "pro", period: "monthly" };
    await logEvent("tok_123", event, props);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toMatch(/\/api\/events$/);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual({ token: "tok_123", event, props });
  });

  test("purchase_failed carries only an error code, no message/PII", async () => {
    await logEvent("tok_123", "purchase_failed", { tier: "pro", errorCode: "2" });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.props).toEqual({ tier: "pro", errorCode: "2" });
    expect(body.props.message).toBeUndefined();
    expect(body.props.email).toBeUndefined();
  });

  test("never throws when the network call fails (best-effort contract)", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline"));
    await expect(logEvent("tok_123", "purchase_started", { tier: "pro" })).resolves.toBeUndefined();
  });

  test("defaults props to {} when omitted", async () => {
    await logEvent("tok_123", "restore_tapped");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.props).toEqual({});
  });
});
