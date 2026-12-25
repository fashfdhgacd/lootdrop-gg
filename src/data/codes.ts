// Redeem-code seed data.
//
// HONESTY RULE: LootDrop does not redeem codes itself. Every entry below was copied from
// public community code trackers on 25 Dec 2026 and is labelled "community" (listed as
// working by those trackers on that date). Nothing here is marked "verified" by us, and no
// code was invented. Update LAST_CHECKED whenever the lists are refreshed.
//
// Sources checked 25 Dec 2026:
//  - Genshin / Honkai: Star Rail / Wuthering Waves / Zenless Zone Zero: gachafeed.moe
//  - Blox Fruits / Dress to Impress: rocodes.gg
//  - Mobile Legends: Bang Bang: aayyy.com + timesaver.gg cross-check (Pocket Gamer, Dexerto, PCGamesN)
//  - Free Fire: sportsdunia.com (Free Fire India daily codes, 25 Dec 2026)
//  - Brawl Stars: official link.brawlstars.com voucher links listed by clashloot.gg
//  - Clash Royale: official link.clashroyale.com voucher links listed by timesaver.gg

export const LAST_CHECKED = "2026-12-25T08:00:00Z";

export type CodeStatus = "community" | "verified";

export interface CodeEntry {
  code: string;          // the code text, or the voucher id for link rewards
  reward: string;
  status: CodeStatus;
  note?: string;
  link?: string;         // official claim link (Brawl Stars / Clash Royale vouchers)
  isNew?: boolean;
}

export interface GameCodes {
  slug: string;
  name: string;
  short: string;
  platform: string;
  publisher: string;
  accent: string;
  kind: "code" | "link";
  blurb: string;
  active: CodeEntry[];
  expired: CodeEntry[];
  howTo: string[];
  redeemUrl?: string;
  redeemLabel?: string;
  sourceNote: string;
}

const c = (code: string, reward: string, extra: Partial<CodeEntry> = {}): CodeEntry => ({ code, reward, status: "community", ...extra });
const v = (id: string, reward: string, host: "brawlstars" | "clashroyale"): CodeEntry => ({
  code: id,
  reward,
  status: "community",
  link: host === "brawlstars"
    ? `https://link.brawlstars.com/en/voucher/${id}`
    : `https://link.clashroyale.com/en/?action=voucher&code=${id}`,
});

export const GAMES: GameCodes[] = [
  {
    slug: "blox-fruits",
    name: "Blox Fruits",
    short: "BF",
    platform: "Roblox",
    publisher: "Gamer Robot Inc",
    accent: "#3b82f6",
    kind: "code",
    blurb: "Double XP boosts, free stat resets, cash and titles for the most-played anime RPG on Roblox.",
    active: [
      c("SUB2GAMERROBOT_EXP1", "Double XP (20 minutes)", { isNew: true }),
      c("starcodeheo", "Double XP (20 minutes)"),
      c("Sub2Fer999", "Double XP (20 minutes)"),
      c("SUB2GAMERROBOT_RESET1", "Free stat reset"),
      c("EASTEREXP", "Double XP (20 minutes)"),
      c("Lightningabuse", "Double XP (20 minutes)"),
      c("KITT_RESET", "Free stat reset"),
      c("Sub2UncleKizaru", "Free stat reset"),
      c("fudd10_v2", "$2 in-game cash"),
      c("Fudd10", "$1 in-game cash"),
      c("Bignews", "Exclusive title"),
      c("kittgaming", "Double XP (20 minutes)"),
      c("Sub2CaptainMaui", "Double XP (20 minutes)"),
      c("Enyu_is_Pro", "Double XP (20 minutes)"),
      c("Magicbus", "Double XP (20 minutes)"),
      c("JCWK", "Double XP (20 minutes)"),
      c("Bluxxy", "Double XP (20 minutes)"),
      c("TheGreatAce", "Double XP (20 minutes)"),
      c("Sub2OfficialNoobie", "Double XP (20 minutes)"),
      c("Sub2NoobMaster123", "Double XP (20 minutes)"),
      c("Axiore", "Double XP (20 minutes)"),
      c("Sub2Daigrock", "Double XP (15 minutes)"),
      c("TantaiGaming", "Double XP (15 minutes)"),
      c("StrawHatMaine", "Double XP (15 minutes)"),
    ],
    expired: [],
    howTo: [
      "Launch Blox Fruits on Roblox.",
      "Tap the gear icon on the left side of the screen to open Settings.",
      "Find the Redeem DLC Code box, paste the code and press Redeem.",
    ],
    sourceNote: "Listed as working by the RoCodes community tracker on 25 Dec 2026.",
  },
  {
    slug: "dress-to-impress",
    name: "Dress to Impress",
    short: "DTI",
    platform: "Roblox",
    publisher: "Dress To Impress Group",
    accent: "#ec4899",
    kind: "code",
    blurb: "Free outfits, accessories and runway items for Roblox's fashion competition hit.",
    active: [
      c("SNOWBALL", "Seasonal reward", { isNew: true }),
      c("RDC2026", "Reward item"),
      c("10BILLION", "Reward item"),
      c("LANADOLLDRESS", "Lana's Tutu rework"),
      c("PROUD", "Reward item"),
      c("LNY", "Lunar New Year items"),
      c("LIONDANCER", "Lion Dancer items"),
      c("KATSEYE", "Reward item"),
      c("CA11MEHHALEY", "Bear items"),
      c("BADDIE4LIFE", "Bow-tied heels"),
      c("FACECARD", "Faces"),
      c("BHM26", "Reward item"),
      c("CUPIDSCLOUD", "Reward item"),
      c("2026BADDIES", "Reward item"),
      c("2YEARS", "Reward item"),
      c("2GETHER", "Reward item"),
      c("RDC2025", "Lanyard and belt accessory"),
      c("VANILLAMACE", "Vanillamace item"),
    ],
    expired: [
      c("CH00P1E_B4CK_AGA1N", "Reward item"),
      c("ELPHABA", "Special dress"),
      c("GLINDA", "Special dress"),
    ],
    howTo: [
      "Join Dress to Impress on Roblox.",
      "Open the menu and tap the Codes button.",
      "Paste the code and confirm to add the item to your wardrobe.",
    ],
    sourceNote: "Listed as working by the RoCodes community tracker on 25 Dec 2026. Older codes can be hit-or-miss.",
  },
  {
    slug: "genshin-impact",
    name: "Genshin Impact",
    short: "GI",
    platform: "PC · Mobile · PS5 · Xbox",
    publisher: "HoYoverse",
    accent: "#38bdf8",
    kind: "code",
    blurb: "Primogems, Mora and enhancement materials from HoYoverse livestreams and events.",
    active: [
      c("IVYY41SS212I", "Reward not listed yet", { isNew: true }),
      c("ULBBS93Q1I7R", "Mora ×10,000, Adventurer's Experience ×10, Fine Enhancement Ore ×5, food ×10"),
      c("AMONGSNEZHNAYA", "Mora ×20,000, Hero's Wit ×3, Rimecurrant Ice Cream, Mint Jelly"),
      c("TSARITSASCALLTOARMS", "Primogem ×40, Mora ×20,000, Hero's Wit ×3"),
      c("GS73XIABBB", "Mora ×30,000, Hero's Wit ×3, Mystic Enhancement Ore ×5", { note: "Same rewards as GS73XOQOTQ" }),
      c("GS73XOQOTQ", "Mora ×30,000, Hero's Wit ×3, Mystic Enhancement Ore ×5", { note: "Same rewards as GS73XIABBB" }),
      c("ANASTASYA", "Mora ×20,000, Hero's Wit ×2, Mystic Enhancement Ore ×2"),
      c("BDDXLL2RKD9S", "Primogem ×60, Adventurer's Experience ×5"),
      c("QYJWFB784MFL", "Primogem ×60, Adventurer's Experience ×5"),
      c("PJ2KEBRAYSRM", "Primogem ×60, Adventurer's Experience ×5", { note: "Expires around 29 Dec 2026" }),
    ],
    expired: [
      c("THEHEADMAID", "Primogem ×100, Mora ×50,000"),
      c("CRYOARCHONAFS", "Primogem ×100, Hero's Wit ×5"),
      c("THEWORLDSHELOVES", "Primogem ×100, Mystic Enhancement Ore ×10"),
    ],
    howTo: [
      "Tap Copy next to a code.",
      "Open the official Genshin Impact gift redemption page (or Paimon Menu → Settings → Account → Redeem Code in game).",
      "Log in with your HoYoverse account, pick your server, paste the code and confirm.",
      "Collect the rewards from your in-game mail.",
    ],
    redeemUrl: "https://genshin.hoyoverse.com/en/gift",
    redeemLabel: "Official redemption page",
    sourceNote: "Listed as working by the Gachafeed code tracker on 25 Dec 2026.",
  },
  {
    slug: "honkai-star-rail",
    name: "Honkai: Star Rail",
    short: "HSR",
    platform: "PC · Mobile · PS5",
    publisher: "HoYoverse",
    accent: "#a78bfa",
    kind: "code",
    blurb: "Stellar Jade, Traveler's Guide and credits from official broadcasts and collaborations.",
    active: [
      c("5A5VAMGNBAV3", "Stellar Jade ×50, Credit ×10,000", { isNew: true }),
      c("STARRAILZZZERO", "Traveler's Guide ×3, Fluffy Multi-Functional Fan Glowstick ×2", { isNew: true }),
      c("5S6ZHRWTDNJB", "Stellar Jade ×60"),
      c("4TKSX77Y58QK", "Stellar Jade ×30, Traveler's Guide ×3, Condensed Aether ×5, Lost Gold Fragment ×4, Credit ×20,000"),
      c("STARRAILGIFT", "Stellar Jade ×50, Credit ×10,000, Traveler's Guide ×2, Bottled Soda ×5"),
      c("IFYOUAREREADINGTHIS", "Stellar Jade ×60, Fuel ×1"),
      c("FAREWELL", "Stellar Jade ×60, Fuel ×1"),
      c("CTK5DRQVT48F", "Reward not listed"),
      c("CREATIONNYMPH", "Stellar Jade ×60, Fuel ×1"),
      c("OMEGA", "Stellar Jade ×60, Fuel ×1"),
    ],
    expired: [
      c("2026HYFXOXO", "Stellar Jade ×60"),
      c("REDVELVETFR1", "Stellar Jade ×60"),
      c("4A5DU8BBHXT3", "Stellar Jade ×100, Refined Aether ×4"),
      c("7SLDDQTSZESF", "Stellar Jade ×100, Traveler's Guide ×5"),
      c("HT4DV8SBYFTB", "Stellar Jade ×100, Credit ×50,000"),
    ],
    howTo: [
      "Tap Copy next to a code.",
      "Open the official Honkai: Star Rail redemption page, or go to Phone → Menu → More → Redemption Code in game.",
      "Log in, choose your server, paste the code and confirm.",
      "Check your in-game mail for the rewards.",
    ],
    redeemUrl: "https://hsr.hoyoverse.com/gift",
    redeemLabel: "Official redemption page",
    sourceNote: "Listed as working by the Gachafeed code tracker on 25 Dec 2026.",
  },
  {
    slug: "wuthering-waves",
    name: "Wuthering Waves",
    short: "WuWa",
    platform: "PC · Mobile · PS5",
    publisher: "Kuro Games",
    accent: "#2dd4bf",
    kind: "code",
    blurb: "Astrite and upgrade materials. Livestream codes often expire within 24–48 hours.",
    active: [
      c("WUTHERINGGIFT", "Astrite ×50, Premium Resonance Potion ×2, Medium Revival Inhaler ×2, Medium Energy Bag ×2, Shell Credit ×10,000"),
    ],
    expired: [
      c("MECHREADY", "Astrite ×100, Premium Tuner ×20, Advanced Sealed Tube ×5"),
      c("NEWFEDERATION", "Astrite ×100, Premium Resonance Potion ×3, Advanced Revival Inhaler ×2"),
      c("CHAPTEROFTHEYEAR", "Astrite ×100, Premium Enclosure Tank III ×2, Shell Credit ×40,000"),
      c("TRAINOFSOULS", "Astrite ×100, Premium Resonance Potion ×3, Advanced Revival Inhaler ×2"),
      c("BLOOMINGFLOWERS", "Astrite ×100, Premium Enclosure Tank ×2, Shell Credit ×40,000"),
      c("SCHOOLLIFE", "Astrite ×100, Premium Tuner ×20, Advanced Sealed Tube ×5"),
    ],
    howTo: [
      "Tap Copy next to a code.",
      "In game open Terminal → Settings → Other Settings → Redemption Code.",
      "Paste the code and confirm, then claim the rewards from your mail.",
    ],
    sourceNote: "Listed as working by the Gachafeed code tracker on 25 Dec 2026.",
  },
  {
    slug: "zenless-zone-zero",
    name: "Zenless Zone Zero",
    short: "ZZZ",
    platform: "PC · Mobile · PS5 · Xbox",
    publisher: "HoYoverse",
    accent: "#facc15",
    kind: "code",
    blurb: "Polychromes and Dennies from version updates, livestreams and collabs.",
    active: [
      c("RETURN2ZZZ", "Polychrome ×60, Denny ×6,666", { isNew: true }),
      c("HOLLOWRUN34", "Polychrome ×20, Denny ×2,222"),
      c("LEVELUP34", "Polychrome ×20, Denny ×2,222"),
      c("INKSHIFT34", "Polychrome ×20, Denny ×2,222"),
      c("ZZZ34SUNBRINGER", "Polychrome ×60, Denny ×6,666"),
      c("ZZZHSRCOLLAB", "Polychrome ×50"),
      c("ZENLESSGIFT", "Polychrome ×50, Official Investigator Log ×2, W-Engine Power Supply ×3, Bangboo Algorithm Module ×1"),
    ],
    expired: [
      c("3BRINGER1202", "Polychrome ×120"),
      c("SUNCHASER", "Polychrome ×300, Senior Investigator Log ×2, W-Engine Energy Module ×3, Denny ×30,000"),
      c("LEVELUP33", "Polychrome ×20, Denny ×2,222"),
      c("INKSHIFT33", "Polychrome ×20, Denny ×2,222"),
      c("HOLLOWRUN33", "Polychrome ×20, Denny ×2,222"),
    ],
    howTo: [
      "Tap Copy next to a code.",
      "Open the official Zenless Zone Zero redemption page, or use Menu → More → Redemption Code in game.",
      "Log in, pick your server, paste the code and confirm.",
      "Collect the rewards from your in-game mail.",
    ],
    redeemUrl: "https://zenless.hoyoverse.com/redemption",
    redeemLabel: "Official redemption page",
    sourceNote: "Listed as working by the Gachafeed code tracker on 25 Dec 2026.",
  },
  {
    slug: "mobile-legends",
    name: "Mobile Legends: Bang Bang",
    short: "MLBB",
    platform: "Mobile",
    publisher: "Moonton",
    accent: "#60a5fa",
    kind: "code",
    blurb: "Diamond and summon rewards. MLBB codes are redeemed on the official Code Exchange website.",
    active: [
      c("es721azy3", "Diamonds and summon rewards (reported)"),
      c("k0m3fvyza", "Diamonds and summon rewards (reported)", { note: "Some lists also show it as expired" }),
      c("se237hey1", "Diamonds and summon rewards (reported)"),
    ],
    expired: [
      c("HOLAMLBB", "New-player rewards", { note: "New accounts only; listed expired by most trackers" }),
    ],
    howTo: [
      "Open the official MLBB Code Exchange page.",
      "Enter your Game ID and Zone ID (tap your profile in game to find them).",
      "Tap Send, then copy the verification code from your in-game mailbox.",
      "Paste the verification code and the redeem code, tap Redeem, and collect rewards from your mail.",
    ],
    redeemUrl: "https://www.mobilelegends.com/codexchange",
    redeemLabel: "Official Code Exchange",
    sourceNote: "Listed by AAYYY on 25 Dec 2026 and cross-checked by Timesaver against Pocket Gamer, Dexerto and PCGamesN (early December 2026).",
  },
  {
    slug: "free-fire",
    name: "Free Fire",
    short: "FF",
    platform: "Mobile",
    publisher: "Garena",
    accent: "#fb923c",
    kind: "code",
    blurb: "Daily reward codes for skins, emotes and bundles. Free Fire codes are often region-specific and expire fast.",
    active: [
      "WD2ATK3ZEA55", "FK3J9H5G1F7D", "P3LX6V9TM2QH", "FFPLUFBVSLOT", "6KWMFJVMQQYG",
      "J3ZKQ57Z2P2P", "FZ5X1C7V9B2N", "BR43FMAPYEZZ", "RD3TZK7WME65", "FU1I5O3P7A9S",
      "UPQ7X5NMJ64V", "FM6N1B8V3C4X", "ZRW3J4N8VX56", "FFR4G3HM5YJN", "F7F9A3B2K6G8",
      "S9QK2L6VP3MR", "FE2R8T6Y4U1I", "FP9O1I5U3Y2T", "FT4E9Y5U1I3O", "FA3S7D5F1G9H",
    ].map((code, i) => c(code, "Free Fire India reward (skin, emote or bundle)", { isNew: i < 3, note: "Free Fire India · 25 Dec 2026" })),
    expired: [],
    howTo: [
      "Open the official Free Fire reward redemption site (reward.ff.garena.com).",
      "Log in with your Free Fire account.",
      "Paste the code and press Confirm.",
      "Check your in-game mail for the reward.",
    ],
    redeemUrl: "https://reward.ff.garena.com/",
    redeemLabel: "Official reward site",
    sourceNote: "Free Fire India daily codes published by Sportsdunia for 25 Dec 2026. Daily codes can expire within hours and may not work outside India.",
  },
  {
    slug: "brawl-stars",
    name: "Brawl Stars",
    short: "BS",
    platform: "Mobile",
    publisher: "Supercell",
    accent: "#fde047",
    kind: "link",
    blurb: "Brawl Stars gives free rewards through official claim links (pins, sprays, coins, icons) instead of typed codes.",
    active: [
      v("49966048-c8a6-4b6c-809b-b1e9896cf76d", "Thinking Pin", "brawlstars"),
      v("04b98c55-f411-4656-bbec-ef47b46ef1fa", "Skull Candle Spray", "brawlstars"),
      v("7bae5a2d-2afa-4e58-8f9b-dab2d987834c", "Thief Pin", "brawlstars"),
      v("6bb96c6a-bb06-4b06-aae8-4de28c39474d", "100 Coins", "brawlstars"),
      v("24321637-3978-4f14-a258-a1a713d17213", "500 Coins", "brawlstars"),
      v("963326be-8393-492e-91ea-b19325ffb088", "Hank April Fools Spray", "brawlstars"),
      v("fad039a8-4850-4a09-b1dd-f673afec5aa7", "Steampunk Bulb Pin (Brawl Talk)", "brawlstars"),
      v("da19cd17-68af-4ed9-8671-b974a3a73356", "Cactus Fine Player Icon", "brawlstars"),
      v("e4a3bb44-95fd-48d1-9fe6-378619bf2eb9", "Brawl Talk Pin", "brawlstars"),
      v("04f69983-0712-49b3-af7a-3718398c4517", "Subway Surfers Spray", "brawlstars"),
      v("cbd9bc12-423e-4a32-be45-590b0ebc52ad", "Upside Down Pin", "brawlstars"),
    ],
    expired: [],
    howTo: [
      "Open a reward link on the phone or tablet where Brawl Stars is installed.",
      "Brawl Stars opens and asks you to claim the reward.",
      "Confirm, then check your account for the pin, spray, icon or coins.",
      "Each link works once per account.",
    ],
    sourceNote: "Official link.brawlstars.com voucher links listed as active by Clash Loot on 25 Dec 2026.",
  },
  {
    slug: "clash-royale",
    name: "Clash Royale",
    short: "CR",
    platform: "Mobile",
    publisher: "Supercell",
    accent: "#818cf8",
    kind: "link",
    blurb: "Clash Royale free rewards come as official claim links and QR codes: Lucky Chests, Gold, emotes and banners.",
    active: [
      v("00244d0d-c647-47e0-b81e-ccbf2562f6e7", "Magic Lucky Chest (official 21 Dec QR)", "clashroyale"),
      v("04624199-c33d-458d-9907-7d9ad68bf53b", "Lucky Chest (second 21 Dec QR)", "clashroyale"),
      v("a698a593-6559-4693-a7fa-563727e01f51", "Magic Lucky Chest (17 Dec)", "clashroyale"),
      v("15d08624-6a7c-49b5-940b-54e1127659c4", "Magic Lucky Chest (November)", "clashroyale"),
      v("2c13ee10-68de-4cc6-940e-57cfb9aebb0c", "1,000 Gold", "clashroyale"),
      v("7e43c296-949e-4e35-8e11-1096e1ddb535", "Electro Giant Peek emote", "clashroyale"),
      v("946d6edb-b658-496e-99ef-157e410846e7", "Evo Princess emote", "clashroyale"),
      v("6884f0e3-367c-4449-93ef-fb4e17ac55a1", "Skeleton Shield Bang emote", "clashroyale"),
      v("bf578c2b-bc44-4312-8c61-5e513b6fb817", "Royal Ghost \"Boo\" emote", "clashroyale"),
      v("c3696acf-ccbc-4fb9-b024-e520af0d66e1", "Snowglobe banner set", "clashroyale"),
      v("a022bc73-20fc-4cb8-bccb-34359bd7533d", "Kiss the Cup banner set", "clashroyale"),
      v("691d20f2-fb4c-4193-b820-d96f517ae781", "Movie banner set", "clashroyale"),
    ],
    expired: [],
    howTo: [
      "Open a reward link on the phone or tablet where Clash Royale is installed.",
      "Clash Royale opens and shows the reward.",
      "Tap Claim and collect it.",
      "Each link works once per account.",
    ],
    sourceNote: "Official link.clashroyale.com voucher links listed as active by Timesaver (checked 21–24 Dec 2026).",
  },
  {
    slug: "fisch",
    name: "Fisch",
    short: "Fisch",
    platform: "Roblox",
    publisher: "Fisching Corporation",
    accent: "#0ea5e9",
    kind: "code",
    blurb: "Free bobbers, bait, rods and boosts for Roblox's popular fishing adventure.",
    active: [
      c("MerryFischmas3", "250 Peppermints, and 30 minutes of Insight."),
      c("CARBON", "Carbon"),
      c("Chess", "Chess Table"),
      c("SuperSecretMikuCode249", "30 Candy Cane Cluster, 30 Gingerbread Grub, 30 Mistletoe Cluster, 15 Northstar Bait and Miku's Melody."),
      c("MerryChristmas", "500 Peppermints, Santa Companion Skin Him, 🎅 Title, Lucky for 1 hour, Insight for 1 hour, 30 Candy Cane Cluster, 30 Gingerbread Grub, 30 Mistletoe Cluster, and 15 Northstar Bait."),
    ],
    expired: [
      c("ImFreezing", "250 Peppermints, and 30 minutes of Lucky+."),
      c("SCARLET", "Scarlet"),
      c("NorthstarCrashed", "Snowflake Bobber, 15 Candy Cane Cluster, 15 Gingerbread Grub, 15 Mistletoe Cluster, and 10 Northstar Bait Baits"),
      c("TurkeyTime", "50 Mini Pinecones, 50 Pumpkin Pie Bits, and 50 Stuffing Pieces Bait; gobble gobble yo Title; and 30 minutes of Lucky+"),
      c("AdventSoon", "50 Mini Pinecones, 50 Pumpkin Pie Bits, 50 Stuffing Pieces, and Jolly Elf Companion Hat"),
      c("TurkeySoon", "1000 C$, Alpha Title, 50 Instant Catcher, 50 Luminous Larva, and 30 minutes of Lucky+."),
    ],
    howTo: [
      "Launch Fisch on Roblox.",
      "Open Settings and scroll to the Codes section.",
      "Paste the code and press submit. Codes are not case-sensitive.",
    ],
    sourceNote: "Fallback list copied from the community wiki on 25 Dec 2026; replaced automatically when the live wiki sync succeeds.",
  },
  {
    slug: "cookie-run-kingdom",
    name: "Cookie Run: Kingdom",
    short: "CRK",
    platform: "Android · iOS",
    publisher: "Devsisters",
    accent: "#f59e0b",
    kind: "code",
    blurb: "Free Crystals, Rainbow Cubes and event rewards from official Cookie Run: Kingdom coupon codes.",
    active: [
      c("TODEARESTFROMIHWAN", "3 Choice Chest, 200 Juicy Stamina Jelly, 3 Butter Amber, 10 Fateful Cookie Cutter, 200 Beascuit Dough"),
      c("KDHXCRK2026", "5 Fateful Cookie Ticket, 3000 Crystal, 1500 Rainbow Cube, 50 Beascuit Dough, 1 Butter Amber"),
      c("2MSUBSCRIBERSCRK", "10000 Crystal, 7000 Rainbow Cube, 3000 Choco Chalk"),
      c("DEVNOW2026THANKU", "3000 Crystal, 1500 Rainbow Cube"),
      c("BACK2BASICS2026", "3000 Crystal, 1500 Rainbow Cube, 1000 Choco Chalk"),
      c("COOKIERUNXIDUS", "500 Crystal"),
    ],
    expired: [
      c("CRKINTAIWAN2026", "1 Butter Amber, 50 Beascuit Dough, 1 Skill Powder Concentrate, 1 Star Jelly Concentrate, 100 Juicy Stamina Jelly"),
      c("CRKINTAIPEI2026", "5 Fateful Cookie Cutter, 3000 Crystal, 1500 Rainbow Cube, 50 Beascuit Dough, 1 Butter Amber"),
      c("CRKTWILIGHTLIVE", "15 Fateful Cookie Cutter, 5000 Crystal, 4500 Rainbow Cube, 200 Beascuit Dough, 3 Butter Amber"),
      c("KINGDOMSTAR2026", "555 Star Jelly, 555 Star Jelly, 555 Star Jelly, 555 Star Jelly, 555 Star Jelly"),
      c("CRKANIMEIMPULSE2026", "5000 Crystal, 3000 Rainbow Cube"),
      c("XMASINKINGDOM", "In-game rewards"),
    ],
    howTo: [
      "Open Cookie Run: Kingdom and tap the gear icon.",
      "Choose the Coupon / Redeem Code option (a DevPlay account is required).",
      "Paste the code and claim the rewards from your mailbox.",
    ],
    sourceNote: "Fallback list copied from the community wiki on 25 Dec 2026; replaced automatically when the live wiki sync succeeds.",
  },
];

export function getGame(slug: string): GameCodes | undefined {
  return GAMES.find((g) => g.slug === slug);
}
