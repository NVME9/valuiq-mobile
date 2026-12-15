import React, { useState, useEffect } from "react";
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, StatusBar, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { C } from "../lib/theme";
import { API_BASE, logEvent } from "../lib/api";
import { configurePurchases, isIdentified, getAppUserIdShort, getOfferings, purchasePackage, restorePurchases, refreshEntitlements } from "../lib/purchases";

interface Props {
  token: string; plan: string; userId?: string;
  onNavigate: (s: string, data?: any) => void; onBack?: () => void;
  // MEASUREMENT (2026-10-21, renamed `trigger`->`source` feat/paywall-
  // visibility): where the viewer was sent from ("scan_limit", "locked_card",
  // "locked_profit", "auto_locked_profit", "dashboard_nudge", "locked_tool",
  // "profile", "thrift_run", ...). Wired through App.tsx's navData now (see
  // that file's SCREENS["upgrade"]) - every onNavigate("upgrade", ...) call
  // site across the app passes one. Falls back to "unknown" rather than
  // silently not logging at all.
  source?: string;
}

// Exported so other screens that show their own "locked" paywall CTA
// (ScannerScreen's locked-profit row) can read the real price copy off this
// one source instead of hardcoding a second copy that can drift from it.
export const PLANS = [
  {
    id:"free", tierLabel:"FREE", label:"Free", price:"$0", sub:"Forever free", color:C.text3,
    headline:"See what you've been missing",
    pitch:"5 free full scans to start, then 10 scans a month, no credit card. Most users find their first profitable flip within 3 scans.",
    badge:null,
    features:["10 scans per month","3 Price Battles per month","Community feed","Basic profit calculator"],
    missing:["More scans","Thrift Run","Death Pile"],
    cta:null, priceId_monthly:null, priceId_annual:null },
  {
    id:"seller", tierLabel:"SELLER", label:"💪 Seller", price:"$14.99", sub:"/month", color:C.green,
    annualPrice:"$109", annualSub:"/year", annualSavings:"Save $71",
    headline:"For resellers who flip every week",
    pitch:"One profitable flip pays for 3 months. 30 scans, Thrift Run, Death Pile, Auto-Relist, Hot Now.",
    badge:"MOST POPULAR", badgeBg:C.green,
    features:[
      "30 scans per month",
      "10 Price Battles per month",
      "Thrift Run — 5 sessions/month",
      "Death Pile Rescue — 5/month",
      "Auto-Relist — 20 listings/month",
      "Hot Right Now — weekly trends",
      "Inventory — up to 50 items",
    ],
    missing:["Unlimited scans","Manifest Beast","AI tools"],
    cta:"Start Selling More →",
    priceId_monthly:"price_1TamT5Da11MSShNkgUW0ddQM",
    priceId_annual:"price_1Tan7yDa11MSShNkcqT3l3MX" },
  {
    id:"pro", tierLabel:"PRO", label:"🔥 Pro", price:"$34.99", sub:"/month", color:C.orange,
    annualPrice:"$259", annualSub:"/year", annualSavings:"Save $161",
    headline:"Where serious money is made",
    pitch:"Unlimited scans plus the full Specialty Scanner for sneakers, watches, handbags, trading cards and more. Dealer-grade appraisals on every category.",
    badge:"RECOMMENDED", badgeBg:C.orange,
    features:[
      "Unlimited scans",
      "Unlimited Price Battles",
      "Manifest Beast - score whole lots",
      "🎯 Specialty Scanner — unlimited",
      "📈 Arbitrage Finder — unlimited",
      "🧠 AI Coach + Profit Tracker",
      "⚡ True Hourly Rate (AI)",
      "⚡ Max Value Finder (AI)",
      "⚡ Safe To Sell (AI)",
      "⚡ Trend Predictor (AI)",
      "⚡ Flip Content Studio (AI)",
      "⚡ Return Rate Predictor (AI)",
    ],
    missing:[],
    cta:"Unlock Pro →",
    priceId_monthly:"price_1TamU7Da11MSShNkVbs7o6Pf",
    priceId_annual:"price_1Tan96Da11MSShNknDTWp54n" },
  {
    id:"lifetime", tierLabel:"LIFETIME", label:"Lifetime", price:"$149", sub:"one-time", color:C.yellow,
    regularPrice:"$497",
    headline:"Pay once. Everything forever.",
    pitch:"One payment locks in full access - every tool in Titan, every future feature, no monthly fees ever. Capped at the first 100 founders, then it becomes $497.",
    badge:"EARLY BIRD", badgeBg:C.yellow, earlyBird:true,
    urgency:"Only available until 100 founders",
    features:[
      "Everything in Titan - forever",
      "All business tools (Manifest Beast, Vendor Intel, CFO)",
      "Every future feature, no monthly fees",
      "Founder pricing locked permanently",
    ],
    missing:[],
    cta:"Become a Founder" },
];

// PURCHASE TRAIL FIX (feat/paywall-visibility-props): shared helpers so
// paywall_view, paywall_cta_tap, purchase_started, purchase_succeeded and
// purchase_cancelled all log the same RevenueCat identifiers instead of
// each event computing (or skipping) its own copy.
function productIdForPlan(planId: string, billing: "monthly" | "annual"): string {
  return (
    planId === "titan" ? `com.valuiq.titan.${billing === "annual" ? "annual" : "monthly"}` :
    planId === "pro" ? `com.valuiq.pro.${billing === "annual" ? "annual" : "monthly"}` :
    planId === "seller" ? `com.valuiq.seller.${billing === "annual" ? "annual" : "monthly"}` :
    planId === "lifetime" ? "com.valuiq.lifetime" : ""
  );
}

function findPackage(offering: any, planId: string, wanted: string): any {
  return offering?.availablePackages?.find((pk: any) => pk.product?.identifier === wanted)
    || offering?.availablePackages?.find((pk: any) => (pk.product?.identifier || "").includes(planId));
}

// package.identifier (RC's own id for the package), the product id actually
// requested, and product.priceString - the localized price Apple/Google
// returned for that product, as opposed to our hardcoded PLANS copy above.
function packageProps(pkg: any, fallbackProductId: string) {
  return {
    packageIdentifier: pkg?.identifier ?? null,
    productId: pkg?.product?.identifier ?? fallbackProductId,
    price: pkg?.product?.priceString ?? null,
  };
}

interface PurchaseDebug {
  productId: string;
  offeringFound: boolean;
  packageCount: number;
  errorCode: string | null;
  syncAttempts?: number;
  lastHttpStatus?: number | null;
  rcUserId?: string | null;
}

export default function UpgradeScreen({ token, plan, userId, onNavigate, onBack, source }: Props) {
  const [billing, setBilling] = useState<"monthly"|"annual">("monthly");
  const [openFaq, setOpenFaq] = useState<number|null>(null);
  const [loading, setLoading] = useState<string|null>(null);
  // PAYWALL DIAGNOSTICS (feat/paywall-events) - last purchase attempt's
  // outcome, shown on-screen (not just in an Alert) so a failing sandbox
  // purchase can be diagnosed from a screenshot. See s.debugBox below and
  // the long-press-title footer readout.
  const [debug, setDebug] = useState<PurchaseDebug | null>(null);
  const [debugVisible, setDebugVisible] = useState(false);
  // IDENTITY FIX (feat/paywall-events bugfix): gates the purchase/restore
  // buttons until RevenueCat is actually configured+identified as this
  // user - see configurePurchases()/isIdentified() in lib/purchases. Stays
  // false (buttons show "Loading...") whenever userId isn't known yet, so
  // a purchase can never happen anonymously.
  const [identityReady, setIdentityReady] = useState(false);
  // "Finishing your upgrade..." shown while the post-purchase backend sync
  // is retrying (set-plan-iap pending/non-2xx) - never implies the charge
  // itself failed.
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  // PURCHASE TRAIL FIX (feat/paywall-visibility-props): the offering
  // fetched once up front so paywall_view (and any CTA tap before a
  // purchase attempt re-fetches its own copy) can report the real RC
  // package/product/price instead of "unknown"/"—".
  const [initialOffering, setInitialOffering] = useState<any>(null);

  // MEASUREMENT (2026-10-21, FIXED feat/paywall-visibility 2026-11-27) -
  // once per mount, ONE row, not one per purchasable tier. This used to
  // forEach over every tier with a `cta` (seller/pro/lifetime = 3 calls),
  // which meant "3 paywall_view rows in 30 days" in app_events could be a
  // SINGLE real screen open, not three - see the paywall-visibility audit.
  // `tiers` carries the same "which tiers were on screen" info as a single
  // array prop instead, so no measurement signal is lost.
  useEffect(() => {
    (async () => {
      let offeringResult = await getOfferings();
      if (!offeringResult.offering) offeringResult = await getOfferings();
      setInitialOffering(offeringResult.offering);
      const tiers = PLANS.filter(p => p.cta).map(p => p.id);
      const packages = tiers.map((id) => {
        const period = id === "lifetime" ? "one_time" : "monthly"; // initial billing toggle state
        const wanted = productIdForPlan(id, "monthly");
        const pkg = findPackage(offeringResult.offering, id, wanted);
        return { tier: id, period, ...packageProps(pkg, wanted) };
      });
      logEvent(token, "paywall_view", { tiers, source: source || "unknown", packages });
    })();
  }, []);

  const isPaid = plan !== "free";
  const isCurrent = (id: string) => plan === id;
  // IDENTITY LINK FIX (2026-10-13, MEASURED: this call never passed an
  // appUserId - RevenueCat silently assigned its own random anonymous id,
  // which the server has no way to map back to a Supabase user. Passing the
  // real Supabase user id here is what makes GET /v1/subscribers/{id} on the
  // server (app/api/set-plan-iap) able to look this purchase up at all - see
  // that route's own header comment.
  React.useEffect(() => {
    let cancelled = false;
    setIdentityReady(false);
    (async () => {
      try {
        await configurePurchases(userId || undefined);
      } catch {}
      if (cancelled) return;
      setIdentityReady(isIdentified(userId || undefined));
      refreshEntitlements(token);
    })();
    return () => { cancelled = true; };
  }, [userId, token]);

  async function subscribe(priceId: string, planId: string) {
    // Native Apple In-App Purchase via RevenueCat (no external checkout).
    if (planId === "free") return;
    if (!identityReady) return; // CTA is disabled for this too; belt-and-suspenders.
    setLoading(planId);
    setSyncNotice(null);
    const wanted = productIdForPlan(planId, billing);
    // Best-effort package info from the offering fetched at mount - the
    // fresh re-fetch below (RETRY ONCE) hasn't happened yet at this point,
    // so this can be a beat stale but is still real RC data, not "unknown".
    logEvent(token, "purchase_started", { tier: planId, period: billing, ...packageProps(findPackage(initialOffering, planId, wanted), wanted) });
    // Tracked outside the try so the catch block's debug readout (a real
    // RevenueCat throw, e.g. mid-purchasePackage) still reports what was
    // actually found before the failure, not a bogus/NaN placeholder.
    let offeringFound = false;
    let packageCount = 0;
    try {
      // RETRY ONCE (feat/paywall-visibility, item 5): RC is sometimes still
      // warming up the instant a tap lands right after the screen mounted -
      // one immediate retry before giving up turns a chunk of those into a
      // real offering instead of an on-screen "still loading" dead end.
      let offeringResult = await getOfferings();
      if (!offeringResult.offering) offeringResult = await getOfferings();
      offeringFound = !!offeringResult.offering;
      packageCount = offeringResult.offering?.availablePackages?.length ?? 0;
      setInitialOffering(offeringResult.offering);
      if (!offeringResult.offering) {
        // ON-SCREEN READOUT, NOT JUST THE ALERT (item 5) - Nate debugs from
        // screenshots, not console logs; the Alert disappears the moment
        // it's dismissed, this errorCode stays in s.debugBox/the footer
        // readout below until the next attempt.
        const reason = offeringResult.error || "no current offering configured";
        setDebug({ productId: wanted, offeringFound: false, packageCount: 0, errorCode: `RevenueCat offerings: null — ${reason}` });
        logEvent(token, "purchase_failed", { tier: planId, errorCode: "no_offering" });
        Alert.alert("Plans still loading", `Product requested: ${wanted}\nOffering found: no\nTry again in a moment.`);
        setLoading(null); return;
      }
      const offering = offeringResult.offering;
      const pkg = findPackage(offering, planId, wanted);
      if (!pkg) {
        setDebug({ productId: wanted, offeringFound: true, packageCount, errorCode: "no_matching_package" });
        logEvent(token, "purchase_failed", { tier: planId, errorCode: "no_matching_package" });
        Alert.alert("Plan unavailable", `Product requested: ${wanted}\nOffering found: yes\nPackages found: ${packageCount}\nNone matched this plan.`);
        setLoading(null); return;
      }
      const res = await purchasePackage(token, pkg, (attempt, httpStatus) => {
        // Retrying the backend sync only - the Apple/RC charge already
        // happened and is never re-triggered here.
        setSyncNotice("Finishing your upgrade...");
        setDebug(d => ({
          ...(d || { productId: wanted, offeringFound: true, packageCount, errorCode: null }),
          syncAttempts: attempt,
          lastHttpStatus: httpStatus,
        }));
      });
      setSyncNotice(null);
      if (res.cancelled) {
        setDebug({ productId: wanted, offeringFound: true, packageCount, errorCode: null });
        // step: where the cancellation happened (payment sheet vs. some RC
        // error code) - see purchasePackage's cancelStep in lib/purchases.
        logEvent(token, "purchase_cancelled", {
          tier: planId, period: billing, step: res.cancelStep || "unknown", errorCode: res.errorCode ?? null,
          ...packageProps(pkg, wanted),
        });
        setLoading(null); return;
      }
      const rcUserId = await getAppUserIdShort();
      if (res.syncStatus === "success" && res.plan && res.plan !== "free") {
        setDebug({ productId: wanted, offeringFound: true, packageCount, errorCode: null, syncAttempts: res.attempts, lastHttpStatus: res.lastHttpStatus, rcUserId });
        logEvent(token, "purchase_succeeded", { tier: planId, period: billing, ...packageProps(pkg, wanted) });
        Alert.alert("You're in!", "Your plan is now active. Enjoy ValuIQ!", [
          { text: "OK", onPress: () => onNavigate("dashboard") }
        ]);
      } else if (res.syncStatus === "failed") {
        // Every retry (2s/5s/10s/20s) is exhausted - the charge went
        // through (purchasePackage only gets here after a real RC
        // purchase succeeded), we just couldn't confirm it with our
        // server yet. Never tell the user it was lost.
        const errorCode = `sync_failed_${res.lastHttpStatus ?? "network"}`;
        setDebug({ productId: wanted, offeringFound: true, packageCount, errorCode, syncAttempts: res.attempts, lastHttpStatus: res.lastHttpStatus, rcUserId });
        logEvent(token, "purchase_failed", { tier: planId, errorCode });
        Alert.alert(
          "Purchase received",
          "Your purchase went through. Confirming it with our server is taking longer than usual - please wait a minute and reopen the app, or tap Restore Purchases."
        );
      } else {
        setDebug({ productId: wanted, offeringFound: true, packageCount, errorCode: "sync_returned_free", syncAttempts: res.attempts, lastHttpStatus: res.lastHttpStatus, rcUserId });
        logEvent(token, "purchase_failed", { tier: planId, errorCode: "sync_returned_free" });
        Alert.alert("Purchase issue", "We couldn't confirm the purchase. If you were charged, tap Restore Purchases.");
      }
    } catch (e: any) {
      setSyncNotice(null);
      const errorCode = e?.code != null ? String(e.code) : "unknown_error";
      setDebug({ productId: wanted, offeringFound, packageCount, errorCode });
      logEvent(token, "purchase_failed", { tier: planId, errorCode });
      Alert.alert("Purchase failed", `${e?.message || "Please try again."}\nError code: ${errorCode}`);
    }
    setLoading(null);
  }

  async function handleRestore() {
    if (!identityReady) return;
    setLoading("restore");
    logEvent(token, "restore_tapped", {});
    try {
      const outcome = await restorePurchases(token, () => setSyncNotice("Finishing your upgrade..."));
      setSyncNotice(null);
      if (outcome.status === "success" && outcome.plan && outcome.plan !== "free") {
        logEvent(token, "restore_succeeded", { tier: outcome.plan });
        Alert.alert("Restored", "Your plan is active again.", [
          { text: "OK", onPress: () => onNavigate("dashboard") }
        ]);
      } else if (outcome.status === "failed") {
        Alert.alert("Still checking", "We couldn't confirm with our server yet. Please wait a minute and try Restore Purchases again.");
      } else {
        Alert.alert("Nothing to restore", "We didn't find a previous purchase on this Apple ID.");
      }
    } catch (e: any) {
      setSyncNotice(null);
      Alert.alert("Restore failed", e?.message || "Please try again.");
    }
    setLoading(null);
  }

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
      <View style={s.nav}>
        <TouchableOpacity style={s.backBtn} onPress={onBack||(() => onNavigate("dashboard"))}>
          <Text style={s.backTxt} numberOfLines={1}>{"\u2039"} Back</Text>
        </TouchableOpacity>
        {/* DIAGNOSTICS (feat/paywall-events): long-press reveals the same
            purchase debug readout shown below the toggle row, in the
            footer, so Nate can open it on his own phone post-attempt. */}
        <Text style={s.navTitle} onLongPress={() => setDebugVisible(v => !v)}>Choose Your Plan</Text>
        <View style={{width:36}}/>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* PLAN GATING (2026-10-21): the one concrete, specific reason a
            free user who just tapped a locked "Max buy" row ends up here -
            see ScannerScreen.tsx/ProfitFlexHero.tsx's maxBuyLocked row. */}
        <Text style={s.maxBuyNote}>Paid plans show your Max buy on every item.</Text>
        <Text style={s.headline}>Upgrade ValuIQ</Text>
        <Text style={s.sub}>No contracts. Cancel anytime in Settings {'>'} Apple ID {'>'} Subscriptions.</Text>

        {/* PURCHASE DEBUG READOUT (feat/paywall-events): appears after the
            first purchase attempt this screen-mount, so a failing sandbox
            purchase can be diagnosed from a screenshot alone. */}
        {syncNotice && (
          <View style={s.debugBox}>
            <Text style={s.debugTxt}>{syncNotice}</Text>
          </View>
        )}

        {debug && (
          <View style={s.debugBox}>
            <Text style={s.debugTxt}>
              DEBUG product={debug.productId || "(none)"} offering={debug.offeringFound ? "yes" : "no"} packages={debug.packageCount} error={debug.errorCode || "none"} syncAttempts={debug.syncAttempts ?? "-"} lastHttpStatus={debug.lastHttpStatus ?? "-"} rcUserId={debug.rcUserId || "-"}
            </Text>
          </View>
        )}

        {/* Monthly / Annual toggle */}
        <View style={s.toggleRow}>
          <TouchableOpacity
            style={[s.toggleBtn, billing==="monthly" && s.toggleActive]}
            onPress={() => setBilling("monthly")}
            activeOpacity={0.8}
          >
            <Text style={[s.toggleTxt, billing==="monthly" && s.toggleTxtActive]}>Monthly</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.toggleBtn, billing==="annual" && s.toggleActive]}
            onPress={() => setBilling("annual")}
            activeOpacity={0.8}
          >
            <Text style={[s.toggleTxt, billing==="annual" && s.toggleTxtActive]}>Annual</Text>
            <View style={s.toggleSaveBadge}><Text style={s.toggleSaveTxt}>SAVE</Text></View>
          </TouchableOpacity>
        </View>

        {/* RESTORE PURCHASES (Apple-required) */}
        <TouchableOpacity onPress={handleRestore} disabled={!!loading || !identityReady} style={s.restoreBtn}>
          <Text style={s.restoreTxt}>{!identityReady ? "Loading..." : loading==="restore" ? "Restoring..." : "Restore Purchases"}</Text>
        </TouchableOpacity>
        {/* ── PLAN, CARDS ── */}
        {PLANS.filter(p => !(p as any).comingSoon).map(p => {
          const cur = isCurrent(p.id);
          const showAnnual = billing==="annual" && p.id!=="free" && p.id!=="lifetime";
          const displayPrice = showAnnual ? (p as any).annualPrice : p.price;
          const displaySub   = showAnnual ? (p as any).annualSub   : p.sub;
          const priceId = showAnnual
            ? ((p as any).priceId_annual || (p as any).priceId_monthly)
            : (p as any).priceId_monthly;

          return (
            <View key={p.id} style={[
              s.card,
              {borderColor: p.badge ? p.color : p.color+"30"},
              p.badge && !cur && s.highlightCard,
              cur && s.currentCard,
              p.id==="titan" && s.businessCard,
            ]}>

              {/* Tier label at top */}
              <View style={[s.tierLabelRow, {backgroundColor: p.color+"20"}]}>
                <Text style={[s.tierLabel, {color: p.color}]}>{(p as any).tierLabel}</Text>
                {cur && <Text style={[s.tierStatusBadge, {backgroundColor:C.text3}]}>YOUR PLAN</Text>}
                {!cur && (p as any).badge && (
                  <Text style={[s.tierStatusBadge, {backgroundColor:(p as any).badgeBg, color: p.id==="lifetime"?"#000":"#000"}]}>
                    {(p as any).badge}
                  </Text>
                )}
              </View>

              {/* Urgency banner for early bird / founder */}
              {(p as any).urgency && !cur && (
                <View style={[s.urgencyBanner, {borderColor: p.color+"60", backgroundColor: p.color+"12"}]}>
                  <Text style={[s.urgencyTxt, {color: p.color}]}>{(p as any).urgency}</Text>
                </View>
              )}

              {/* Headline */}
              <Text style={[s.planHeadline, {color: p.color}]}>{(p as any).headline}</Text>
              <Text style={s.planPitch}>{(p as any).pitch}</Text>

              {/* Price */}
              <View style={s.priceRow}>
                <View style={s.priceLeft}>
                  {(p as any).regularPrice && (
                    <Text style={s.crossedPrice}>
                      {(p as any).regularPrice} regular
                    </Text>
                  )}
                  {showAnnual && (p as any).annualSavings && (
                    <Text style={s.crossedPrice}>${(parseFloat((p.price||"$0").replace("$",""))*12).toFixed(0)}/yr regular</Text>
                  )}
                  <Text style={[s.price, {color: p.color}]}>{displayPrice}</Text>
                  <Text style={s.priceSub}>{displaySub}</Text>
                  {showAnnual && (p as any).annualSavings && (
                    <View style={[s.savingsBadge, {backgroundColor: p.color+"25", borderColor: p.color+"50"}]}>
                      <Text style={[s.savingsTxt, {color: p.color}]}>{(p as any).annualSavings}</Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Features */}
              <View style={s.features}>
                {p.features.map((f,i) => (
                  <View key={i} style={s.featureRow}>
                    <Text style={[s.featureCheck, {color: p.color}]}>✓</Text>
                    <Text style={s.featureTxt}>{f}</Text>
                  </View>
                ))}
              </View>

              {/* CTA */}
              {p.cta && !cur && (
                <TouchableOpacity
                  style={[s.cta, {backgroundColor: p.color, opacity: (loading===p.id || !identityReady) ? 0.7 : 1}]}
                  onPress={() => {
                    const tapPeriod = p.id === "lifetime" ? "one_time" : billing;
                    const tapWanted = productIdForPlan(p.id, billing);
                    logEvent(token, "paywall_cta_tap", {
                      tier: p.id, period: tapPeriod,
                      ...packageProps(findPackage(initialOffering, p.id, tapWanted), tapWanted),
                    });
                    subscribe(priceId, p.id);
                  }}
                  disabled={!!loading || !identityReady}
                  activeOpacity={0.85}
                >
                  {!identityReady
                    ? <Text style={s.ctaTxt}>Loading...</Text>
                    : loading===p.id
                    ? <ActivityIndicator color="#000" size="small"/>
                    : <Text style={s.ctaTxt}>{p.cta}</Text>
                  }
                </TouchableOpacity>
              )}
              {cur && (
                <View style={[s.cta, {backgroundColor:C.surface}]}>
                  <Text style={[s.ctaTxt, {color:C.text3}]}>✓ Your Current Plan</Text>
                </View>
              )}
            </View>
          );
        })}

        
        {/* ── FAQ ── */}
        <View style={s.faqSection}>
          <Text style={s.faqTitle}>Common Questions</Text>
          {[
            { q:"Can I cancel anytime?", a:"Yes. Email team@getvaluiq.com and we cancel immediately. No penalties, no questions asked." },
            { q:"What happens to my data if I cancel?", a:"Your scan history and inventory stay in your account. You keep access until the end of your billing period." },
            { q:"Is the profit data accurate?", a:"ValuIQ uses real reseller sales data across platforms. Results are estimates — actual prices vary by condition, timing, and demand." },
            { q:"What does Lifetime include?", a:"Lifetime gives you everything in the Pro tier, one time, with no monthly fees." },
            { q:"Can I get a refund?", a:"Purchases are made through your Apple ID, so refunds are handled by Apple. Go to reportaproblem.apple.com, sign in, choose ValuIQ and request a refund. You can cancel a subscription any time in Settings > Apple ID > Subscriptions." },
          ].map((faq, i) => (
            <TouchableOpacity key={i} style={s.faqItem} onPress={() => setOpenFaq(openFaq === i ? null : i)} activeOpacity={0.8}>
              <View style={{flexDirection:"row", justifyContent:"space-between", alignItems:"center"}}>
                <Text style={[s.faqQ, {flex:1, marginBottom:0}]}>{faq.q}</Text>
                <Text style={{color:C.text4, fontSize:18, marginLeft:8}}>{openFaq === i ? "▲" : "▼"}</Text>
              </View>
              {openFaq === i && <Text style={[s.faqA, {marginTop:8}]}>{faq.a}</Text>}
            </TouchableOpacity>
          ))}
        </View>

<View style={s.footerBox}>
          <Text style={s.footerTerms}>
            Seller ($14.99/month) and Pro ($34.99/month) are auto-renewable subscriptions. Lifetime ($149) is a one-time purchase. Payment is charged to your Apple ID at confirmation. Subscriptions automatically renew at the same price unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your App Store account settings.
          </Text>
          <Text style={s.footerTxt}>
            <Text onPress={()=>require("react-native").Linking.openURL("https://www.getvaluiq.com/terms")} style={{color:C.green}}>Terms of Use (EULA)</Text>
            {"  |  "}
            <Text onPress={()=>require("react-native").Linking.openURL("https://www.getvaluiq.com/privacy")} style={{color:C.green}}>Privacy Policy</Text>
          </Text>
          <Text style={s.footerTxt}>
            <Text onPress={()=>require("react-native").Linking.openURL("mailto:team@getvaluiq.com")} style={{color:C.green}}>Contact Support</Text>
          </Text>
          {/* Same readout as s.debugBox above, reachable here via long-press
              on the nav title - so the footer can be screenshotted on
              Nate's own phone without having just triggered a failure. */}
          {debugVisible && (
            <Text style={s.debugTxt}>
              {debug
                ? `DEBUG product=${debug.productId || "(none)"} offering=${debug.offeringFound ? "yes" : "no"} packages=${debug.packageCount} error=${debug.errorCode || "none"} syncAttempts=${debug.syncAttempts ?? "-"} lastHttpStatus=${debug.lastHttpStatus ?? "-"} rcUserId=${debug.rcUserId || "-"}`
                : "DEBUG: no purchase attempt yet this session."}
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:            { flex:1, backgroundColor:C.bg },
  nav:             { flexDirection:"row", alignItems:"center", justifyContent:"space-between", paddingHorizontal:20, paddingTop: 16, paddingBottom: 10, borderBottomWidth:1, borderBottomColor:C.border },
  backBtn:         { minWidth:70, height:36, justifyContent:"center", paddingRight:8 },
  backTxt:         { color:C.text1, fontSize:15, fontWeight:"700" as any },
  navTitle:        { color:C.text1, fontSize:16, fontWeight:"800" as any },
  scroll:          { padding:16, paddingBottom:80 },
  maxBuyNote:      { color:C.green, fontSize:12, fontWeight:"700" as any, marginBottom:10 },
  headline:        { color:C.text1, fontSize:24, fontWeight:"900" as any, letterSpacing:-0.5, marginBottom:6 },
  sub:             { color:C.text3, fontSize:13, lineHeight:18, marginBottom:20 },
  debugBox:        { backgroundColor:C.surface, borderWidth:1, borderColor:C.border, borderRadius:8, padding:8, marginBottom:14 },
  debugTxt:        { color:C.text3, fontSize:10, fontFamily:"monospace" as any, lineHeight:14 },

  // Toggle,
  toggleWrap:      { marginBottom:20 },
  toggleRow:       { flexDirection:"row" as any, backgroundColor:"#0a1500", borderRadius:14, padding:5, gap:4, borderWidth:2, borderColor:C.greenBorder },
  toggleBtn:       { flex:1, paddingTop:16, paddingBottom:10, borderRadius:10, alignItems:"center" as any, justifyContent:"center" as any, flexDirection:"row" as any, gap:4 },
  toggleActive:    { backgroundColor:C.green },
  toggleBtn:       { flex:1, flexDirection:"row" as any, alignItems:"center", justifyContent:"center", gap:6, paddingVertical:11, borderRadius:10 },
  toggleTxtActive: { color:"#000", fontWeight:"800" as any },
  toggleSaveBadge: { backgroundColor:"#000", borderRadius:6, paddingHorizontal:6, paddingVertical:2 },
  toggleSaveTxt:   { color:C.green, fontSize:9, fontWeight:"900" as any },
  toggleTxt:       { color:C.text3, fontSize:14, fontWeight:"700" as any },
  toggleActiveTxt: { color:C.greenDark, fontSize:13, fontWeight:"900" as any },
  switchAnnualHint:{ color:C.green, fontSize:12, textAlign:"center" as any, marginTop:8, fontWeight:"600" as any },
  restoreBtn: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 18, marginBottom: 8 },
  restoreTxt: { color: "#a09b94", fontSize: 14, fontWeight: "600", textDecorationLine: "underline" },

  // Card,
  card:            { backgroundColor:C.surface, borderWidth:1.5, borderRadius:18, marginBottom:16 },
  highlightCard:   { borderWidth:2 },
  currentCard:     { opacity:0.75 },
  businessCard:    { backgroundColor:"#0d0800" },

  // Tier label row at top,
  tierLabelRow:    { flexDirection:"row" as any, alignItems:"center", justifyContent:"space-between", paddingHorizontal:16, paddingTop:16, paddingBottom:10, marginBottom:0, borderTopLeftRadius:16, borderTopRightRadius:16 },
  tierLabel:       { fontSize:10, fontWeight:"900" as any, letterSpacing:2 },
  tierStatusBadge: { fontSize:9, fontWeight:"900" as any, color:"#000", paddingHorizontal:10, paddingTop:16, paddingBottom:10, borderRadius:100, letterSpacing:0.5 },

  // Urgency,
  urgencyBanner:   { marginHorizontal:16, marginTop:10, borderWidth:1, borderRadius:10, padding:10 },
  urgencyTxt:      { fontSize:12, fontWeight:"700" as any, textAlign:"center" as any, lineHeight:17 },

  // Content,
  planHeadline:    { fontSize:17, fontWeight:"900" as any, letterSpacing:-0.3, marginHorizontal:16, marginTop:12, marginBottom:4 },
  planPitch:       { fontSize:12, color:C.text3, lineHeight:17, marginHorizontal:16, marginBottom:14 },

  // Price,
  priceRow:        { marginHorizontal:16, marginBottom:14 },
  priceLeft:       { },
  crossedPrice:    { color:C.text4, fontSize:12, textDecorationLine:"line-through" as any, marginBottom:2 },
  price:           { fontSize:34, fontWeight:"900" as any, letterSpacing:-1, lineHeight:38 },
  priceSub:        { color:C.text4, fontSize:12, marginTop:2 },
  savingsBadge:    { alignSelf:"flex-start" as any, borderWidth:1, borderRadius:100, paddingHorizontal:10, paddingTop:16, paddingBottom:10, marginTop:6 },
  savingsTxt:      { fontSize:11, fontWeight:"700" as any },

  // Features,
  features:        { gap:7, marginHorizontal:16, marginBottom:16 },
  featureRow:      { flexDirection:"row" as any, gap:8, alignItems:"flex-start" },
  featureCheck:    { fontSize:13, fontWeight:"700" as any, width:16, marginTop:1 },
  featureTxt:      { color:C.text2, fontSize:13, flex:1, lineHeight:18 },

  // CTA,
  cta:             { marginHorizontal:16, marginBottom:16, borderRadius:12, paddingTop:16, paddingBottom:10, alignItems:"center" as any },
  ctaTxt:          { fontSize:15, fontWeight:"900" as any, color:"#000" },

  faqSection:    { marginTop:8, marginBottom:4 },
  faqTitle:      { color:C.text1, fontSize:15, fontWeight:"800" as any, marginBottom:12 },
  faqItem:       { backgroundColor:C.surface, borderRadius:12, padding:14, marginBottom:8, borderWidth:1, borderColor:C.border },
  faqQ:          { color:C.text1, fontSize:13, fontWeight:"700" as any, marginBottom:4 },
  faqA:          { color:C.text3, fontSize:12, lineHeight:18 },
  footerBox:       { marginTop:16, padding:14, backgroundColor:C.surface, borderRadius:12, borderWidth:1, borderColor:C.border, gap:6 },
    footerTerms:     { color:C.text4, fontSize:11, lineHeight:16, textAlign:"center" as any, marginBottom:12 },
  footerTxt:       { color:C.text4, fontSize:11, textAlign:"center" as any, lineHeight:17 },
  footer:          { color:C.text4, fontSize:11, textAlign:"center" as any, marginTop:8, lineHeight:18 } });