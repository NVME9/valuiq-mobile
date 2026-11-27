import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  StatusBar, RefreshControl, ActivityIndicator,
  Animated, Dimensions, Image,
} from "react-native";
import { SafeAreaView as SAV } from "react-native-safe-area-context";
import { C } from "../lib/theme";
import HeaderLogo from "../components/HeaderLogo";
import UserAvatar from "../components/UserAvatar";
import SaleCapturePrompt from "../components/SaleCapturePrompt";
import { API_BASE, hasProAccess, getCommunityFlips, peekCommunityFlips, CommunityFlip, getWinsSummary, peekProfileData, peekAvatar, getScanHistory, peekScanHistory, emailFromToken } from "../lib/api";
import { formatTickerItem, formatTickerProfit } from "../lib/flipFormat";

const { width } = Dimensions.get("window");

// Mirrors ScannerScreen.tsx/ProfileScreen.tsx's OWNER_EMAILS - gates the
// upgrade nudge below (feat/paywall-visibility item 4: owner must never see
// an upsell, regardless of what `plan` happens to read as).
const OWNER_EMAILS = ["natev9@comcast.net", "nvisionsinc@gmail.com", "nathanrussell9@outlook.com"];

interface Props {
  token: string; plan: string;
  // False until App.tsx's loadUserData() actually resolves the real plan
  // (getPlan/getScanCount) - plan itself defaults to "free" immediately on
  // boot so feature-gating has a safe value to check, but the BADGE must
  // never render off that default, or every cold launch flashes "Free" for
  // whoever's actual plan is anything else. Optional/defaulted to true so
  // any other caller of this component (none today) that doesn't pass it
  // keeps the old always-show behavior instead of an unexplained blank pill.
  planLoaded?: boolean;
  scansLeft: number | null;
  setScansLeft: (n: number | null) => void;
  onNavigate: (s: string, data?: any) => void; onBack?: () => void; onLogout: () => void;
}

// GATING CONSOLIDATION (2026-09-24): dropped a dead branch (the
// lifetime-specific check at "return 3" could never run - lifetime already
// matched the titan/lifetime/vip check above it and returned 4) and added
// hustler/tester, which this function silently treated as free (0) before -
// a hustler-plan user saw every tool in this grid locked regardless of what
// the backend granted them. Now matches deal-ai-pro's canonical
// lib/planGate.ts PLAN_LEVEL exactly (titan/vip collapsed into lifetime's
// level, not a separate higher one - same access, no bug).
//
// FOUNDING ADDED (feat/paywall-visibility, 2026-11-27 audit bug): "founding"
// fell through every branch to the `return 0` default - the SAME level as
// a genuinely free account - so a founding account saw "FREE PLAN" on this
// nudge and every tool in the grid below it treated as locked. deal-ai-pro
// grants founding status as plan+source="founding" together (app/api/admin/
// route.ts) specifically so it reads as non-"free" everywhere server-side;
// this client-side map needs the same entry to agree.
function planLevel(p: string) {
  if (p === "lifetime" || p === "titan" || p === "vip" || p === "founding") return 3;
  if (p === "pro" || p === "tester") return 2;
  if (p === "seller" || p === "hustler") return 1;
  return 0;
}
function planLabel(p: string) {
  const m: Record<string,string> = { business:"💼 Business", lifetime:"♾️ Lifetime", pro:"🔥 Pro", seller:"💪 Seller", free:"🆓 Free" };
  return m[p] || "🆓 Free";
}
function planColor(p: string) {
  const m: Record<string,string> = { business:C.orange, lifetime:C.yellow, pro:C.orange, seller:C.green };
  return m[p] || C.text3;
}

// Rotating reseller tips - honest, useful, not fabricated "live activity".
const LIVE_FEED = [
  { emoji:"\uD83D\uDCA1", text:"Scan before you buy - know the resale value first", time:"Tip" },
  { emoji:"\uD83D\uDCE6", text:"Check sell-through, not just price, on slow categories", time:"Tip" },
  { emoji:"\uD83C\uDFF7\uFE0F", text:"Price Battle shows your best platform after fees", time:"Tip" },
  { emoji:"\uD83D\uDD0D", text:"Use Specialty Scanner for cards, sneakers & vinyl", time:"Tip" },
  { emoji:"\uD83D\uDCCA", text:"Track every flip in Profit Tracker for real P&L", time:"Tip" },
];

const TOOLS = [
  { id:"scanner",       icon:"📷", name:"Scan Item",        desc:"Point camera → instant profit",         minPlan:0, accent:C.green   },
  { id:"community",     icon:"🏆", name:"Community",        desc:"Top flips from real resellers",         minPlan:0, accent:"#ff6b6b" },
  { id:"thrift-run",    icon:"🛍️", name:"Thrift Run",       desc:"Rapid-scan a full store",               minPlan:1, accent:C.green   },
  { id:"deathpile",     icon:"💀", name:"Death Pile",       desc:"Diagnose stuck inventory",              minPlan:1, accent:"#a09b94" },
  { id:"hot-now",       icon:"🔥", name:"Hot Right Now",    desc:"What's selling best this week",         minPlan:1, accent:C.red     },
  { id:"demand-radar",  icon:"🚀", name:"Demand Radar",    desc:"Rising before prices spike",            minPlan:2, accent:"#b066ff" },
  { id:"reseller-gps",  icon:"🗺", name:"Reseller GPS",    desc:"What to hunt & where this week",        minPlan:2, accent:C.green   },
  { id:"cashflow",      icon:"💰", name:"Cash Flow Oracle",desc:"30/60/90 day cash forecast",            minPlan:2, accent:C.yellow  },
  { id:"listing-writer",icon:"✍️", name:"Listing Writer",  desc:"AI writes platform-perfect listings",     minPlan:2, accent:"#b066ff" },
  { id:"viral-content", icon:"📱", name:"Viral Content",   desc:"Turn flips into TikToks & posts",        minPlan:1, accent:"#ff6b6b" },
  { id:"price-battle",  icon:"⚔️", name:"Price Battle",     desc:"Best platform to sell, after fees",      minPlan:1, accent:C.red     },
  { id:"negotiate",     icon:"🤝", name:"Negotiator",       desc:"Exact words to talk sellers down",       minPlan:1, accent:"#3665f3" },
  { id:"sourcing-intel",icon:"🔬", name:"Sourcing Intel",   desc:"Deep market brief on any item",          minPlan:2, accent:"#b066ff" },
  { id:"bundle-builder",icon:"📦", name:"Bundle Builder",   desc:"Group stuck items into fast bundles",    minPlan:1, accent:C.orange  },
  { id:"flip-score",    icon:"🎯", name:"Flip Score",       desc:"Your reseller report card",             minPlan:1, accent:C.green   },
  { id:"relist",        icon:"✏️",  name:"Auto-Relist",      desc:"Refresh dying listings",               minPlan:1, accent:C.orange  },
  { id:"specialty",     icon:"🎯", name:"Specialty Scanner",desc:"Sneakers, cards, vinyl & luxury",       minPlan:2, accent:"#b066ff" },
  { id:"import-sales",  icon:"📊", name:"Import Sales",     desc:"Capital velocity + max-buy from your CSV",minPlan:0, accent:C.green   },
  { id:"arbitrage",     icon:"📈", name:"Arbitrage Finder", desc:"Underpriced items hiding in plain sight",minPlan:2, accent:C.green  },
  { id:"ai-coach",      icon:"🧠", name:"AI Coach",         desc:"Personal insights from your history",   minPlan:2, accent:"#b066ff" },
  { id:"inventory",     icon:"📦", name:"Inventory",        desc:"Track everything you own",              minPlan:1, accent:C.text3   },
  // RETIER (2026-09-24): pro+ -> seller+ for full history (matches the
  // server's requirePlan(token,1) in profit-tracker/route.ts); free users
  // still see this locked in the grid at minPlan:1 (current-month-only
  // access exists server-side but isn't exposed through this screen's own
  // paywall yet - see ProfitTrackerScreen.tsx's isPaid).
  { id:"profit-tracker",icon:"💰", name:"Profit Tracker",   desc:"Your real P&L every flip",             minPlan:1, accent:C.green   },
];


function SectionHeader({ title, expanded, onToggle }: { title:string; expanded:boolean; onToggle:()=>void }) {
  return (
    <TouchableOpacity style={sh.row} onPress={onToggle} activeOpacity={0.8}>
      <Text style={sh.title}>{title}</Text>
      <Text style={[sh.chevron, expanded && {transform:[{rotate:"180deg"}]}]}>{"\u25BC"}</Text>
    </TouchableOpacity>
  );
}
const sh = StyleSheet.create({
  row:     { flexDirection:"row", justifyContent:"space-between", alignItems:"center", paddingTop:16, paddingBottom:10, marginBottom:4 },
  title:   { color:C.text3, fontSize:11, fontWeight:"800", letterSpacing:1.5, textTransform:"uppercase" },
  chevron: { color:C.text2, fontSize:13, fontWeight:"900" },
});

export default function DashboardScreen({ token, plan, planLoaded = true, scansLeft, onNavigate, onLogout }: Props) {
  // Instant-paint from cache on mount (tab switches remount this screen -
  // there's no persistent tab navigator - so without this every single tab
  // tap back to Home showed an empty "Recent Scans" list / no ticker for a
  // beat even when getScanHistory/getCommunityFlips below would've resolved
  // from cache anyway). Mirrors winsSummary's peekProfileData below.
  const [scans, setScans]         = useState<any[]>(() => peekScanHistory(token, "scan", 5) || []);
  const [stats, setStats]         = useState<any>(null);
  const [refreshing, setRefresh]  = useState(false);
  const [liveIdx, setLiveIdx]     = useState(0);
  const [wins, setWins]           = useState<CommunityFlip[]>(() => peekCommunityFlips(20) || []);
  // The ONE real wins total - from /api/profile's unbounded, Specialty-
  // inclusive aggregate (see getWinsSummary in lib/api.ts), NOT computed
  // from the `scans` list above (that's still a windowed limit=5 fetch,
  // kept only for the RECENT SCANS list UI). Profile and History read the
  // exact same source, so all three headline numbers always agree.
  // Instant-paint from cache if Profile/History already fetched it recently
  // (see getProfileData in lib/api.ts) - avoids showing "$0 · 0 flips" for
  // a beat on every tab switch while the real fetch is still in flight.
  const [winsSummary, setWinsSummary] = useState<{ count: number; total: number }>(() => {
    const cached = peekProfileData(token);
    return cached?.stats ? { count: Number(cached.stats.soldCount) || 0, total: Number(cached.stats.soldTotal) || 0 } : { count: 0, total: 0 };
  });
  // Header avatar - reads peekAvatar first, NOT peekProfileData. peekProfileData
  // is TTL-gated at 30s (see its own comment), and this screen fully
  // remounts on every tab switch - any revisit more than 30s after the last
  // /api/profile fetch found peek returning undefined even though the real
  // avatar was still known, which showed the generic placeholder on every
  // "stale" remount instead of just the ones with a genuinely cold cache.
  // peekAvatar is a separate, never-TTL-gated, AsyncStorage-backed cache
  // (see lib/api.ts) that's always considered current - avatar_url/
  // avatar_emoji barely ever change, so staleness isn't a correctness
  // concern here the way it is for stats. Falls back to peekProfileData
  // only for the rare case peekAvatar hasn't been populated yet at all
  // (e.g. mid-migration before any getProfileData call has ever run).
  const [avatar, setAvatar] = useState<{ url: string | null; emoji: string | null }>(() => {
    const cachedAvatar = peekAvatar(token);
    const cachedProfile = cachedAvatar ? undefined : peekProfileData(token);
    const url = cachedAvatar?.avatar_url ?? cachedProfile?.profile?.avatar_url ?? null;
    const emoji = cachedAvatar?.avatar_emoji ?? cachedProfile?.profile?.avatar_emoji ?? null;
    // Warm the cache immediately if this mount is the first to see the URL
    // this session - App.tsx's own refreshAvatar usually beats this, but
    // this covers a cold-cache/race case rather than assume it always has.
    if (url) Image.prefetch(url).catch(() => {});
    return { url, emoji };
  });
  const [tipIdx, setTipIdx]       = useState(0);
  const [showTools, setShowTools] = useState(true);
  const [showScans, setShowScans] = useState(true);
  const [showAI,    setShowAI]    = useState(false);
  const scanPulse                 = useRef(new Animated.Value(1)).current;
  const liveFade                  = useRef(new Animated.Value(1)).current;

  const level  = planLevel(plan);
  const isOwner = OWNER_EMAILS.includes(emailFromToken(token).toLowerCase());
  const isFree = level === 0;
  const isPro  = level >= 2;

  useEffect(() => {
    loadData();
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(scanPulse, { toValue:1.02, duration:1200, useNativeDriver:true }),
      Animated.timing(scanPulse, { toValue:1,    duration:1200, useNativeDriver:true }),
    ]));
    pulse.start();
    // 4s was too fast to actually read a full "bought $X -> sold $Y · Nd"
    // line - 7s gives it a comfortable read before it fades to the next one.
    const interval = setInterval(() => {
      Animated.timing(liveFade, { toValue:0, duration:250, useNativeDriver:true }).start(() => {
        setLiveIdx(i => i+1);
      setTipIdx(i => (i+1) % LIVE_FEED.length);
        Animated.timing(liveFade, { toValue:1, duration:300, useNativeDriver:true }).start();
      });
    }, 7000);
    return () => { pulse.stop(); clearInterval(interval); };
  }, []);

  // These three calls don't depend on each other - Promise.allSettled fires
  // them together instead of the previous await-one-then-the-next chain,
  // which made the dashboard's total load time the SUM of all three calls
  // instead of the slowest one.
  async function loadData() {
    const [scanRes, flipsRes, summaryRes] = await Promise.allSettled([
      getScanHistory(token, "scan", 5),
      getCommunityFlips(20),
      getWinsSummary(token),
    ]);
    if (scanRes.status === "fulfilled") {
      const list = Array.isArray(scanRes.value) ? scanRes.value : ((scanRes.value as any).scans || []);
      setScans(list);
      const buys = list.filter((sc: any) => (sc.verdict || sc.decision) === "BUY");
      setStats({
        totalScans: list.length,
        profitFound: buys.reduce((sum: number, sc: any) => sum + (sc.profit || sc.net_profit || 0), 0),
        buys: buys.length,
      });
    }
    if (flipsRes.status === "fulfilled" && flipsRes.value.length > 0) setWins(flipsRes.value);
    // summaryRes.value is null when the fetch failed AND there was nothing
    // cached to fall back to - keep whatever winsSummary already had (real
    // cached data, or the {0,0} initial default) instead of stomping it
    // with a fabricated zero (see getWinsSummary in lib/api.ts).
    if (summaryRes.status === "fulfilled" && summaryRes.value) setWinsSummary(summaryRes.value);
    // getWinsSummary above calls getProfileData internally, so the full
    // profile (including avatar fields) is sitting in the shared cache by
    // now regardless of which branch above ran - re-peek rather than thread
    // a second value through summaryRes.
    const freshProfile = peekProfileData(token);
    if (freshProfile?.profile) {
      const url = freshProfile.profile.avatar_url ?? null;
      if (url) Image.prefetch(url).catch(() => {});
      setAvatar({ url, emoji: freshProfile.profile.avatar_emoji ?? null });
    }
    setRefresh(false);
  }

  // Tools hidden for launch (backend not ready). Remove an id here to re-enable after launch.
  // hot-now added (BEASTMODE FIX 4, 2026-09-13): confirmed broken in
  // production, root cause not yet identified (see HOUSEKEEPING.md) -
  // pulled from the live tool grid rather than leave a broken tool in front
  // of paying users. HotNowScreen.tsx and /api/hot-now are untouched -
  // remove the id here once the underlying issue is fixed and verified live.
  const LAUNCH_HIDDEN = ["deal-hunter", "hot-now"];
  const myTools    = TOOLS.filter(t => t.minPlan <= level && !LAUNCH_HIDDEN.includes(t.id));
  const lockedTools = TOOLS.filter(t => t.minPlan > level && !LAUNCH_HIDDEN.includes(t.id));
      const tip        = LIVE_FEED[tipIdx];
  const win        = wins.length > 0 ? wins[liveIdx % wins.length] : null;

  return (
    <SAV style={s.safe} edges={["top","left","right"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
      {/* Nav */}
      <View style={s.nav}>
        <View style={s.logoRow}>
          <HeaderLogo textStyle={s.logoTxt}/>
        </View>
        <View style={s.navRight}>
          {/* Neutral placeholder pill (same size, no text/color) until
              planLoaded - the real plan isn't known yet on a cold launch
              (App.tsx defaults plan="free" only as a safe FEATURE-GATING
              default), so rendering the real badge off that default used to
              flash "Free" -> the real plan the instant it resolved. */}
          {planLoaded ? (
            <View style={[s.planBadge, {borderColor:planColor(plan)+"50", backgroundColor:planColor(plan)+"15"}]}>
              <Text style={[s.planBadgeTxt, {color:planColor(plan)}]}>{planLabel(plan)}</Text>
            </View>
          ) : (
            <View style={[s.planBadge, s.planBadgeSkeleton]} />
          )}
          {isFree && scansLeft !== null && (
            <View style={s.scansBadge}><Text style={s.scansBadgeTxt}>{scansLeft}/10</Text></View>
          )}
          <TouchableOpacity onPress={() => onNavigate("profile")}>
            <UserAvatar photoUrl={avatar.url} emoji={avatar.emoji} size={40} glyphSize={26} borderColor={C.border}/>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.green}
          onRefresh={() => { setRefresh(true); loadData(); }}/>}
      >

        {/* HERO SCAN BUTTON - always the first card under the header, above
            every banner/nudge below it (SaleCapturePrompt, the wins bar,
            the live ticker, plan/upgrade cards) - this is the one thing a
            returning user should see and be able to tap into the camera
            before anything else loads in. Title stays on exactly one line
            (numberOfLines+adjustsFontSizeToFit is a pure safety net for an
            unusually narrow phone - it never wraps or shrinks on a normal
            width) and the icon sits in its own fixed-size, non-shrinking
            box so a long title can never push it aside. */}
        <Animated.View style={{transform:[{scale:scanPulse}]}}>
          <TouchableOpacity style={s.hero} onPress={() => onNavigate("scanner")} activeOpacity={0.9}>
            <View style={{flex:1, minWidth:0}}>
              <Text style={s.heroEye}>SCAN ANYTHING · GET INSTANT PROFIT</Text>
              <Text style={s.heroTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>Point. Shoot. Profit.</Text>
              <Text style={s.heroSub} numberOfLines={1}>Find your next flip in seconds →</Text>
            </View>
            <View style={s.heroIconBox}>
              <Text style={s.heroIcon}>📷</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* SALE-CAPTURE MOAT: passive nudge for aging BUY scans still needing an outcome */}
        <SaleCapturePrompt token={token} onNavigate={onNavigate} />

        {/* WINS - real, logged sales; mirrors LIVE FEED's prominence right
            below the hero button. winsSummary is the shared, unbounded
            aggregate from /api/profile (see getWinsSummary in lib/api.ts) -
            the SAME source Profile and History read, so this number always
            agrees with theirs, Specialty sales included. */}
        <TouchableOpacity style={s.winsBar} onPress={() => onNavigate("history")} activeOpacity={0.85}>
          <Text style={s.winsBarIcon}>🏆</Text>
          <View style={{flex:1}}>
            {winsSummary.count > 0 ? (
              <>
                {/* flex:1 parent already bounds this column so a long line
                    wraps rather than spills off the card - numberOfLines={1}
                    (ellipsis-truncate instead) is still the cleaner look for
                    a big $ figure on a narrow screen. */}
                <Text style={s.winsBarTitle} numberOfLines={1}>${Math.round(winsSummary.total)} made · {winsSummary.count} flip{winsSummary.count === 1 ? "" : "s"}</Text>
                <Text style={s.winsBarSub} numberOfLines={1}>See your wins →</Text>
              </>
            ) : (
              <>
                <Text style={s.winsBarTitle} numberOfLines={1}>Log your first flip</Text>
                <Text style={s.winsBarSub} numberOfLines={1}>Turn a scan into a win →</Text>
              </>
            )}
          </View>
          <Text style={s.winsBarChevron}>{"›"}</Text>
        </TouchableOpacity>

        {/* LIVE FEED - real reseller wins. Item and profit are two
            separate Text nodes, not one joined string: the item can be
            arbitrarily long (real item names), so IT is what ellipsizes
            (numberOfLines=1, flexShrink) - the "+$X" profit is the hook
            and has flexShrink:0 so it can never be the part that clips. */}
        <TouchableOpacity style={s.liveBar} onPress={() => onNavigate("community")} activeOpacity={0.85}>
          <View style={s.liveDot}/>
          <Text style={s.liveLbl}>LIVE</Text>
          <Animated.View style={[s.liveTxtRow, {opacity:liveFade}]}>
            {win ? (
              <>
                <Text style={s.liveItemTxt} numberOfLines={1}>{"\uD83D\uDCB0 "}{formatTickerItem(win)}</Text>
                <Text style={s.liveProfitTxt}>{" \u00B7 " + formatTickerProfit(win)}</Text>
              </>
            ) : (
              <Text style={s.liveItemTxt} numberOfLines={1}>{"\uD83D\uDD25 See what resellers are flipping right now"}</Text>
            )}
          </Animated.View>
          <Text style={s.liveTime}>{"\u203A"}</Text>
        </TouchableOpacity>



        {/* UPGRADE NUDGE - generalized beyond free-only now that "Upgrade"
            is no longer a bottom tab: a Seller still needs a path to Pro,
            a Pro still needs a path to Lifetime. Only the actual top tier
            (level 3: lifetime/titan/vip/founding) sees no upsell here.
            FIXED (feat/paywall-visibility item 4, 2026-11-27): this used to
            read `level < 4`, but planLevel() never returns higher than 3 -
            the guard was always true, so lifetime/founding accounts were
            shown a "Go Lifetime" upsell for a plan they already own. isOwner
            is excluded too, independent of whatever `plan` reads as. */}
        {level < 3 && !isOwner && (
          <TouchableOpacity style={s.upgradeNudge} onPress={() => onNavigate("upgrade", { source: "dashboard_nudge" })} activeOpacity={0.88}>
            <View style={{flex:1}}>
              <Text style={s.nudgeEye} numberOfLines={1}>
                {level === 0 ? "FREE PLAN" : level === 1 ? "SELLER PLAN" : "PRO PLAN"}
              </Text>
              <Text style={s.nudgeTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {level === 0 ? `You have ${scansLeft ?? 10} scans left this month`
                  : level === 1 ? "Unlock Pro"
                  : "Go Lifetime"}
              </Text>
              <Text style={s.nudgeSub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {level === 0 ? "Seller is $14.99/month. One flip pays for 3 months."
                  : level === 1 ? "$34.99/month - AI Coach, Profit Tracker & more."
                  : "$149 one-time - everything in Pro, no monthly fees."}
              </Text>
            </View>
            <Text style={{color:C.green, fontSize:22}}>→</Text>
          </TouchableOpacity>
        )}

        {/* SPECIALTY SCANNER HERO */}
        <TouchableOpacity style={s.specialtyHero} onPress={() => onNavigate("specialty")} activeOpacity={0.88}>
          <View style={s.specialtyLeft}>
            <View style={s.specialtyBadge}><Text style={s.specialtyBadgeTxt}>🎯 SPECIALTY SCANNER</Text></View>
            <Text style={s.specialtyTitle}>Expert AI for{"\n"}Rare & Luxury Items</Text>
            <Text style={s.specialtySubtitle}>Sneakers · Watches · Cards · Wine · Designer & 20 categories</Text>
            <View style={s.specialtyPill}><Text style={s.specialtyPillTxt}>10x deeper than standard scan →</Text></View>
          </View>
          <View style={s.specialtyRight}>
            {["👟","⌚","🃏","🍷","👜","🎸"].map((e,i) => (
              <Text key={i} style={[s.specialtyEmoji, {opacity:1-i*0.12}]}>{e}</Text>
            ))}
          </View>
        </TouchableOpacity>

        {/* YOUR TOOLS - collapsible */}
        <SectionHeader title="YOUR TOOLS" expanded={showTools} onToggle={() => setShowTools(v => !v)}/>
        {/* TITAN PREMIUM BANNER - distinct from tool cards */}
        <TouchableOpacity
          style={s.titanBanner}
          activeOpacity={0.9}
          onPress={() => hasProAccess(plan) ? onNavigate("titan") : onNavigate("upgrade", { source: "locked_tool" })}
        >
          <View style={{flex:1}}>
            <Text style={s.titanBannerLabel}>{hasProAccess(plan) ? "BUSINESS TOOLS" : "UNLOCK WITH PRO"}</Text>
            <Text style={s.titanBannerTitle}>{hasProAccess(plan) ? "Manifest Beast, Reseller CFO & Tax Export" : "Score liquidation lots & track your true margins"}</Text>
          </View>
          <Text style={s.titanBannerArrow}>{"\u2192"}</Text>
        </TouchableOpacity>

        {showTools && (
          <View style={s.toolGrid}>
            {myTools.map(tool => (
              <TouchableOpacity
                key={tool.id}
                style={[s.toolCard, {borderColor:tool.accent+"30"}]}
                onPress={() => onNavigate(tool.id)}
                activeOpacity={0.82}
              >
                <View style={[s.toolIconBox, {backgroundColor:tool.accent+"15"}]}>
                  <Text style={{fontSize:22}}>{tool.icon}</Text>
                </View>
                <Text style={s.toolName}>{tool.name}</Text>
                <Text style={s.toolDesc}>{tool.desc}</Text>
              </TouchableOpacity>
            ))}
            {lockedTools.length > 0 && (
              <TouchableOpacity style={[s.toolCard, s.lockedCard]} onPress={() => onNavigate("upgrade", { source: "locked_tool" })} activeOpacity={0.82}>
                <View style={[s.toolIconBox, {backgroundColor:C.border}]}>
                  <Text style={{fontSize:22}}>🔒</Text>
                </View>
                <Text style={[s.toolName, {color:C.text4}]}>{lockedTools.length} More Tools</Text>
                <Text style={[s.toolDesc, {color:C.text4}]}>Upgrade to unlock →</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* AI UNFAIR ADVANTAGE - HIDDEN for App Store (Guideline 2.1: unreleased tools). Restore in V2. */}
        {false && (isPro ? (
          <>
            <SectionHeader title="⚡ AI UNFAIR ADVANTAGE" expanded={showAI} onToggle={() => setShowAI(v => !v)}/>
            {showAI && (
              <View style={[s.aiSection, {marginBottom:14}]}>
                <View style={s.aiHeader}>
                  <Text style={s.aiHeaderTxt}>12 AI tools in development — exclusive to Pro & Lifetime members. Every one included at no extra cost when they launch.</Text>
                </View>
                {[
                  { icon:"⏱️", name:"True Hourly Rate", color:C.green, badge:"Q3 2026" },
                  { icon:"📸", name:"Photo IQ", color:"#b066ff", badge:"Q3 2026" },
                  { icon:"💨", name:"Cash Velocity Score", color:C.yellow, badge:"Q3 2026" },
                  { icon:"🎯", name:"Condition Grader AI", color:C.orange, badge:"Q4 2026" },
                  { icon:"🗓️", name:"Perfect Timing Engine", color:"#4db8ff", badge:"Q4 2026" },
                  { icon:"🔮", name:"Return Rate Predictor", color:"#ff6b6b", badge:"2027" },
                ].map((w,i) => (
                  <View key={i} style={[s.aiItem, {borderColor:w.color+"20"}]}>
                    <Text style={{fontSize:18}}>{w.icon}</Text>
                    <Text style={[s.aiItemName, {color:w.color}]}>{w.name}</Text>
                    <View style={[s.aiBadge, {backgroundColor:w.color+"20"}]}>
                      <Text style={[s.aiBadgeTxt, {color:w.color}]}>{w.badge}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        ) : (
          <TouchableOpacity style={s.aiTeaser} onPress={() => onNavigate("upgrade", { source: "locked_tool" })} activeOpacity={0.88}>
            <View style={{flex:1}}>
              <Text style={s.aiTeaserEye}>PRO & LIFETIME EXCLUSIVE</Text>
              <Text style={s.aiTeaserTitle}>⚡ The Unfair Advantage</Text>
              <Text style={s.aiTeaserSub}>12 AI tools no other resale app has. Unlock at Pro.</Text>
            </View>
            <Text style={{color:"#b066ff", fontSize:18, marginLeft:12}}>→</Text>
          </TouchableOpacity>
        ))}

        {/* RECENT SCANS - collapsible */}
        <SectionHeader title="RECENT SCANS" expanded={showScans} onToggle={() => setShowScans(v => !v)}/>
        {showScans && (
          <>
            {scans.length === 0 ? (
              <TouchableOpacity style={s.emptyCard} onPress={() => onNavigate("scanner")} activeOpacity={0.88}>
                <Text style={{fontSize:40, marginBottom:10}}>📷</Text>
                <Text style={s.emptyTitle}>No scans yet — find your first flip</Text>
                <Text style={s.emptyBtn}>Scan an Item →</Text>
              </TouchableOpacity>
            ) : (
              <>
                {scans.map((scan: any, i: number) => (
                  <TouchableOpacity key={i} style={s.scanRow} onPress={() => onNavigate("history")} activeOpacity={0.8}>
                    {scan.image_url ? (
                      <Image source={{uri: scan.image_url}} style={s.scanThumb}/>
                    ) : (
                      <View style={[s.scanThumb, {backgroundColor:C.surface, alignItems:"center", justifyContent:"center"}]}>
                        <Text style={{fontSize:20}}>📷</Text>
                      </View>
                    )}
                    {/* LOCKED DECISION (2026-10-25, null-safety audit): a
                        free-plan scan's decision is "UNKNOWN" (deal-ai-pro/
                        lib/planGating.ts), never null - without this check
                        it fell through to the PASS/red branch below, a
                        false verdict on an item the server never judged. */}
                    <View style={[s.verdict, {
                      backgroundColor:scan.decision==="BUY"?C.green+"20":scan.decision==="WATCH"?C.yellow+"20":scan.decision==="UNKNOWN"?C.text4+"20":"#ff6b6b20"
                    }]}>
                      <Text style={[s.verdictTxt, {
                        color:scan.decision==="BUY"?C.green:scan.decision==="WATCH"?C.yellow:scan.decision==="UNKNOWN"?C.text4:C.red
                      }]}>{scan.decision==="BUY"?"BUY":scan.decision==="WATCH"?"WATCH":scan.decision==="UNKNOWN"?"🔒":"PASS"}</Text>
                    </View>
                    <View style={{flex:1}}>
                      <Text style={s.scanName} numberOfLines={1}>{scan.item_name || "Item"}</Text>
                      {/* HONESTY SWEEP (2026-09-19): bare best_platform is
                          the scan-time fee guess, never a real sale. */}
                      <Text style={s.scanMeta}>
                        {scan.decision==="BUY"? "+$" + (Math.round(scan.net_profit||0)) + " · " :""}
                        {(scan.best_platform||"") ? "low fee: " + (scan.best_platform||"").split("|||")[0] : ""}
                      </Text>
                    </View>
                    <Text style={{color:C.text4, fontSize:18}}>›</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={s.viewAll} onPress={() => onNavigate("history")}>
                  <Text style={s.viewAllTxt}>
                    {winsSummary.count > 0 ? `See your wins → · $${Math.round(winsSummary.total)} made` : "View My Flips →"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </>
        )}

      </ScrollView>
    </SAV>
  );
}

const s = StyleSheet.create({
  safe:          { flex:1, backgroundColor:C.bg },
  nav:           { flexDirection:"row", justifyContent:"space-between", alignItems:"center", paddingHorizontal:20, paddingTop: 16, paddingBottom: 10, borderBottomWidth:1, borderBottomColor:C.border },
  logoRow:       { flexDirection:"row", alignItems:"center", gap:8 },
  logoTxt:       { color:C.text1, fontSize:19, fontWeight:"900", letterSpacing:-0.5 },
  navRight:      { flexDirection:"row", alignItems:"center", gap:8 },
  planBadge:     { borderRadius:100, borderWidth:1, paddingHorizontal:10, paddingVertical:4 },
  planBadgeTxt:  { fontSize:10, fontWeight:"800" },
  // Matches planBadge's rendered footprint (padding + a line of 10px text)
  // so nothing shifts layout when it's replaced by the real badge.
  planBadgeSkeleton: { width:50, height:18, borderColor:C.border, backgroundColor:C.surfaceHigh },
  scansBadge:    { backgroundColor:C.greenBg, borderRadius:100, paddingHorizontal:8, paddingTop:16, paddingBottom:10, borderWidth:1, borderColor:C.greenBorder },
  scansBadgeTxt: { color:C.green, fontSize:10, fontWeight:"700" },
  scroll:        { padding:16, paddingBottom:100 },
  // Hero - bigger/bolder/taller: the first thing under the header, full
  // width, always above every banner/nudge (see render's own comment).
  hero:          { backgroundColor:C.greenBg, borderWidth:2, borderColor:C.green+"60", borderRadius:24, paddingVertical:28, paddingHorizontal:22, flexDirection:"row", alignItems:"center", justifyContent:"space-between", marginBottom:14 },
  heroEye:       { color:C.green, fontSize:9, fontWeight:"900", letterSpacing:2, marginBottom:7 },
  heroTitle:     { color:C.text1, fontSize:30, fontWeight:"900", letterSpacing:-1, marginBottom:5 },
  heroSub:       { color:C.text3, fontSize:14, fontWeight:"600" },
  // Fixed-size, non-shrinking box - the title's flex:1 sibling can never
  // compress this regardless of how long the title text gets.
  heroIconBox:   { width:72, height:72, borderRadius:20, backgroundColor:C.green+"20", alignItems:"center", justifyContent:"center", marginLeft:14, flexShrink:0, flexGrow:0 },
  heroIcon:      { fontSize:38 },
  // Wins
  winsBar:       { flexDirection:"row", alignItems:"center", backgroundColor:C.greenBg, borderWidth:1.5, borderColor:C.green+"50", borderRadius:16, padding:16, marginBottom:16 },
  winsBarIcon:   { fontSize:22, marginRight:12 },
  winsBarTitle:  { color:C.text1, fontSize:15, fontWeight:"800" },
  winsBarSub:    { color:C.green, fontSize:12, fontWeight:"700", marginTop:2 },
  winsBarChevron:{ color:C.text4, fontSize:18, marginLeft:8 },
  // Live
  // flexDirection was missing here - liveDot/liveLbl/the ticker text/chevron
  // were stacking as 4 separate full-width block rows (RN Views default to
  // column) instead of one row, which is almost certainly what read as
  // "mid-scroll cutoff": the ticker text was fighting a broken layout, not
  // actually being truncated by numberOfLines.
  liveBar:       { flexDirection:"row", alignItems:"center", gap:8, backgroundColor:"#130a00", borderWidth:1.5, borderColor:"#ff6b6b50", borderRadius:16, padding:16, marginBottom:16 },
  liveTopRow:    { flexDirection:"row", alignItems:"center", gap:8, marginBottom:10 },
  livePulse:     { flexDirection:"row", alignItems:"center", gap:6 },
  liveDot:       { width:9, height:9, borderRadius:5, backgroundColor:C.red },
  tipBar: { flexDirection:"row" as any, alignItems:"center", backgroundColor:C.surface, borderRadius:10, paddingHorizontal:12, paddingVertical:8, marginTop:8, gap:8 },
  tipLbl: { color:C.yellow, fontSize:11, fontWeight:"800" as any, letterSpacing:0.5 },
  liveLbl:       { color:C.red, fontSize:11, fontWeight:"900", letterSpacing:1 },
  liveTime:      { color:C.text4, fontSize:10, marginLeft:"auto" as any },
  liveSeeAll:    { color:C.orange, fontSize:11, fontWeight:"700", marginLeft:8 },
  liveTxtRow:    { flex:1, flexDirection:"row", alignItems:"center" },
  liveItemTxt:   { flexShrink:1, color:C.text1, fontSize:14, fontWeight:"700" },
  liveProfitTxt: { flexShrink:0, color:C.text1, fontSize:14, fontWeight:"900" },
  liveSubtxt:    { color:C.text4, fontSize:11 },
  // Specialty Hero
  specialtyHero:      { backgroundColor:"#0a0d08", borderWidth:1.5, borderColor:C.green+"40", borderRadius:18, padding:18, marginBottom:16, flexDirection:"row", alignItems:"center", overflow:"hidden" },
  specialtyLeft:      { flex:1, gap:6 },
  specialtyBadge:     { backgroundColor:C.green+"15", borderRadius:100, paddingHorizontal:10, paddingVertical:4, alignSelf:"flex-start" as any },
  specialtyBadgeTxt:  { color:C.green, fontSize:9, fontWeight:"900", letterSpacing:1 },
  specialtyTitle:     { color:C.text1, fontSize:18, fontWeight:"900", letterSpacing:-0.5, lineHeight:24 },
  specialtySubtitle:  { color:C.text3, fontSize:11, lineHeight:16 },
  specialtyPill:      { backgroundColor:C.green+"20", borderRadius:8, paddingHorizontal:10, paddingVertical:6, alignSelf:"flex-start" as any, marginTop:4 },
  specialtyPillTxt:   { color:C.green, fontSize:11, fontWeight:"800" },
  specialtyRight:     { flexDirection:"column", gap:2, paddingLeft:10, alignItems:"center" },
  specialtyEmoji:     { fontSize:20 },
  // Stats
  statsRow:      { flexDirection:"row", gap:8, marginBottom:14 },
  statCard:      { flex:1, backgroundColor:C.surface, borderWidth:1, borderColor:C.border, borderRadius:12, padding:12, alignItems:"center" },
  statVal:       { fontSize:20, fontWeight:"900", letterSpacing:-0.5 },
  statLbl:       { color:C.text4, fontSize:9, fontWeight:"700", textTransform:"uppercase", marginTop:3, letterSpacing:0.5 },
  // Upgrade nudge
  upgradeNudge:  { backgroundColor:"#0a1500", borderWidth:1.5, borderColor:C.greenBorder, borderRadius:14, padding:16, flexDirection:"row", alignItems:"center", marginBottom:14 },
  nudgeEye:      { color:C.green, fontSize:8, fontWeight:"900", letterSpacing:2, marginBottom:4 },
  nudgeTitle:    { color:C.text1, fontSize:14, fontWeight:"800", marginBottom:4 },
  nudgeSub:      { color:C.text3, fontSize:12, lineHeight:17 },
  // Tools
  toolGrid:      { flexDirection:"row", flexWrap:"wrap", gap:8, marginBottom:6 },
  toolCard:      { width:"47.5%", backgroundColor:C.surface, borderWidth:1, borderRadius:14, padding:13 },
  titanBanner:      { flexDirection:"row", alignItems:"center", backgroundColor:"#1a1206", borderWidth:1.5, borderColor:"#ff8c42", borderRadius:16, padding:16, marginBottom:16 },
  titanBannerLabel: { color:"#ff8c42", fontSize:11, fontWeight:"900", letterSpacing:1, marginBottom:4 },
  titanBannerTitle: { color:"#fff", fontSize:15, fontWeight:"700", lineHeight:20 },
  titanBannerArrow: { color:"#ff8c42", fontSize:24, fontWeight:"900", marginLeft:12 },
  lockedCard:    { opacity:0.5, borderColor:C.border },
  toolIconBox:   { width:40, height:40, borderRadius:11, alignItems:"center", justifyContent:"center", marginBottom:8 },
  toolName:      { color:C.text1, fontSize:12, fontWeight:"800", marginBottom:3 },
  toolDesc:      { color:C.text3, fontSize:10, lineHeight:14 },
  // AI section
  aiSection:     { backgroundColor:C.surface, borderWidth:1, borderColor:"#b066ff30", borderRadius:14 },
  aiHeader:      { padding:14, borderBottomWidth:1, borderBottomColor:C.border },
  aiHeaderTxt:   { color:C.text3, fontSize:12, lineHeight:17 },
  aiItem:        { flexDirection:"row", alignItems:"center", padding:12, borderBottomWidth:1, borderBottomColor:C.border, gap:10 },
  aiItemName:    { flex:1, fontSize:13, fontWeight:"700" },
  aiBadge:       { borderRadius:100, paddingHorizontal:8, paddingVertical:2 },
  aiBadgeTxt:    { fontSize:9, fontWeight:"700" },
  aiTeaser:      { backgroundColor:C.surface, borderWidth:1, borderColor:"#b066ff30", borderRadius:14, padding:14, flexDirection:"row", alignItems:"center", marginBottom:14 },
  aiTeaserEye:   { color:"#b066ff", fontSize:8, fontWeight:"900", letterSpacing:1.5, marginBottom:4 },
  aiTeaserTitle: { color:C.text1, fontSize:15, fontWeight:"900", marginBottom:4 },
  aiTeaserSub:   { color:C.text3, fontSize:12, lineHeight:17 },
  // Card styles
  csCard:        { backgroundColor:C.surface, borderWidth:1, borderRadius:14, padding:14, flexDirection:"row", alignItems:"flex-start", marginBottom:8 },
  csName:        { fontSize:13, fontWeight:"800", marginBottom:3 },
  csDesc:        { color:C.text3, fontSize:11, lineHeight:15 },
  csBadge:       { borderWidth:1, borderRadius:100, paddingHorizontal:8, paddingTop:16, paddingBottom:10, marginLeft:8, flexShrink:0 },
  csBadgeTxt:    { fontSize:8, fontWeight:"900" },
  // Scans
  emptyCard:     { backgroundColor:C.surface, borderRadius:14, padding:28, alignItems:"center", marginBottom:8 },
  emptyTitle:    { color:C.text2, fontSize:14, fontWeight:"600", textAlign:"center", marginBottom:12 },
  emptyBtn:      { color:C.green, fontSize:14, fontWeight:"800" },
  scanRow:       { backgroundColor:C.surface, borderWidth:1, borderColor:C.border, borderRadius:12, padding:10, flexDirection:"row", alignItems:"center", gap:10, marginBottom:6 },
  scanThumb:     { width:48, height:48, borderRadius:8, flexShrink:0 },
  verdict:       { borderRadius:8, paddingHorizontal:8, paddingTop:16, paddingBottom:10, minWidth:48, alignItems:"center", flexShrink:0 },
  verdictTxt:    { fontSize:9, fontWeight:"900", letterSpacing:0.5 },
  scanName:      { color:C.text1, fontSize:13, fontWeight:"600", marginBottom:2 },
  scanMeta:      { color:C.text3, fontSize:11 },
  viewAll:       { alignItems:"center", paddingTop: 16, paddingBottom: 10 },
  viewAllTxt:    { color:C.green, fontSize:13, fontWeight:"600" },
});
