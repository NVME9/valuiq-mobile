// purchasesIdentity.test.ts (feat/paywall-events bugfix) — covers the
// RevenueCat identity logic in lib/purchases.ts: configurePurchases must
// never configure with an undefined/anonymous user id, must logIn once a
// real id becomes known, and must log out/in on an account change.
jest.mock("../api", () => ({ API_BASE: "https://api.test" }));
jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn().mockResolvedValue({ customerInfo: {}, created: false }),
    logOut: jest.fn().mockResolvedValue({}),
    getAppUserID: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    getCustomerInfo: jest.fn(),
    getOfferings: jest.fn(),
  },
}));

import Purchases from "react-native-purchases";
import {
  configurePurchases,
  isIdentified,
  getAppUserIdShort,
  __resetPurchasesStateForTests,
} from "../purchases";

describe("configurePurchases identity handling", () => {
  beforeEach(() => {
    __resetPurchasesStateForTests();
    jest.clearAllMocks();
  });

  test("never calls Purchases.configure when the user id is undefined", async () => {
    await configurePurchases(undefined);
    expect(Purchases.configure).not.toHaveBeenCalled();
    expect(isIdentified(undefined)).toBe(false);
  });

  test("configures with the real user id on first call once it's known", async () => {
    await configurePurchases("user-123");
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(Purchases.configure).toHaveBeenCalledWith(
      expect.objectContaining({ appUserID: "user-123" })
    );
    expect(isIdentified("user-123")).toBe(true);
  });

  test("a later call with the same user id is a no-op (doesn't re-configure or re-logIn)", async () => {
    await configurePurchases("user-123");
    await configurePurchases("user-123");
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(Purchases.logIn).not.toHaveBeenCalled();
  });

  test("calling again with undefined after being identified doesn't reset or reconfigure", async () => {
    await configurePurchases("user-123");
    await configurePurchases(undefined);
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(isIdentified("user-123")).toBe(true);
  });

  test("switching to a different account logs out then logs in as the new user", async () => {
    await configurePurchases("user-123");
    await configurePurchases("user-456");

    expect(Purchases.logOut).toHaveBeenCalledTimes(1);
    expect(Purchases.logIn).toHaveBeenCalledWith("user-456");
    expect(isIdentified("user-456")).toBe(true);
    expect(isIdentified("user-123")).toBe(false);
  });

  test("if logIn throws during an account switch, identity is left as not-yet-identified for the new user so a later call retries", async () => {
    await configurePurchases("user-123");
    (Purchases.logIn as jest.Mock).mockRejectedValueOnce(new Error("network"));
    await configurePurchases("user-456");

    expect(isIdentified("user-456")).toBe(false);
    expect(isIdentified("user-123")).toBe(false); // old identity was already cleared by logOut

    // A retry should call logIn again and succeed this time.
    (Purchases.logIn as jest.Mock).mockResolvedValueOnce({ customerInfo: {}, created: false });
    await configurePurchases("user-456");
    expect(isIdentified("user-456")).toBe(true);
  });

  test("getAppUserIdShort returns only the first 8 chars, and null on failure", async () => {
    (Purchases.getAppUserID as jest.Mock).mockResolvedValueOnce("abcdefgh12345");
    expect(await getAppUserIdShort()).toBe("abcdefgh");

    (Purchases.getAppUserID as jest.Mock).mockRejectedValueOnce(new Error("nope"));
    expect(await getAppUserIdShort()).toBeNull();
  });
});
