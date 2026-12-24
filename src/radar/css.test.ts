import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The page loads one generated stylesheet. The hand-written sheets and tailwind.css are its sources, so an edit that was not rebuilt must fail here.
const read = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const build = () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-css-"));
  const out = join(dir, "app.css");
  const run = Bun.spawnSync([process.execPath, "x", "--bun", "tailwindcss", "-i", "tailwind.css", "-o", out, "--minify"], { stdin: "ignore", stderr: "pipe", timeout: 60_000 });
  const css = run.exitCode === 0 ? read(out) : `build failed: ${run.stderr.toString()}`;
  rmSync(dir, { recursive: true, force: true });
  return css;
};

test("web/app.css is what `bun run css` builds from tailwind.css and the sheets (run it after editing one)", () => {
  expect(build()).toBe(read("web/app.css"));
}, 60_000); // a Tailwind build: over 5 s when the machine is busy

test("the bundle has no @apply, @theme or @import left: they are all resolved at build time", () => {
  const css = read("web/app.css");
  expect(css).not.toMatch(/@apply|@theme|@import/);
});

test("the page links the bundle, not the sheets it is made of", () => {
  const html = read("web/index.html");
  expect(html).toContain('<link rel="stylesheet" href="app.css">');
  for (const sheet of ["styles", "expectativa", "apuracao", "panorama"]) expect(html).not.toContain(`href="${sheet}.css"`);
});

// A token that nobody defines silently uses its fallback in both themes: the chosen round was black on black in the light one.
test("every custom property the sheets read is defined by a sheet or set by the page", () => {
  const sheets = ["tailwind", "web/styles", "web/expectativa", "web/apuracao", "web/aovivo-2t", "web/panorama", "web/social", "web/auditoria", "web/camara"].map((f) => read(`${f}.css`)).join("\n");
  const page = [...new Bun.Glob("web/*.{ts,html}").scanSync(".")].filter((f) => !f.endsWith(".test.ts")).map(read).join("\n");
  const defined = new Set([...`${sheets}\n${page}`.matchAll(/(?<!var\()(--[a-z0-9-]+)\s*["'`]?\s*[:,]/g)].map((m) => m[1]));
  const used = new Set([...sheets.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]!));
  expect([...used].filter((v) => !defined.has(v))).toEqual([]);
});
