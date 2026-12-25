// Monetag ad configuration for LootDrop.
//
// Ads are OFF until enabled below. Nothing is loaded from any ad network while
// MONETAG.enabled is false, so the prototype stays clean and fast.
//
// HOW TO TURN ON MONETAG (when your Monetag account is ready):
//   1. In the Monetag dashboard create the zones you want:
//        - "Vignette Banner"  (full-screen ad shown between page views, frequency-capped by Monetag)
//        - "In-Page Push"     (small notification-style banner in the corner)
//        - optional display banner zone
//   2. Monetag gives you a tag like:
//        <script src="https://<monetag-domain>/sdk.js" data-zone="1234567" ...></script>
//      Copy the script host and the zone number.
//   3. Paste them below, set enabled: true, commit and redeploy.
//   4. If Monetag asks you to verify the site, it may give you a line for ads.txt or a
//      meta tag. Put the ads.txt content in ADS_TXT below; it is served at /ads.txt.
//
// Keep it gamer-friendly: no popunders and no ads inside the mini-game play area.

export interface MonetagConfig {
  enabled: boolean;
  /** Script host Monetag gives you, e.g. "https://example-monetag-cdn.com/sdk.js" */
  vignetteScriptSrc: string;
  vignetteZoneId: string;
  inPagePushScriptSrc: string;
  inPagePushZoneId: string;
}

export const MONETAG: MonetagConfig = {
  enabled: false,
  vignetteScriptSrc: "",
  vignetteZoneId: "",
  inPagePushScriptSrc: "",
  inPagePushZoneId: "",
};

/** Paste Monetag's ads.txt line(s) here if they ask for it. Served at /ads.txt. */
export const ADS_TXT = "";

/** Where the clean banner placeholders sit. They render only when ads are enabled. */
export type AdSlot = "top" | "infeed" | "sidebar";

export function adSlot(slot: AdSlot): string {
  if (!MONETAG.enabled) return "";
  return `<div class="ad-slot ad-${slot}" data-ad-slot="${slot}" aria-label="Advertisement"><span>Advertisement</span></div>`;
}

export function adScripts(): string {
  if (!MONETAG.enabled) return "";
  const tags: string[] = [];
  if (MONETAG.vignetteScriptSrc && MONETAG.vignetteZoneId) {
    tags.push(`<script src="${MONETAG.vignetteScriptSrc}" data-zone="${MONETAG.vignetteZoneId}" async data-cfasync="false"></script>`);
  }
  if (MONETAG.inPagePushScriptSrc && MONETAG.inPagePushZoneId) {
    tags.push(`<script src="${MONETAG.inPagePushScriptSrc}" data-zone="${MONETAG.inPagePushZoneId}" async data-cfasync="false"></script>`);
  }
  return tags.join("\n");
}
