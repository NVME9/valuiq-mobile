import React, { useState, useEffect, useRef } from "react";
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, StatusBar, ActivityIndicator, Image, Linking, Keyboard } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { compressPhoto } from "../lib/image";
import { C } from "../lib/theme";
import { numericFieldProps } from "../components/KeyboardDoneBar";
import HeaderLogo from "../components/HeaderLogo";
import { analyzeSpecialty, emailFromToken } from "../lib/api";
import ShareButton from "../components/ShareButton";
import StagedProgress from "../components/StagedProgress";
import ProfitFlexHero from "../components/ProfitFlexHero";
import SegmentOutcomesBlock from "../components/SegmentOutcomesBlock";
import { classifyOutcome, ROI_BUY_MIN, metaForHeroVerdict, resolveHeroVerdict, type HeroVerdict } from "../lib/outcomeTier";

// Reusable collapsed-by-default section - local to this screen (not shared
// with ScannerScreen.tsx's identical-looking one) since it's presentational
// only, not a source of the kind of drift the pricing/verdict logic risks.
function CollapsibleSection({ title, expanded, onToggle, children }: { title: string; expanded: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <>
      <TouchableOpacity
        style={[s.infoCard,{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}]}
        onPress={onToggle} activeOpacity={0.85}
      >
        <Text style={s.infoLabel}>{title}</Text>
        <Text style={{color:C.text4,fontSize:12,fontWeight:"700"}}>{expanded ? "▲" : "▼"}</Text>
      </TouchableOpacity>
      {expanded && (
        <View style={[s.infoCard,{marginTop:-8,borderTopLeftRadius:0,borderTopRightRadius:0}]}>
          {children}
        </View>
      )}
    </>
  );
}

export const CATS = [
  { id:"sneakers", icon:"👟", label:"Sneaker Intelligence", desc:"Jordan, Dunk, Yeezy, New Balance, ASICS, Samba, On Running",
    fields:[{key:"brand",label:"Brand",ph:"e.g. Nike, Adidas, New Balance, Jordan Brand"},{key:"model",label:"Model / Colorway",ph:"e.g. Air Jordan 1 Retro High OG Chicago, Yeezy 350 V2 Zebra"},{key:"size",label:"US Size",ph:"e.g. 10, 10.5, 11"},{key:"condition",label:"Condition",ph:"e.g. Deadstock unworn, VNDS tried on once, Worn 5x"},{key:"box",label:"Box Status",ph:"e.g. OG box perfect, OG box damaged, No box"},{key:"extras",label:"Extras Included",ph:"e.g. Extra laces, Receipt, All tags attached"}] },
  { id:"designer_shoes", icon:"👠", label:"Designer Shoes", desc:"Louboutin, Chanel, Gucci, Jimmy Choo, Manolo Blahnik, Bottega",
    fields:[{key:"brand",label:"Designer Brand",ph:"e.g. Christian Louboutin, Chanel, Gucci, Bottega Veneta"},{key:"style",label:"Style Name / Model",ph:"e.g. So Kate 120, Ballet Flats, Princetown Mule"},{key:"size",label:"Size (EU/US)",ph:"e.g. EU 38 / US 8"},{key:"condition",label:"Condition",ph:"e.g. New in box, Worn once, Good with box and dustbag"},{key:"authentication",label:"Authenticity",ph:"e.g. Receipt, Dustbag, Auth card, Box"},{key:"material",label:"Material",ph:"e.g. Patent leather, Suede, Canvas"}] },
  { id:"handbags", icon:"👜", label:"Luxury Handbags", desc:"Chanel, Louis Vuitton, Hermes, Gucci, Prada, Bottega Veneta",
    fields:[{key:"brand",label:"Brand",ph:"e.g. Chanel, Louis Vuitton, Hermes, Prada"},{key:"model",label:"Model / Style",ph:"e.g. Classic Flap Medium, Neverfull MM, Birkin 30"},{key:"material",label:"Material / Color",ph:"e.g. Black caviar leather, Monogram canvas, Togo leather noir"},{key:"hardware",label:"Hardware Color",ph:"e.g. Gold hardware, Silver hardware, Palladium"},{key:"condition",label:"Condition",ph:"e.g. Pristine with tags, Excellent, Good with minor wear"},{key:"accessories",label:"Accessories Included",ph:"e.g. Dustbag, box, authenticity card, receipt"}] },
  { id:"watches", icon:"⌚", label:"Luxury Watches", desc:"Rolex, Omega, Patek Philippe, AP, IWC, Cartier, vintage",
    fields:[{key:"brand",label:"Brand",ph:"e.g. Rolex, Omega, Patek Philippe, Audemars Piguet"},{key:"model",label:"Model / Reference",ph:"e.g. Submariner Date 126610LN, Speedmaster Professional"},{key:"year",label:"Approximate Year",ph:"e.g. 2019, 1960s, Unknown"},{key:"condition",label:"Condition",ph:"e.g. Excellent full set, Good with box papers, Watch only"},{key:"box_papers",label:"Box & Papers",ph:"e.g. Full set B+P, Box only, No papers"},{key:"serial",label:"Serial / Reference Number",ph:"e.g. Serial starts with 5, Ref 116610"}] },
  { id:"wine", icon:"🍷", label:"Fine Wine", desc:"Bordeaux, Burgundy, Napa Cabs, Champagne, Barolo, Italian",
    fields:[{key:"winery",label:"Winery / Producer",ph:"e.g. Opus One, Dom Pérignon, Screaming Eagle, Pétrus"},{key:"vintage",label:"Vintage Year",ph:"e.g. 2015"},{key:"varietal",label:"Varietal / Type",ph:"e.g. Cabernet Sauvignon, Pinot Noir, Chardonnay"},{key:"region",label:"Region / Appellation",ph:"e.g. Napa Valley, Pomerol, Burgundy Côte de Nuits"},{key:"format",label:"Bottle Size",ph:"e.g. 750ml, Magnum 1.5L, Jeroboam 3L"},{key:"condition",label:"Label & Fill Condition",ph:"e.g. Perfect fill, Minor label scuff, Into neck"}] },
  { id:"spirits", icon:"🥃", label:"Spirits & Whiskey", desc:"Pappy, Blanton's, Macallan, Weller, Japanese, allocated bourbon",
    fields:[{key:"distillery",label:"Distillery / Brand",ph:"e.g. Pappy Van Winkle, Buffalo Trace, Macallan, Weller"},{key:"expression",label:"Expression / Name",ph:"e.g. 23 Year, Single Barrel, Double Oaked, BTAC"},{key:"ageStatement",label:"Age Statement",ph:"e.g. 12 Year, 23 Year, No Age Statement"},{key:"spiritType",label:"Spirit Type",ph:"e.g. Kentucky Bourbon, Scotch Single Malt, Japanese Whisky"},{key:"bottleSize",label:"Bottle Size",ph:"e.g. 750ml, 1L, 375ml"},{key:"condition",label:"Seal & Label Condition",ph:"e.g. Sealed perfect, Tax strip intact, Unopened"}] },
  { id:"cards", icon:"🃏", label:"Trading Cards", desc:"PSA/BGS graded, raw, Pokemon, MTG, sports rookies, vintage",
    fields:[{key:"cardType",label:"Card Type / Sport",ph:"e.g. Baseball, Pokemon, Magic: The Gathering, Basketball"},{key:"player",label:"Player / Character / Set",ph:"e.g. Mickey Mantle 1952 Topps, Charizard Base Set, LeBron Rookie"},{key:"year",label:"Year & Set Name",ph:"e.g. 1952 Topps, 1999 Base Set 1st Edition, 2003-04 Topps Chrome"},{key:"cardNumber",label:"Card Number",ph:"e.g. #311, #4/102, RC-LJ"},{key:"condition",label:"Condition / Grade",ph:"e.g. PSA 10 Gem Mint, BGS 9.5, Raw Near Mint"},{key:"variation",label:"Variation / Parallel",ph:"e.g. Holo rare, 1st Edition, Refractor, Gold /10"}] },
  { id:"vintage_clothing", icon:"👗", label:"Vintage Clothing & Streetwear", desc:"Supreme, Stussy, vintage band tees, Levis, varsity jackets",
    fields:[{key:"brand",label:"Brand / Label",ph:"e.g. Supreme, Stussy, Levi's, vintage band tee"},{key:"item",label:"Item Type",ph:"e.g. Box logo hoodie, 501 jeans, Varsity jacket, Graphic tee"},{key:"size",label:"Size",ph:"e.g. L, XL, 32x30, One size"},{key:"era",label:"Era / Year",ph:"e.g. 1990s, 2005 F/W season, Vintage 1970s"},{key:"condition",label:"Condition",ph:"e.g. Deadstock, Excellent, Good with fading"},{key:"details",label:"Notable Details",ph:"e.g. Selvedge denim, Single stitch, Made in USA"}] },
  { id:"jerseys", icon:"🏆", label:"Sports Jerseys & Memorabilia", desc:"Game-worn, autographed, rookie era, PSA authenticated, rare",
    fields:[{key:"player",label:"Player Name",ph:"e.g. Michael Jordan, Tom Brady, Wayne Gretzky"},{key:"team",label:"Team & Year",ph:"e.g. 1996 Chicago Bulls, 2007 New England Patriots"},{key:"type",label:"Item Type",ph:"e.g. Game-worn jersey, Signed photo, Rookie card, Bat"},{key:"authentication",label:"Authentication",ph:"e.g. PSA/DNA, JSA, Beckett, MLB authenticated, None"},{key:"condition",label:"Condition",ph:"e.g. Mint in case, Excellent, Good"},{key:"details",label:"Special Details",ph:"e.g. Championship season, MVP year, Final season"}] },
  { id:"instruments", icon:"🎸", label:"Musical Instruments", desc:"Gibson, Fender, vintage amps, Martin acoustics, rare synths",
    fields:[{key:"brand",label:"Brand / Maker",ph:"e.g. Gibson, Fender, Martin, Hammond, Moog"},{key:"model",label:"Model / Year",ph:"e.g. Les Paul Standard 1959, Stratocaster 1965, D-28 1970"},{key:"serial",label:"Serial Number",ph:"e.g. Starts with 9, No serial, #123456"},{key:"condition",label:"Condition",ph:"e.g. All original excellent, Refin, Mods, Player grade"},{key:"case",label:"Case / Extras",ph:"e.g. Original HSC, Gigbag, No case"},{key:"modifications",label:"Modifications",ph:"e.g. All original, Replaced tuners, Refret"}] },
  { id:"video_games", icon:"🎮", label:"Video Games & Consoles", desc:"Factory sealed, CIB, rare titles, complete collections, graded",
    fields:[{key:"title",label:"Game Title / Console",ph:"e.g. Super Mario Bros NES, Earthbound SNES, PS1 game"},{key:"platform",label:"Platform",ph:"e.g. NES, SNES, N64, PS1, Sega Genesis, Atari"},{key:"condition",label:"Condition",ph:"e.g. Factory sealed, CIB complete, Cart only, Wata 9.4"},{key:"region",label:"Region",ph:"e.g. US NTSC, PAL, Japan import"},{key:"graded",label:"Graded?",ph:"e.g. Wata 9.4 A, VGA 85, Raw ungraded"},{key:"extras",label:"Extras Included",ph:"e.g. Manual, poster, inserts all intact"}] },
  { id:"lego", icon:"🧱", label:"LEGO Sets", desc:"Retired sets, UCS Star Wars, Icons, sealed, rare minifigs",
    fields:[{key:"setName",label:"Set Name",ph:"e.g. Millennium Falcon, Eiffel Tower, Hogwarts Castle"},{key:"setNumber",label:"Set Number",ph:"e.g. 75192, 10307, 71043"},{key:"theme",label:"Theme",ph:"e.g. Star Wars, Icons, Harry Potter, Technic"},{key:"condition",label:"Condition",ph:"e.g. New sealed, Open complete, Used"},{key:"retired",label:"Retired?",ph:"e.g. Yes retired 2022, Still available"},{key:"completeness",label:"If Open: Complete?",ph:"e.g. 100% complete with manual, Missing 3 pieces"}] },
  { id:"funko", icon:"🎭", label:"Funko Pops", desc:"Chase variants, grail pops, SDCC exclusives, vaulted, 1000pc",
    fields:[{key:"character",label:"Character / Pop Name",ph:"e.g. Freddy Funko, Dumbo, Batman Blue Chrome"},{key:"number",label:"Pop Number",ph:"e.g. #01, #12, #287"},{key:"series",label:"Series / Line",ph:"e.g. Marvel, DC, Disney, SDCC 2019 exclusive"},{key:"condition",label:"Box Condition",ph:"e.g. Mint box, C8 minor dent, Box crease"},{key:"variant",label:"Variant Type",ph:"e.g. Chase 1/6, SDCC exclusive, Hot Topic exclusive, Standard"},{key:"vaulted",label:"Vaulted / Retired?",ph:"e.g. Yes vaulted 2018, Limited run 1000pc, Standard"}] },
  { id:"coins", icon:"🪙", label:"Coins & Currency", desc:"US coins, world coins, paper currency, bullion, error coins",
    fields:[{key:"coinType",label:"Coin / Note Type",ph:"e.g. Morgan Dollar, Peace Dollar, $2 Bill, Gold Eagle"},{key:"year",label:"Year & Mint Mark",ph:"e.g. 1921-D, 1884-S, 1916-D Mercury Dime"},{key:"grade",label:"Grade / Condition",ph:"e.g. MS-65, VF-30, Circulated, Proof"},{key:"certified",label:"Certified?",ph:"e.g. PCGS MS-65, NGC VF-35, Raw uncertified"},{key:"errors",label:"Errors / Varieties?",ph:"e.g. Double die obverse, VAM-4, No known errors"},{key:"toning",label:"Toning / Appearance",ph:"e.g. Original skin, Rainbow toning, Cleaned"}] },
  { id:"jewelry", icon:"💎", label:"Fine & Vintage Jewelry", desc:"Signed costume, sterling, diamonds, designer, estate pieces",
    fields:[{key:"maker",label:"Maker / Designer",ph:"e.g. Trifari, Monet, Cartier, unsigned"},{key:"material",label:"Material",ph:"e.g. 14k gold, Sterling silver, Platinum, Bakelite"},{key:"itemType",label:"Piece Type",ph:"e.g. Brooch, Necklace, Ring, Bracelet, Earrings"},{key:"era",label:"Era / Style",ph:"e.g. Art Deco 1930s, Mid-century 1950s, Victorian"},{key:"condition",label:"Condition",ph:"e.g. Excellent, Missing stones, Clasp needs repair"},{key:"stones",label:"Stones / Details",ph:"e.g. Old European cut diamond 1.2ct, Faux pearls, Rhinestones"}] },
  { id:"art", icon:"🖼️", label:"Art & Prints", desc:"Original art, limited prints, lithographs, signed, investment pieces",
    fields:[{key:"artist",label:"Artist Name",ph:"e.g. Norman Rockwell, Andy Warhol, Thomas Kinkade"},{key:"title",label:"Title / Subject",ph:"e.g. The Problem We All Live With, Marilyn Monroe"},{key:"medium",label:"Medium / Type",ph:"e.g. Oil on canvas, Lithograph, Screen print, Giclée"},{key:"size",label:"Size",ph:"e.g. 16x20 inches, 24x36"},{key:"signed",label:"Signed / Numbered?",ph:"e.g. Hand signed 45/500, Plate signed, Unsigned AP"},{key:"condition",label:"Condition",ph:"e.g. Excellent no foxing, Minor foxing, Canvas crack"}] },
  { id:"antiques", icon:"🏛️", label:"Antiques & Pottery", desc:"McCoy, Roseville, Fiestaware, Hull, Wedgwood, Royal Doulton",
    fields:[{key:"maker",label:"Maker / Marks",ph:"e.g. McCoy USA, Roseville, Fiestaware, unmarked"},{key:"pattern",label:"Pattern / Line Name",ph:"e.g. Butterprint, Magnolia, Cobalt Blue"},{key:"itemType",label:"Item Type",ph:"e.g. Vase, Cookie jar, Pitcher, Figurine"},{key:"era",label:"Approximate Era",ph:"e.g. 1940s, Art Deco 1930s, Victorian 1890s"},{key:"condition",label:"Condition",ph:"e.g. Mint no chips, Hairline crack, Chip on rim"},{key:"size",label:"Size / Dimensions",ph:"e.g. 8 inch vase, 12 inch bowl"}] },
  { id:"cameras", icon:"📸", label:"Cameras & Lenses", desc:"Leica, Hasselblad, vintage film, Nikon, Canon L glass, rare",
    fields:[{key:"brand",label:"Brand",ph:"e.g. Leica, Hasselblad, Nikon, Canon, Rolleiflex"},{key:"model",label:"Model",ph:"e.g. Leica M6, Hasselblad 500C/M, Nikon F3"},{key:"type",label:"Type",ph:"e.g. 35mm film SLR, Medium format, Rangefinder, Lens only"},{key:"condition",label:"Condition",ph:"e.g. Excellent CLA done, Good light seals needed, Parts only"},{key:"includes",label:"Included",ph:"e.g. Body + 50mm lens, Body only, Lens only"},{key:"serial",label:"Serial / Age",ph:"e.g. Black paint 1962, Chrome 1975, Unknown"}] },
  { id:"vintage_toys", icon:"🧸", label:"Vintage Toys & Games", desc:"Barbie, Hot Wheels, Star Wars vintage, GI Joe, Marx, tin toys",
    fields:[{key:"brand",label:"Brand / Maker",ph:"e.g. Mattel, Hasbro, Kenner, Marx, Ideal"},{key:"itemName",label:"Toy Name / Character",ph:"e.g. 1977 Luke Skywalker, #47 Hot Wheels, Barbie #1"},{key:"year",label:"Year / Era",ph:"e.g. 1977, 1960s, Original 1959 run"},{key:"condition",label:"Condition",ph:"e.g. Mint in sealed box, Complete loose, Used played with"},{key:"hasBox",label:"Original Box / Card?",ph:"e.g. Near mint box, Punch out box, No box, On original card"},{key:"completeness",label:"Complete?",ph:"e.g. 100% complete with accessories, Missing lightsaber, Figure only"}] },
  { id:"tools", icon:"🔧", label:"Vintage & Pro Tools", desc:"Snap-On, Craftsman USA, Stanley, Milwaukee, machinist tools",
    fields:[{key:"brand",label:"Brand",ph:"e.g. Snap-On, Craftsman USA, Stanley, Starrett"},{key:"item",label:"Item / Set",ph:"e.g. Socket set, Torque wrench, Machinist gauge"},{key:"era",label:"Era / Made In",ph:"e.g. Made in USA 1970s, Pre-1990 Craftsman, Unknown"},{key:"condition",label:"Condition",ph:"e.g. Excellent like new, Good working, Well used"},{key:"complete",label:"Complete?",ph:"e.g. Full set complete, Missing 3 sockets"},{key:"type",label:"Type",ph:"e.g. Hand tools, Power tool, Measuring tool"}] },
];

// Keywords used to map a freeform AI-returned category/item string (from the
// main scanner) to one of the specialty categories above.
const CATEGORY_KEYWORDS: Record<string,string[]> = {
  sneakers: ["sneaker", "jordan", "yeezy", "dunk"],
  designer_shoes: ["designer shoe", "heel", "louboutin", "pump"],
  handbags: ["handbag", "purse", "tote bag", "clutch"],
  watches: ["watch", "timepiece", "rolex", "omega"],
  wine: ["wine", "bordeaux", "champagne", "cabernet"],
  // AUDIT (2026-09-10): "scotch" and bare "spirit" removed - see the
  // CATEGORY GATE comment below. "scotch" alone false-matches Scotch tape,
  // Scotch-Brite, Scotch plaid, Scotch terrier (a dog breed - the exact
  // shape of the original heel/Heeler bug); bare "spirit" is even broader
  // (Spirit Airlines, Spirit Halloween, "team spirit," Ford/Plymouth
  // Spirit). Tightened to a compound phrase that still catches genuine
  // scans ("Macallan 18 scotch whisky" style itemNames) without matching
  // either false-positive family. whiskey/whisky/bourbon are specific
  // enough on their own to keep as-is.
  spirits: ["whiskey", "whisky", "bourbon", "scotch whisky", "scotch whiskey"],
  cards: ["trading card", "sports card", "pokemon", "tcg", "rookie card"],
  vintage_clothing: ["vintage clothing", "streetwear", "vintage tee", "band tee"],
  // AUDIT (2026-09-10): bare "jersey" is a genuine residual risk - "jersey
  // knit" is a common FABRIC descriptor ("jersey knit dress/top"), and
  // unlike heel/Heeler or scotch/Scotch-tape, a jersey-knit clothing item
  // and a real sports jersey share the SAME identify category (Clothing),
  // so the CATEGORY GATE below cannot separate them the way it does the
  // other landmines found in this audit - tightening or dropping the
  // keyword risks false-negativing the extremely common "[Player] [Team]
  // Jersey" itemName pattern, which contains neither "sports" nor "team"
  // adjacent to "jersey". Left as-is and flagged rather than guess-fixed;
  // see the retail-spine branch notes for this audit's full findings.
  jerseys: ["jersey", "memorabilia", "autographed", "game-worn"],
  instruments: ["guitar", "instrument", "amplifier", "synth"],
  video_games: ["video game", "console", "cartridge", "cib"],
  lego: ["lego"],
  funko: ["funko", "pop figure"],
  coins: ["coin", "currency", "bullion", "mint mark"],
  jewelry: ["jewelry", "jewellery", "necklace", "bracelet", "brooch", "earring"],
  art: ["painting", "lithograph", "art print", "fine art"],
  antiques: ["antique", "pottery", "porcelain", "figurine"],
  cameras: ["camera", "lens", "leica", "hasselblad"],
  vintage_toys: ["vintage toy", "action figure", "hot wheels", "barbie"],
  tools: ["power tool", "hand tool", "snap-on", "machinist"],
};

// CATEGORY GATE (2026-09-10, MEASURED, AUDITED FOR FULL COVERAGE): a "Bluey
// Heeler Family Home Magnetic Tile Set" (identify's own category: "Toys")
// matched designer_shoes - "heel" (one of designer_shoes's OWN keywords,
// meant for "high heels") is also a plain substring of "Heeler", the dog
// breed the whole Bluey franchise is named for. That's not a bad default
// anywhere in this file - there isn't one - it's pure substring matching
// over free text having no idea what a match is a substring OF. A word-
// boundary regex doesn't fix this either: "heel" needs to keep matching
// "heels"/"heeled" (word chars follow in both "heels" and "heeler"), so
// tightening the regex can't tell the real case apart from the false one
// using the keyword text alone. What CAN tell them apart is identify's own
// structured category ("Toys" is never plausibly "Designer Shoes,"
// regardless of what the item is named) - so keyword text is now only
// trusted to confirm a specialty identify's category already made
// plausible, never to single-handedly promote an unrelated category into
// one.
//
// AUDITED (2026-09-10): every one of this file's 20 specialty categories
// now has an entry below - the previous version of this gate covered only
// the 13 categories with an obvious 1:1 enum mapping and left the other 7
// (wine, spirits, instruments, coins, art, antiques, cameras) ungated on
// the assumption their keyword lists were low-collision. Re-checking found
// that assumption wrong for at least one: "champagne" (wine's own keyword,
// meant for the drink) is also a common FASHION COLOR NAME ("champagne
// dress," "champagne heels") - a Clothing/Jewelry item described that way
// would have false-matched Fine Wine before this fix, the exact same shape
// of bug as heel/Heeler. Gating wine to Other/Home (identify has no
// dedicated wine category) excludes it. The remaining additions
// (instruments/coins/art/antiques/cameras) close the same class of risk
// even where no live false-positive was caught yet - "lens" (cameras) can
// mean a contact lens, "coin" (coins) can mean a coin purse, "console"
// (video_games) can mean a console table, etc. - all excluded once the
// category itself has to be plausible first.
const CATEGORY_ALLOWED_AI_CATEGORIES: Record<string, string[]> = {
  sneakers: ["Shoes"],
  designer_shoes: ["Shoes"],
  handbags: ["Handbags"],
  watches: ["Jewelry", "Electronics"],
  wine: ["Other", "Home"],
  spirits: ["Other", "Home"],
  cards: ["Collectibles"],
  vintage_clothing: ["Clothing"],
  jerseys: ["Clothing", "Sports", "Collectibles"],
  instruments: ["Other"],
  video_games: ["Electronics", "Collectibles"],
  lego: ["Toys", "Collectibles"],
  funko: ["Toys", "Collectibles"],
  coins: ["Collectibles", "Other"],
  jewelry: ["Jewelry"],
  art: ["Antiques", "Collectibles", "Other"],
  antiques: ["Antiques", "Collectibles", "Home"],
  cameras: ["Electronics"],
  vintage_toys: ["Toys", "Collectibles"],
  tools: ["Tools"],
};

export function matchSpecialtyCategory(aiCategory: string|undefined|null, ...texts: (string|undefined|null)[]): typeof CATS[0] | null {
  const haystack = [aiCategory, ...texts].filter(Boolean).join(" ").toLowerCase();
  if (!haystack) return null;
  for (const cat of CATS) {
    const allowed = CATEGORY_ALLOWED_AI_CATEGORIES[cat.id];
    if (allowed && aiCategory && !allowed.includes(aiCategory)) continue;
    const keywords = CATEGORY_KEYWORDS[cat.id] || [];
    if (keywords.some(k => haystack.includes(k))) return cat;
  }
  return null;
}

interface Props { token:string; plan:string; scansLeft:number|null; setScansLeft:(n:number|null)=>void; onNavigate:(s:string, data?:any)=>void; onBack?:()=>void; onLogout:()=>void; navData?:any; }

// Mirrors ScannerScreen.tsx's OWNER_EMAILS - gates the parity-guard
// mismatch readout below (see the PARITY GUARD comment further down).
const OWNER_EMAILS = ["natev9@comcast.net", "nvisionsinc@gmail.com", "nathanrussell9@outlook.com"];

export default function SpecialtyScreen({ token, onNavigate, onBack, navData }: Props) {
  const isOwner = OWNER_EMAILS.includes(emailFromToken(token).toLowerCase());
  const [selectedCat, setSelectedCat] = useState<typeof CATS[0]|null>(
    navData?.category ? CATS.find(c => c.id === navData.category) || null : null
  );
  const [fields, setFields] = useState<Record<string,string>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [buyPriceInput, setBuyPriceInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [debugInfo, setDebugInfo] = useState<any>(null);
  const [showPlatforms, setShowPlatforms] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showVerify, setShowVerify] = useState(false);
  const [error, setError] = useState("");
  const resultScrollRef = useRef<ScrollView>(null);

  // The result view is buried below the fold if the keyboard is still open
  // from the last-focused field on the form (buy price / a category field)
  // - it stays open through the loading wait and covers the top of the new
  // result screen (nav + hero) until manually dismissed or scrolled past.
  // Force it closed the instant analysis starts, well before the result
  // ever renders.
  useEffect(() => {
    if (result) resultScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [result]);

  useEffect(() => {
    if (navData?.category) {
      const cat = CATS.find(c => c.id === navData.category);
      if (cat) setSelectedCat(cat);
    }
  }, [navData?.category]);

  async function pickPhoto() {
    if (photos.length >= 5) { setError("Up to 5 photos."); return; }
    const remaining = 5 - photos.length;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], base64: true, quality: 0.7,
      allowsMultipleSelection: true, selectionLimit: remaining,
    });
    if (res.canceled || !res.assets?.length) return;
    setError("");
    const picked = res.assets.slice(0, remaining);
    const compressed: string[] = [];
    for (const a of picked) {
      if (a.base64) compressed.push(await compressPhoto(a.base64));
    }
    if (compressed.length) setPhotos(prev => [...prev, ...compressed].slice(0, 5));
  }

  async function takePhoto() {
    if (photos.length >= 5) { setError("Up to 5 photos."); return; }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { setError("Enable camera access in Settings."); return; }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], base64: true, quality: 0.7 });
    if (!res.canceled && res.assets[0]?.base64) { const small = await compressPhoto(res.assets[0].base64 as string); setPhotos(prev => [...prev, small]); }
  }

  function removePhoto(i: number) { setPhotos(prev => prev.filter((_, idx) => idx !== i)); }

  async function analyze() {
    if (!selectedCat) return;
    if (!Object.values(fields).some(v => v.trim()) && photos.length === 0) { setError("Fill in at least one field or add a photo."); return; }
    Keyboard.dismiss();
    setLoading(true); setError("");
    try {
      const bp = Number(buyPriceInput) || 0;
      // debug:true (temporary) - surfaces _debug so the parity fix can be
      // verified on-device: brand extraction, deterministic pricing,
      // computed profit/ROI, and comp-cache behavior on rescan.
      const d = await analyzeSpecialty(token, selectedCat.id, fields, photos, bp, true);
      if (!d.success) throw new Error(d.error || "Analysis failed");
      setResult(d.result || d);
      setDebugInfo(d._debug || null);
    } catch (e: any) { setError(e.message || "Analysis failed. Try again."); }
    setLoading(false);
  }

  function reset() { setSelectedCat(null); setFields({}); setPhotos([]); setBuyPriceInput(""); setResult(null); setDebugInfo(null); setError(""); }
  function editAndRerun() { setResult(null); setDebugInfo(null); setError(""); }
  function scanAnother() { setFields({}); setPhotos([]); setBuyPriceInput(""); setResult(null); setDebugInfo(null); setError(""); }

  // ── CATEGORY GRID ──────────────────────────────────────
  if (!selectedCat) return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={s.nav}>
        <TouchableOpacity onPress={() => onBack?.()} style={s.navBack}><Text style={s.navBackText}>←</Text></TouchableOpacity>
        <View style={s.logoRow}><HeaderLogo textStyle={s.logoText}/></View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Text style={s.h1}>🏺 Specialty Scanner</Text>
        <Text style={[s.body, { marginBottom: 20 }]}>Expert AI with deep category knowledge — 10x more accurate than a general scan.</Text>
        <View style={s.catGrid}>
          {CATS.map(cat => (
            <TouchableOpacity key={cat.id} style={s.catCard} onPress={() => { setSelectedCat(cat); setFields({}); }} activeOpacity={0.7}>
              <Text style={s.catIcon}>{cat.icon}</Text>
              <Text style={s.catLabel}>{cat.label}</Text>
              <Text style={s.catDesc}>{cat.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  // ── RESULT ─────────────────────────────────
  if (result) {
    const enteredBp = Number(buyPriceInput) || 0;
    const heroProfit = Number(result.netProfit) || 0;
    const profitLabel = enteredBp > 0 ? "actual profit after fees" : "projected profit after fees";

    // AGREEMENT-ANCHOR MODEL (2026-09-07): the old notAFlipItem/thinData
    // suppression patchwork is gone (see lib/profitOracle.ts) - identify now
    // reasons a resale-value anchor for every item it can identify at all,
    // so specialty/route.ts always returns a real, honestly-badged price.
    // `suppressed` now means only the one remaining honest decline: genuine
    // non-identification (specialty/route.ts's honestNote is only ever set
    // for that case now - see its POST handler).
    const suppressed = !!result.honestNote;
    const suppressedHeadline = "Couldn't identify this item";
    const maxBuy = suppressed ? null : (result.buyTarget != null ? Number(result.buyTarget) : null);

    // Outcome tier - THE single source of truth for the verdict, the exact
    // same classifyOutcome() ScannerScreen.tsx calls. Weighs ROI, dollar
    // profit, AND velocity together - see outcomeTier.ts. Nothing on this
    // screen independently computes or displays a conflicting verdict.
    //
    // NO FABRICATED VERDICT (2026-08-25): same fix as ScannerScreen.tsx -
    // classifyOutcome must never run against a cost basis nobody entered.
    // lens/route.ts's sibling (specialty/route.ts) now zeroes netProfit/roi
    // server-side when unpriced, so feeding them here would produce a
    // dishonest "You'd lose $0. Skip it." instead of the old dishonest
    // "SKIP - only $X profit" off the max-buy ceiling. Reuses the skip
    // TIER'S LAYOUT (no big profit hero; Max Buy always ships) without
    // claiming a verdict this screen can't back up.
    const hasItemLevelSellEvidence = !!result.confirmedByMoat;
    let outcome = suppressed
      ? {
          tier: "skip" as const,
          emoji: "🔍",
          label: "NO VERDICT",
          copy: suppressedHeadline,
          accent: C.text3,
          adjustedROI: 0,
          daysUsed: 0,
        }
      // VERDICT GATE + ESTIMATE-LABEL BUG (2026-10-06): this screen never
      // had ScannerScreen.tsx's confirmedByMoat gate at all - a price
      // entered against an UNCONFIRMED sell price (confirmedByMoat:false,
      // a pure LLM guess) called classifyOutcome() straight, producing a
      // big verdict (HOT BUY/SKIP, real ROI% framing) the data couldn't
      // back up. AND the no-price branch below hardcoded label:"REAL DATA"
      // UNCONDITIONALLY - the live opposite of the bug ScannerScreen.tsx
      // had (which hardcoded "ESTIMATE" unconditionally) - both wrong for
      // the same reason: the label must reflect result.confirmedByMoat,
      // never a fixed string. See ScannerScreen.tsx's identical fix for the
      // measured real-scan case (UA polo, confirmedByMoat:true, correct
      // $15, still showed "ESTIMATE" there - the complementary bug lives
      // here).
      : (enteredBp > 0 && hasItemLevelSellEvidence)
      ? classifyOutcome({
          noFlipMargin: !!result.noFlipMargin,
          netProfit: heroProfit,
          roi: Number(result.roi) || 0,
          daysToSell: result.velocity?.estDaysToSale ?? null,
          velocityTier: result.velocity?.tier,
          sellThrough: result.velocity?.sellThrough,
          dataQuality: result.dataQuality,
          sellPrice: Number(result.sellPrice) || null,
          sellTimeLabel: result.timeToSell || null,
        })
      : {
          tier: "skip" as const,
          emoji: hasItemLevelSellEvidence ? "✅" : "🏷️",
          label: hasItemLevelSellEvidence ? "REAL DATA" : "UNCONFIRMED",
          copy: hasItemLevelSellEvidence
            ? (Number(result.sellPrice) > 0
                ? `Sells for about $${Math.round(Number(result.sellPrice))} (real data) — verdict needs your buy price.`
                : "Enter what you'd pay to see your real profit and verdict.")
            : (Number(result.sellPrice) > 0
                ? `Sells for about $${Math.round(Number(result.sellPrice))} (not yet confirmed by real sales of this exact item) — verify before buying.`
                : "Enter what you'd pay to see your real profit and verdict."),
          accent: hasItemLevelSellEvidence ? C.green : C.yellow,
          adjustedROI: 0,
          daysUsed: 0,
        };

    // RESULT-SCREEN HERO VERDICT (2026-10-09, EXACT PORT of deal-ai-pro's
    // lib/priceBasis.ts classifyHeroVerdict() - that function is the single
    // source of truth; if it changes, this block must change to match).
    // Mirrors ScannerScreen.tsx's identical override - see its own header
    // comment. Overrides outcome in place so every downstream read (isSkip,
    // heroOutcome, ProfitFlexHero) picks it up with no renaming. Never
    // fires on the suppressed ("couldn't identify") branch above - tier
    // stays "skip"/"NO VERDICT" there.
    //
    // FIXED (2026-10-09, MEASURED): this used to check (heroMedian!=null &&
    // enteredBp>=heroMedian) FIRST as its own PASS rule - a stale,
    // independently-invented stand-in for Rule 0 that the server never had
    // in this exact shape, AND never checked tier==="segment" for WORTH A
    // LOOK at all (so a segment-tier specialty scan could wrongly reach
    // SOLID, the one ladder step classifyHeroVerdict caps segment at).
    // sellThroughPct now reads result.sellThroughPct (the exact value the
    // server's own verdict call used for whichever tier won), not
    // segOut.sellThroughRate (segment-only, and not necessarily the tier
    // that actually priced this item).
    if (!suppressed && enteredBp > 0) {
      const segOut: any = result.segmentOutcomes;
      const tier: string = result.priceBasisTier || (result.confirmedByMoat ? "item_moat" : segOut ? "segment" : "ai_only");
      const heroSellThroughPct: number | null = result.sellThroughPct ?? null;
      const heroRoiVal = Number(result.roi) || 0;
      // SERVER IS SOURCE OF TRUTH (2026-11-16) - same fix as ScannerScreen.tsx's
      // identical headline block: result.heroVerdict.headline (the server's
      // real classifyHeroVerdict answer) wins whenever present; this inline
      // port only runs as a fallback for scans saved before the server
      // carried that field. Reads through the shared HeroVerdict type (not
      // a narrower local union) since the server can also send "CHECK ITEM"
      // - metaForHeroVerdict below is the one table that knows about it.
      const serverHeadline: HeroVerdict = (result.heroVerdict?.headline ?? null) as HeroVerdict;
      const headline: HeroVerdict = resolveHeroVerdict(serverHeadline, () =>
        tier === "ai_only" ? null
        : heroProfit <= 0 ? "PASS"
        : heroRoiVal < ROI_BUY_MIN ? "THIN"
        : tier === "segment" ? "WORTH A LOOK"
        : (heroRoiVal >= 50 && heroSellThroughPct != null && heroSellThroughPct >= 50) ? "WORTH A LOOK"
        : "SOLID"
      );
      if (headline != null) {
        const evidenceLine = segOut
          ? [
              segOut.medianSoldPrice != null ? `${segOut.label} resell ~$${Math.round(segOut.medianSoldPrice)}` : null,
              segOut.sellThroughRate != null ? `${Math.round(segOut.sellThroughRate)}% sell` : null,
              segOut.resolvedCount > 0 ? `${segOut.resolvedCount} resale outcomes` : null,
            ].filter(Boolean).join(" · ") || null
          : null;
        const meta = metaForHeroVerdict(headline)!;
        outcome = {
          tier: meta.tier,
          emoji: meta.emoji,
          label: headline,
          accent: meta.accent,
          copy: evidenceLine || outcome.copy,
          adjustedROI: outcome.adjustedROI,
          daysUsed: outcome.daysUsed,
        };
      }
    }
    const isSkip = outcome.tier === "skip";

    // PARITY GUARD (2026-10-09, owner-only) - see ScannerScreen.tsx's
    // identical guard for the full rationale (only genuinely comparable at
    // buyPrice=$0, the one price the server actually computed heroProfit/
    // result.roi/result.heroVerdict at). heroProfit/result.roi themselves
    // are read straight from the server on this screen (never locally
    // recomputed - see heroProfit's own definition above), so they can
    // never mismatch; only the locally-ported verdict classifier above can
    // drift from result.heroVerdict.
    let parityMismatchText: string | null = null;
    if (!suppressed && enteredBp === 0 && result.heroVerdict?.headline != null) {
      parityMismatchText = `MISMATCH verdict local null server ${result.heroVerdict.headline}`;
    }

    // REMOVED (2026-10-04, decision 8/10) - same fix as ScannerScreen.tsx:
    // realPlatformClaim is a brand+category-WIDE stat, never item-specific -
    // see that file's comment for the measured case this closes.
    const heroOutcome = outcome;

    const categoryLine = `${selectedCat.label}${result.confidence ? " - " + result.confidence + " confidence" : ""}`;

    // AGREEMENT-ANCHOR MODEL (Part 3/5): dataPhrase is result.agreementBadge
    // verbatim - the one honest label lib/profitOracle.ts computed
    // (buildBadge, keyed on agreeingCount) - never re-derived from
    // dataQuality/crowdConfidence tiers here, so this screen can't drift
    // from what the web scanner or ShareCard say about the identical scan.
    // SAY IT ONCE (2026-10-06) - same fix as ScannerScreen.tsx's identical
    // repeat: the goodBanner below ALSO shows result.agreementBadge
    // verbatim as its title whenever confirmedByMoat+priceData (its own
    // avg/range line is the new information there) - showing the same
    // "Based on N real reseller outcomes" string a second time here, right
    // above it, was a duplicate in exactly that case.
    const dataPhraseShownInBanner = !suppressed && result.confirmedByMoat && !!result.priceData;
    const dataPhrase = dataPhraseShownInBanner ? "Real sold data" : (result.agreementBadge || "Not enough matching sales yet");
    // DOUBLED PERIOD GUARD (2026-11-15, result-fix item 5, MEASURED:
    // "~$16.." on screen): dataPhrase can be result.agreementBadge
    // verbatim, a server string that may already end in its own ".". The
    // template literals below used to append ". " unconditionally, so a
    // badge already ending in "." produced two periods back to back once
    // rendered. Stripped here, once, instead of at every call site below.
    const dataPhraseClean = dataPhrase.replace(/\.+$/, "");
    // The claim must match the number: maxBuy is now the price where this
    // clears a genuine ~$10 profit floor (lib/profitMath.ts's computeMaxBuy)
    // - same fix as ScannerScreen.tsx.
    // maxBuy===0 (2026-10-19) - see ScannerScreen.tsx's identical comment:
    // fees+shipping alone already exceed the conservative sell price.
    // AT THE SHELF (2026-11-15, result-fix item 6): "You paid" implies a
    // purchase already happened - this screen is shown before that, while
    // the user is still deciding whether to buy at the tag price.
    const maxBuyReasoning = maxBuy == null ? "" : (
      maxBuy === 0
        ? `${dataPhraseClean}. Fees and shipping alone outweigh the typical resale price here - no buy price clears a real flip.`
        : enteredBp > 0
        ? (enteredBp <= maxBuy
            ? `${dataPhraseClean}. At $${enteredBp} — ${enteredBp <= maxBuy * 0.5 ? "strong buy, well under" : "under"} the ceiling.`
            : `${dataPhraseClean}. At $${enteredBp} — over the ceiling, margin is thinner than ideal.`)
        : `${dataPhraseClean}. Pay $${maxBuy} or less to make this a real flip (≥$10 profit after fees).`
    );
    // ONE BADGE PER RESULT (2026-10-06) - same fix as ScannerScreen.tsx's
    // identical bug: the "skip"-tier branch above (suppressed, AND the
    // REAL DATA/ESTIMATE no-verdict branch) already shows that exact label
    // as the top badge, so a bottom "● REAL DATA"/"● ESTIMATE" tag always
    // duplicated it. This screen never even routes through a real
    // BUY/SKIP/JUDGMENT verdict unless confirmedByMoat is true (the
    // classifyOutcome branch requires hasItemLevelSellEvidence) - so the
    // tag is only ever a genuinely NEW signal in that one case, same as
    // ScannerScreen.tsx. footNote-equivalent copy inside outcome.copy
    // already states the estimate/real distinction in prose either way.
    const dataTag = (!suppressed && enteredBp > 0 && hasItemLevelSellEvidence) ? "● REAL DATA" : undefined;
    const dataTagColor = C.green;
    const secondaryStats = [
      { label: "sell price", value: result.sellPrice != null ? "$" + Math.round(result.sellPrice) : "—" },
      { label: "ROI", value: result.roi ? result.roi + "%" : "—" },
      { label: "to sell", value: result.timeToSell || "pending" },
    ];
    const skipDetail = isSkip ? (result.honestNote || result.brandTagPrompt || null) : null;

    return (
    <SafeAreaView style={s.safe}>
      <View style={s.nav}>
        <TouchableOpacity onPress={reset} style={s.navBack}><Text style={s.navBackText}>←</Text></TouchableOpacity>
        <View style={s.logoRow}><HeaderLogo textStyle={s.logoText}/></View>
        <TouchableOpacity onPress={reset} style={[s.navBtn, { marginLeft: "auto" as any }]}><Text style={s.navBtnText}>New Scan</Text></TouchableOpacity>
      </View>
      <ScrollView ref={resultScrollRef} contentContainerStyle={{ padding: 20, paddingBottom: 80 }}>
        <View style={s.catBadge}>
          <Text style={{ fontSize: 22 }}>{selectedCat.icon}</Text>
          <Text style={s.catBadgeText}>{selectedCat.label}</Text>
        </View>

        {/* Real comps, tap to verify on eBay - genuinely NEW information
            (the actual avg/range of real listings) beyond what the hero
            headline/evidence line below already states, so this stays.
            REMOVED (2026-10-06, per spec - ONE caveat max): the "verify
            before buying" no-comps fallback branch and the separate
            isGoodDeal "💰 Good deal"/"⚠️ Thin margin" banner that used to
            sit here - both repeated a caveat/verdict the new hero headline
            + its single footNote below already state once. */}
        {!suppressed && result.confirmedByMoat && result.priceData ? (
          <TouchableOpacity style={s.goodBanner} onPress={() => result.priceData.ebaySearchUrl && Linking.openURL(result.priceData.ebaySearchUrl)}>
            <View style={{flex:1}}>
              <Text style={s.goodBannerTitle}>{result.agreementBadge}</Text>
              <Text style={s.goodBannerSub}>avg ${Math.round(result.priceData.avgPrice)} · range ${result.priceData.minPrice}–${result.priceData.maxPrice}</Text>
            </View>
            <Text style={{color:C.green}}>{'>'}</Text>
          </TouchableOpacity>
        ) : null}

        {/* THE hero: verdict + profit + max-buy (with reasoning) + key
            stats - the same ProfitFlexHero component and outcome (single
            source of truth) ScannerScreen.tsx uses. footNote is the ONE
            caveat this screen ever shows (per spec) - real data gets none
            at all, an AI estimate gets exactly this one short line. */}
        <ProfitFlexHero
          outcome={heroOutcome}
          itemName={result.identification || selectedCat.label}
          categoryLine={categoryLine}
          photoBase64={photos[0]}
          onEdit={editAndRerun}
          isSkip={isSkip}
          heroProfit={heroProfit}
          profitLabel={profitLabel}
          maxBuy={maxBuy}
          maxBuyReasoning={maxBuyReasoning}
          dataTag={dataTag}
          dataTagColor={dataTagColor}
          secondaryStats={secondaryStats}
          skipDetail={skipDetail}
          footNote={(!suppressed && !result.confirmedByMoat) ? "Not yet confirmed — verify before buying." : undefined}
        />

        {/* "What resellers made" (Part 3B, 2026-10-06) - same shared
            component/wording as ScannerScreen.tsx. */}
        <SegmentOutcomesBlock segment={result.segmentOutcomes} />

        {/* PARITY GUARD readout (2026-10-09, owner-only) - see this
            screen's own PARITY GUARD comment above. Fires only when the
            local verdict port disagrees with the server's heroVerdict at
            buyPrice=$0, which should never happen. */}
        {isOwner && !!parityMismatchText && (
          <Text style={{ color: C.red, fontSize: 10, fontFamily: "monospace" as any, marginHorizontal: 16, marginTop: 6 }}>
            {parityMismatchText}
          </Text>
        )}
        {isOwner && !!result.segmentOutcomes && (
          <Text style={{ color: C.text3, fontSize: 10, fontFamily: "monospace" as any, marginHorizontal: 16, marginTop: 4 }}>
            Segment outcomes: {result.segmentOutcomes.segmentLabel} [{result.segmentOutcomes.conditionBasis}] — {result.segmentOutcomes.resolvedCount} resolved / {result.segmentOutcomes.soldCount} sold
          </Text>
        )}

        {result.brandTagPrompt ? (
          <View style={[s.infoCard, { borderColor: C.yellow + "30", backgroundColor: "#1a1508" }]}>
            <Text style={[s.infoLabel, { color: C.yellow }]}>Add a brand/maker photo</Text>
            <Text style={s.infoText}>{result.brandTagPrompt}</Text>
          </View>
        ) : null}

        {/* Buy-oriented ONLY - genuinely depends on there being a cost basis/
            decision to act on (per-platform PROFIT numbers, sharing a find
            you've priced). Hidden on a skip verdict, already justified by
            its one reason in the hero above. */}
        {!isSkip && (
          <>
            {/* BUYER-FRAMED (replaces "appraisal"/"Sell price: See app"
                copy): leads with the item and the verdict, then the real
                profit after fees when there is one (the line is omitted
                entirely otherwise, never a fake/placeholder price), no
                eBay mention, no asking-price talk. */}
            <ShareButton compact
              message={
                (result.identification || selectedCat.label) + " — " + heroOutcome.label + ", via ValuIQ" +
                (heroProfit > 0 ? "\n+$" + Math.round(heroProfit) + " after fees" : "") +
                "\n\ngetvaluiq.com"
              }
            />

            {/* HONESTY SWEEP (2026-09-18): same fix as ScannerScreen.tsx -
                see its identical comment for the full rationale. */}
            {result.platformBreakdown && result.platformBreakdown.length > 0 && (
              <CollapsibleSection title={result.realPlatformClaim ? "WHERE THIS SELLS" : "LOWEST FEES"} expanded={showPlatforms} onToggle={() => setShowPlatforms(v => !v)}>
                {result.realPlatformClaim && (
                  <View style={{backgroundColor:C.surfaceHigh,borderRadius:10,padding:12,marginBottom:12,borderWidth:1,borderColor:C.green+"40"}}>
                    <Text style={{color:C.green,fontSize:15,fontWeight:"800"}}>
                      {result.realPlatformClaim.pct}% of resellers sold this online
                    </Text>
                    <Text style={{color:C.text3,fontSize:11,marginTop:2}}>
                      From {result.realPlatformClaim.n} real reported sales
                    </Text>
                  </View>
                )}
                <Text style={{color:C.text4,fontSize:10,fontWeight:"700",textTransform:"uppercase",marginBottom:8}}>
                  {result.realPlatformClaim ? "Profit by platform (after fees)" : "Ranked by profit after fees"}
                </Text>
                {result.platformBreakdown.map((pb: any, i: number) => (
                  <View key={pb.platform} style={{ marginBottom: 10 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <View style={{ width: 3, height: 16, borderRadius: 2, backgroundColor: i === 0 ? C.green : C.border }} />
                        <Text style={{ color: i === 0 ? C.text1 : C.text3, fontSize: 14, fontWeight: i === 0 ? "800" : "500" }}>{pb.platform}</Text>
                        {i === 0 && <Text style={{ color: C.green, fontSize: 9, fontWeight: "900" }}>LOW FEE</Text>}
                      </View>
                      <Text style={{ color: pb.netProfit < 0 ? C.red : (i === 0 ? C.green : C.text2), fontSize: 15, fontWeight: "800" }}>
                        {pb.netProfit < 0 ? "-$" + Math.abs(pb.netProfit) : "+$" + pb.netProfit} profit
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4, marginLeft: 9 }}>
                      <Text style={{ color: C.text4, fontSize: 11 }}>Sells ${pb.sellPrice}</Text>
                      <Text style={{ color: C.text4, fontSize: 11 }}>Fees {pb.feeRate}</Text>
                      <Text style={{ color: C.text4, fontSize: 11 }}>{pb.roi}% ROI</Text>
                      <Text style={{ color: C.text4, fontSize: 11 }}>Paid out {pb.payoutSpeed}</Text>
                    </View>
                  </View>
                ))}
              </CollapsibleSection>
            )}

            {result.verifyLinks && Object.keys(result.verifyLinks).length > 0 && (
              <CollapsibleSection title="VERIFY PRICES" expanded={showVerify} onToggle={() => setShowVerify(v => !v)}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {Object.entries(result.verifyLinks).map(([name, url]: any, i: number) => (
                    <TouchableOpacity key={i} style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 }} onPress={() => Linking.openURL(url as string)}>
                      <Text style={{ color: C.text1, fontSize: 12, fontWeight: "700" }}>{name} {"↗"}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </CollapsibleSection>
            )}
          </>
        )}

        {/* EXPERT DEPTH (2026-09-14 fix) - was inside the {!isSkip} block
            above, so a normal price-less scan (isSkip forced true just to
            reuse the skip tier's "no big hero" layout, NOT a real bad
            verdict - see the outcome ternary further up) hid this
            unconditionally, even though authFlags/conditionCurve/
            variantCheck/redFlags/valueAddMoves are category-specific expert
            content about what the item IS, not about whether you've decided
            to buy it. This is Specialty's entire differentiation from the
            main Scanner - it must show whenever the appraise step actually
            produced it, independent of verdict tier or priceEntered. */}
        {(result.authFlags?.length > 0 || result.redFlags?.length > 0) && (
          <CollapsibleSection title="AUTHENTICITY & RISK" expanded={showAuth} onToggle={() => setShowAuth(v => !v)}>
            {result.authFlags && result.authFlags.length > 0 && (
              <View style={{ marginBottom: result.redFlags?.length ? 12 : 0 }}>
                <Text style={[s.infoLabel, { color: C.red, marginBottom: 6 }]}>Authenticity / provenance flags</Text>
                {result.authFlags.map((flag: string, i: number) => (
                  <View key={i} style={{ flexDirection: "row", gap: 8, marginBottom: 6 }}>
                    <Text style={{ color: C.red, fontSize: 13 }}>{"•"}</Text>
                    <Text style={{ color: C.text2, fontSize: 13, lineHeight: 20, flex: 1 }}>{flag}</Text>
                  </View>
                ))}
              </View>
            )}
            {result.redFlags && result.redFlags.length > 0 && (
              <View>
                <Text style={[s.infoLabel, { color: C.yellow, marginBottom: 6 }]}>Watch out for</Text>
                {result.redFlags.map((flag: string, i: number) => (
                  <View key={i} style={{ flexDirection: "row", gap: 8, marginBottom: 6 }}>
                    <Text style={{ color: C.yellow, fontSize: 13 }}>{"•"}</Text>
                    <Text style={{ color: C.text2, fontSize: 13, lineHeight: 20, flex: 1 }}>{flag}</Text>
                  </View>
                ))}
              </View>
            )}
          </CollapsibleSection>
        )}

        {(result.variantCheck || result.conditionCurve || result.valueAddMoves || result.timing || result.listingTitle) && (
          <CollapsibleSection title="EXPERT ANALYSIS" expanded={showAnalysis} onToggle={() => setShowAnalysis(v => !v)}>
            {result.variantCheck ? (
              <View style={{ marginBottom: 12 }}>
                <Text style={[s.infoLabel, { color: C.green }]}>Variant check {"—"} this matters</Text>
                <Text style={s.infoText}>{result.variantCheck}</Text>
              </View>
            ) : null}
            {result.conditionCurve ? (
              <View style={{ marginBottom: 12 }}>
                <Text style={s.infoLabel}>Condition &amp; grade value</Text>
                <Text style={s.infoText}>{result.conditionCurve}</Text>
              </View>
            ) : null}
            {result.valueAddMoves ? (
              <View style={{ marginBottom: 12 }}>
                <Text style={[s.infoLabel, { color: C.green }]}>Value-add moves</Text>
                <Text style={s.infoText}>{result.valueAddMoves}</Text>
              </View>
            ) : null}
            {result.timing ? (
              <View style={{ marginBottom: 12 }}>
                <Text style={s.infoLabel}>Where &amp; when to sell</Text>
                <Text style={s.infoText}>{result.timing}</Text>
              </View>
            ) : null}
            {result.listingTitle ? (
              <View>
                <Text style={s.infoLabel}>Suggested listing title</Text>
                <Text style={s.infoText}>{result.listingTitle}</Text>
              </View>
            ) : null}
          </CollapsibleSection>
        )}

        <TouchableOpacity
          style={{backgroundColor:C.surface,borderRadius:12,padding:14,marginTop:10,borderWidth:1,borderColor:C.border,flexDirection:"row",alignItems:"center",gap:8}}
          onPress={editAndRerun}
          activeOpacity={0.8}
        >
          <Text style={{fontSize:16}}>✏️</Text>
          <View style={{flex:1}}>
            <Text style={{color:C.yellow,fontSize:13,fontWeight:"800"}}>Edit & Rerun</Text>
            <Text style={{color:C.text4,fontSize:11}}>Correct a field or photo and get fresh pricing</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={[s.greenBtn, { marginTop: 10 }]} onPress={scanAnother}>
          <Text style={s.greenBtnText}>Scan Another →</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.greenBtn, { marginTop: 8, backgroundColor: C.surface }]} onPress={reset}>
          <Text style={[s.greenBtnText, { color: C.text3 }]}>Change Category</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
    );
  }
  // ── INPUT FORM ─────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe}>
      <View style={s.nav}>
        <TouchableOpacity onPress={reset} style={s.navBack}><Text style={s.navBackText}>←</Text></TouchableOpacity>
        <View style={s.logoRow}><HeaderLogo textStyle={s.logoText}/></View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={{flexDirection:"row", alignItems:"center", gap:10, marginBottom:10}}>
          <View style={[s.catBadge, {marginBottom:0, flex:1}]}>
            <Text style={{ fontSize: 22 }}>{selectedCat.icon}</Text>
            <Text style={s.catBadgeText}>{selectedCat.label}</Text>
          </View>
          <TouchableOpacity onPress={reset} style={{borderWidth:1, borderColor:C.border, borderRadius:10, paddingHorizontal:12, paddingVertical:10}}>
            <Text style={{color:C.text3, fontSize:12, fontWeight:"700"}}>Change ↓</Text>
          </TouchableOpacity>
        </View>
        <View style={s.expertBadge}>
          <Text style={s.expertText}>⚡ Expert AI — Deep specialty knowledge activated</Text>
        </View>
        <Text style={[s.body, { marginBottom: 16 }]}>{selectedCat.desc}</Text>

        {error ? <View style={s.errBox}><Text style={s.errText}>{error}</Text></View> : null}

        {/* Photos (up to 5) */}
        <Text style={s.label}>Photos {photos.length > 0 ? "(" + photos.length + "/5)" : "(more angles = better appraisal)"}</Text>
        {photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:10}}>
            {photos.map((ph, i) => (
              <View key={i} style={{marginRight:8, position:"relative"}}>
                <Image source={{ uri: "data:image/jpeg;base64," + ph }} style={{ width: 84, height: 84, borderRadius: 10 }} resizeMode="cover" />
                <TouchableOpacity onPress={() => removePhoto(i)} style={{position:"absolute", top:-6, right:-6, backgroundColor:"#000", borderRadius:12, width:24, height:24, alignItems:"center", justifyContent:"center", borderWidth:1, borderColor:C.border}}>
                  <Text style={{color:"#fff", fontSize:14, fontWeight:"900"}}>{"\u00D7"}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}
        {photos.length < 5 && (
          <View style={{flexDirection:"row", gap:10, marginBottom:18}}>
            <TouchableOpacity onPress={takePhoto} style={[s.photoHalf, {borderColor:C.green+"40"}]} activeOpacity={0.8}>
              <Text style={{color:C.green, fontSize:13, fontWeight:"800"}}>Camera</Text>
              <Text style={{color:C.text4, fontSize:11}}>Take a photo</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={pickPhoto} style={s.photoHalf} activeOpacity={0.8}>
              <Text style={{color:C.text2, fontSize:13, fontWeight:"800"}}>Gallery</Text>
              <Text style={{color:C.text4, fontSize:11}}>Choose from library</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Optional buy price - drives real profit/ROI/max-buy math once
            comps resolve, same cost-basis resolution lens uses (entered
            price if given, else the computed max-buy ceiling). */}
        <View style={{ marginBottom: 14 }}>
          <Text style={s.label}>Your cost (optional)</Text>
          <TextInput
            style={s.input}
            value={buyPriceInput}
            onChangeText={v => setBuyPriceInput(v.replace(/[^0-9.]/g, ""))}
            placeholder="What you paid or are considering paying"
            placeholderTextColor={C.text4}
            {...numericFieldProps("decimal")}
          />
        </View>

        {/* Fields */}
        {selectedCat.fields.map(f => (
          <View key={f.key} style={{ marginBottom: 14 }}>
            <Text style={s.label}>{f.label}</Text>
            <TextInput
              style={s.input}
              value={fields[f.key] || ""}
              onChangeText={v => setFields(prev => ({ ...prev, [f.key]: v }))}
              placeholder={f.ph}
              placeholderTextColor={C.text4}
            />
          </View>
        ))}

        <TouchableOpacity style={[s.greenBtn, { marginTop: 8 }]} onPress={analyze} disabled={loading}>
          {loading
            ? <ActivityIndicator color={C.greenDark} />
            : <Text style={s.greenBtnText}>Get Expert Analysis →</Text>
          }
        </TouchableOpacity>
        {/* RETUNED (2026-08-19): the old 3300/900/2000ms budget (~6s total)
            was calibrated before appraise's max_tokens went back to 1400
            (see specialty/route.ts) to fix truncated-JSON failures on
            content-rich categories - a bigger token budget takes genuinely
            longer to generate, and real device testing now measures total
            time around ~25s, dominated by that appraise step. A 4th step
            splits the long tail so there's a visible transition partway
            through instead of one silent ~19s stall on a single label.
            Like lens's StagedProgress, the LAST step can only ever show an
            active spinner, never a false "done" checkmark, so a real total
            longer than this budget just means it keeps spinning honestly
            until the actual response arrives - it doesn't freeze or lie. */}
        {loading && (
          <StagedProgress
            active
            steps={[
              { label: "Identifying your item", ms: 4000 },
              { label: "Checking real reseller outcomes", ms: 1500 },
              { label: "Applying category expertise", ms: 12000 },
              { label: "Finalizing your appraisal", ms: 7500 },
            ]}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:          { flex: 1, backgroundColor: C.bg },
  nav:           { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10, gap: 8 },
  navBack:       { padding: 4 },
  navBackText:   { color: C.text3, fontSize: 24, lineHeight: 24 },
  logoRow:       { flexDirection: "row", alignItems: "center", gap: 8 },
  logoText:      { color: C.text1, fontSize: 16, fontWeight: "800", letterSpacing: -0.5 },
  navBtn:        { borderWidth: 1, borderColor: C.border, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  navBtnText:    { color: C.text3, fontSize: 12, fontWeight: "600" },
  h1:            { color: C.text1, fontSize: 24, fontWeight: "900", letterSpacing: -0.5, marginBottom: 4 },
  body:          { color: C.text2, fontSize: 14, lineHeight: 21 },
  label:         { color: C.text3, fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input:         { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 14, color: C.text1, fontSize: 14 },
  catGrid:       { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  catCard:       { width: "47%", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16 },
  catIcon:       { fontSize: 32, marginBottom: 10 },
  catLabel:      { color: C.text1, fontSize: 13, fontWeight: "800", marginBottom: 4 },
  catDesc:       { color: C.text4, fontSize: 11, lineHeight: 16 },
  catBadge:      { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 10, alignSelf: "flex-start" as any },
  catBadgeText:  { color: C.text1, fontSize: 15, fontWeight: "800" },
  expertBadge:   { backgroundColor: "#0a1500", borderWidth: 1, borderColor: C.green + "40", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 14 },
  expertText:    { color: C.green, fontSize: 12, fontWeight: "700" },
  photoBtn:      { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderStyle: "dashed", borderRadius: 14, padding: 20, alignItems: "center", marginBottom: 18 },
  photoBtnText:  { color: C.text4, fontSize: 13 },
  photoHalf:     { flex:1, backgroundColor:C.surface, borderWidth:1, borderColor:C.border, borderRadius:14, padding:16, alignItems:"center" },
  greenBtn:      { backgroundColor: C.green, borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  greenBtnText:  { color: C.greenDark, fontSize: 16, fontWeight: "900" },
  errBox:        { backgroundColor: "#1a0505", borderWidth: 1, borderColor: C.red + "40", borderRadius: 10, padding: 12, marginBottom: 12 },
  errText:       { color: C.red, fontSize: 13 },
  valCard:       { backgroundColor: "rgba(0,0,0,0.4)", borderWidth: 2, borderColor: C.green + "30", borderRadius: 20, padding: 24, alignItems: "center", marginBottom: 12 },
  valLabel:      { color: C.text4, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 8 },
  valAmount:     { color: C.green, fontSize: 38, fontWeight: "900", letterSpacing: -1, marginBottom: 4 },
  valSub:        { color: C.text3, fontSize: 13 },
  decCard:       { borderWidth: 2, borderRadius: 16, padding: 18, alignItems: "center", marginBottom: 12 },
  decText:       { fontSize: 28, fontWeight: "900", letterSpacing: -0.5 },
  infoCard:      { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 16, marginBottom: 10 },
  infoLabel:     { color: C.text4, fontSize: 10, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 },
  infoText:      { color: C.text2, fontSize: 13, lineHeight: 21 },
  debugLine:     { color: C.text4, fontSize: 11, lineHeight: 17, fontFamily: "monospace" as any },
  goodBanner:    { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.greenBg, borderWidth: 1.5, borderColor: C.greenBorder, borderRadius: 12, padding: 12, marginBottom: 12 },
  goodBannerTitle:{ color: C.green, fontSize: 13, fontWeight: "800", marginBottom: 2 },
  goodBannerSub: { color: C.text3, fontSize: 12 },
  limitedBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#1a1508", borderWidth: 1, borderColor: C.yellow + "40", borderRadius: 12, padding: 12, marginBottom: 12 },
  limitedText:   { color: C.yellow, fontSize: 12, fontWeight: "700", flex: 1 },
});
