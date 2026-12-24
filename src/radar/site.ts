// Public origin of the site, shared by preview pages and the Atom feed. RADAR_PUBLIC_URL overrides it for other deploys.
export const SITE = process.env.RADAR_PUBLIC_URL ?? "https://eleicoes-radar.antonio-code.duckdns.org";
export const FEED_PATH = "/api/aovivo/feed.xml";
