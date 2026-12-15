// Draws web/icon-192.png, icon-512.png, icon-maskable-512.png and og.png from web/favicon.svg. Run once after changing the favicon:
// bun run radar:brand. No text on purpose (no font to ship); chat apps show the title and description beside the image.
import sharp from "sharp";

const svg = await Bun.file("web/favicon.svg").text();
const MARCA = "#0f0b19";
const icone = (n: number, folga: number) => sharp(Buffer.from(svg)).resize(n - 2 * folga, n - 2 * folga).extend({ top: folga, bottom: folga, left: folga, right: folga, background: MARCA });

await icone(192, 0).png().toFile("web/icon-192.png");
await icone(512, 0).png().toFile("web/icon-512.png");
await icone(512, 64).png().toFile("web/icon-maskable-512.png"); // maskable: the mark stays inside the safe circle
const marca = await sharp(Buffer.from(svg)).resize(360, 360).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: MARCA } }).composite([{ input: marca, gravity: "centre" }]).png({ compressionLevel: 9 }).toFile("web/og.png");
console.log("brand: icon-192, icon-512, icon-maskable-512, og");
