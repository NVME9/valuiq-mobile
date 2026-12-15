// purchasesSync.test.ts (feat/paywall-events bugfix) — covers the
// set-plan-iap retry/backoff logic in lib/purchases.ts: a non-2xx or
// missing-plan response must be treated as pending and retried with
// backoff (2s/5s/10s/20s), never as an immediate "free"/failure, and the
// underlying Apple/RC purchase must never be re-triggered by a retry.
jest.mock("../api", () => ({ API_BASE: "https://api.test" }));
jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    getCustomerInfo: jest.fn(),
    configure: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(),
    getAppUserID: jest.fn(),
    getOfferings: jest.fn(),
  },
}));

import Purchases from "react-native-purchases";
import { syncPlanToBackend, purchasePackage, restorePurchases } from "../purchases";

function customerInfo(overrides: Partial<any> = {}) {
  return {
    entitlements: { active: { "ValuIQ Pro": { productIdentifier: "com.valuiq.pro.monthly" } } },
    activeSubscriptions: ["com.valuiq.pro.monthly"],
    allPurchasedProductIdentifiers: ["com.valuiq.pro.monthly"],
    ...overrides,
  } as any;
}

function jsonResponse(status: number, body: any) {
  return { status, json: async () => body };
}

describe("syncPlanToBackend retry/backoff", () => {
  let mockFetch: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockFetch = jest.fn();
    (global as any).fetch = mockFetch;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("succeeds immediately on a 2xx response with a plan", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { plan: "pro" }));
    const outcome = await syncPlanToBackend("tok", customerInfo());
    expect(outcome).toEqual({ plan: "pro", status: "success", attempts: 1, lastHttpStatus: 200 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test("treats a 502 as pending, retries with 2s/5s/10s/20s backoff, then succeeds", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse(502, {})) // no plan field at all
      .mockResolvedValueOnce(jsonResponse(502, {}))
      .mockResolvedValueOnce(jsonResponse(200, { plan: "pro" }));

    const onPending = jest.fn();
    const promise = syncPlanToBackend("tok", customerInfo(), onPending);

    // 1st attempt fires synchronously (microtask), then waits 2s.
    await jest.advanceTimersByTimeAsync(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(onPending).toHaveBeenNthCalledWith(1, 1, 502);

    await jest.advanceTimersByTimeAsync(2000);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(onPending).toHaveBeenNthCalledWith(2, 2, 502);

    await jest.advanceTimersByTimeAsync(5000);
    expect(mockFetch).toHaveBeenCalledTimes(3);

    const outcome = await promise;
    expect(outcome).toEqual({ plan: "pro", status: "success", attempts: 3, lastHttpStatus: 200 });
  });

  test("treats a 2xx response with a missing plan field as pending too", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse(200, {})) // success HTTP status, but no plan
      .mockResolvedValueOnce(jsonResponse(200, { plan: "free" }));

    const promise = syncPlanToBackend("tok", customerInfo());
    await jest.advanceTimersByTimeAsync(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    const outcome = await promise;
    // plan "free" explicitly returned on a 2xx is a real, definitive answer.
    expect(outcome).toEqual({ plan: "free", status: "success", attempts: 2, lastHttpStatus: 200 });
  });

  test("reports status 'failed' only after every retry (2s,5s,10s,20s) is exhausted", async () => {
    mockFetch.mockResolvedValue(jsonResponse(502, {}));
    const onPending = jest.fn();
    const promise = syncPlanToBackend("tok", customerInfo(), onPending);

    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(2000);
    await jest.advanceTimersByTimeAsync(5000);
    await jest.advanceTimersByTimeAsync(10000);
    await jest.advanceTimersByTimeAsync(20000);

    const outcome = await promise;
    expect(mockFetch).toHaveBeenCalledTimes(5);
    expect(outcome).toEqual({ plan: "free", status: "failed", attempts: 5, lastHttpStatus: 502 });
    expect(onPending).toHaveBeenCalledTimes(4);
  });

  test("a network-level throw (no response at all) is also treated as pending, not failure", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(jsonResponse(200, { plan: "seller" }));
    const promise = syncPlanToBackend("tok", customerInfo());
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(2000);
    const outcome = await promise;
    expect(outcome).toEqual({ plan: "seller", status: "success", attempts: 2, lastHttpStatus: 200 });
  });

  test("purchasePackage never re-invokes Purchases.purchasePackage across sync retries", async () => {
    (Purchases.purchasePackage as jest.Mock).mockResolvedValueOnce({ customerInfo: customerInfo() });
    mockFetch
      .mockResolvedValueOnce(jsonResponse(502, {}))
      .mockResolvedValueOnce(jsonResponse(200, { plan: "pro" }));

    const promise = purchasePackage("tok", { identifier: "pkg" } as any);
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(2000);
    const result = await promise;

    expect(Purchases.purchasePackage).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ plan: "pro", syncStatus: "success", attempts: 2, lastHttpStatus: 200 });
  });

  test("purchasePackage surfaces a 'failed' syncStatus (not a thrown error) once retries exhaust, so the charge is never implied lost", async () => {
    (Purchases.purchasePackage as jest.Mock).mockResolvedValueOnce({ customerInfo: customerInfo() });
    mockFetch.mockResolvedValue(jsonResponse(502, {}));

    const promise = purchasePackage("tok", { identifier: "pkg" } as any);
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(2000);
    await jest.advanceTimersByTimeAsync(5000);
    await jest.advanceTimersByTimeAsync(10000);
    await jest.advanceTimersByTimeAsync(20000);
    const result = await promise;

    expect(result.syncStatus).toBe("failed");
    expect(result.plan).toBe("free");
    expect(Purchases.purchasePackage).toHaveBeenCalledTimes(1);
  });

  test("purchasePackage still returns {cancelled:true} on userCancelled without ever calling the backend", async () => {
    (Purchases.purchasePackage as jest.Mock).mockRejectedValueOnce({ userCancelled: true });
    const result = await purchasePackage("tok", { identifier: "pkg" } as any);
    expect(result).toEqual({ plan: "free", cancelled: true, cancelStep: "payment_sheet", errorCode: null });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test("restorePurchases retries the same way and reports a SyncOutcome", async () => {
    (Purchases.restorePurchases as jest.Mock).mockResolvedValueOnce(customerInfo());
    mockFetch
      .mockResolvedValueOnce(jsonResponse(502, {}))
      .mockResolvedValueOnce(jsonResponse(200, { plan: "pro" }));

    const promise = restorePurchases("tok");
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(2000);
    const outcome = await promise;

    expect(outcome).toEqual({ plan: "pro", status: "success", attempts: 2, lastHttpStatus: 200 });
  });
});
