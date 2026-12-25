// Monetag ad configuration for LootDrop.
//
// Ads are ON: Vignette 12566160 and In-Page Push 12566167 on public pages only.
// /pemilik uses its own template and never calls adScripts().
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
  enabled: true,
  vignetteScriptSrc: "https://n6wxm.com/vignette.min.js",
  vignetteZoneId: "12566160",
  inPagePushScriptSrc: "https://nap5k.com/tag.min.js",
  inPagePushZoneId: "12566167",
};

/** Exact Monetag tags issued for lootdrop.web.id. */
const VIGNETTE_TAG = `<script>(function(s){s.dataset.zone='12566160',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`;
const IN_PAGE_PUSH_TAG = `<script>(function(s){s.dataset.zone='12566167',s.src='https://nap5k.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>`;

/** Paste Monetag's ads.txt line(s) here if they ask for it. Served at /ads.txt. */
export const ADS_TXT = "";

/** Where the clean banner placeholders sit. They render only when ads are enabled. */
export type AdSlot = "top" | "infeed" | "sidebar";

export function adSlot(_slot: AdSlot): string {
  // No display-banner zone was created. Do not render empty "Advertisement" placeholders.
  return "";
}

export function adScripts(): string {
  if (!MONETAG.enabled) return "";
  return [VIGNETTE_TAG, IN_PAGE_PUSH_TAG].join("\n");
}
