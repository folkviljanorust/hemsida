/**
 * Bygger dist/ från folkviljan-github-pages/ (källan till hemsidan).
 *
 * Utöver kopian läggs till:
 *  - /nyheter.json (nyhetsindex för bannern och nyhetslistorna) från JSON-LD i nyhetssidorna
 *  - <script src="/assets/banner.js" defer> på alla sidor
 *  - <script src="/assets/nyhetslista.js" defer> på alla sidor
 *
 * Innan kopian körs scripts/nyhet.mjs för varje fil i nyheter/, så att en ny
 * nyhet räcker att lägga in som JSON-fil – sidan, listkorten och sitemap
 * genereras då automatiskt vid bygget.
 *
 * HTML:en lämnas i övrigt orörd. Toppbannern och menylänken till /moten/
 * sätts in av banner.js i webbläsaren, efter React-hydreringen.
 */
import { cpSync, rmSync, mkdirSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const src = join(root, "folkviljan-github-pages");
const dist = join(root, "dist");

if (!existsSync(src)) {
  console.error("Saknar mappen folkviljan-github-pages/");
  process.exit(1);
}

// Nyheter ur nyheter/<slug>.json -> sida, listkort, startkort, sitemap
const nyhetsdir = join(root, "nyheter");
if (existsSync(nyhetsdir)) {
  const filer = readdirSync(nyhetsdir).filter((f) => f.endsWith(".json")).sort();
  for (const fil of filer) {
    const slug = fil.replace(/\.json$/, "");
    execFileSync(process.execPath, [join(root, "scripts", "nyhet.mjs"), slug], { stdio: "inherit" });
  }
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(src, dist, { recursive: true });
writeFileSync(join(dist, "CNAME"), "www.folkviljanorust.se\n");
writeFileSync(join(dist, ".nojekyll"), "");

function htmlFiler(dir) {
  const ut = [];
  for (const namn of readdirSync(dir)) {
    const p = join(dir, namn);
    if (statSync(p).isDirectory()) ut.push(...htmlFiler(p));
    else if (namn.endsWith(".html")) ut.push(p);
  }
  return ut;
}

// Nyhetsindex: slug, datum, kategori, rubrik och ingress från NewsArticle-JSON-LD
const nyheter = [];
const aktuellt = join(dist, "aktuellt");
if (existsSync(aktuellt)) {
  for (const namn of readdirSync(aktuellt)) {
    if (namn === "index.html") continue;
    const p = join(aktuellt, namn, "index.html");
    if (!existsSync(p)) continue;
    const html = readFileSync(p, "utf8");
    const m = html.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"NewsArticle"[\s\S]*?)<\/script>/);
    if (!m) continue;
    try {
      const ld = JSON.parse(m[1]);
      nyheter.push({ slug: namn, date: ld.datePublished, title: ld.headline, excerpt: ld.description, category: ld.articleSection || "" });
    } catch {}
  }
}
nyheter.sort((a, b) => (a.date < b.date ? 1 : -1));
writeFileSync(join(dist, "nyheter.json"), JSON.stringify(nyheter, null, 2) + "\n");

// Skript på alla sidor (inget annat i HTML:en ändras)
const SKRIPT = ["/assets/banner.js", "/assets/nyhetslista.js"];
for (const fil of htmlFiler(dist)) {
  let html = readFileSync(fil, "utf8");
  let andrad = false;
  for (const s of SKRIPT) {
    if (!html.includes(s)) {
      html = html.replace("</body>", '<script src="' + s + '" defer></script></body>');
      andrad = true;
    }
  }
  if (andrad) writeFileSync(fil, html);
}

console.log("Byggt dist/ från folkviljan-github-pages/ (" + nyheter.length + " nyheter i nyhetsindexet)");
