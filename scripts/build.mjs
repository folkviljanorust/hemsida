/**
 * Bygger dist/ från folkviljan-github-pages/ (källan till hemsidan).
 *
 * Utöver kopian läggs till:
 *  - dynamisk toppbanner (banner.js) på alla sidor
 *  - menylänk och sidfotslänk till /moten/
 *  - /nyheter.json (nyhetsindex för bannern) från JSON-LD i nyhetssidorna
 */
import { cpSync, rmSync, mkdirSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const src = join(root, "folkviljan-github-pages");
const dist = join(root, "dist");

if (!existsSync(src)) {
  console.error("Saknar mappen folkviljan-github-pages/");
  process.exit(1);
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

// Nyhetsindex: slug, datum, rubrik och ingress från NewsArticle-JSON-LD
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
      nyheter.push({ slug: namn, date: ld.datePublished, title: ld.headline, excerpt: ld.description });
    } catch {}
  }
}
nyheter.sort((a, b) => (a.date < b.date ? 1 : -1));
writeFileSync(join(dist, "nyheter.json"), JSON.stringify(nyheter, null, 2) + "\n");

// Toppbanner, menylänk och sidfotslänk
const toppRe = /<div class="bg-sea text-sea-fg"><div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2\.5 sm:px-6">[\s\S]*?<\/div><\/div>/;
const navRe = /<a class="([^"]*)" href="\/bygga-och-bo">Bygga och bo<\/a>/;
const fotRe = /<li><a class="text-paper\/80 hover:text-paper" href="\/bygga-och-bo">Bygga och bo<\/a><\/li>/;

for (const fil of htmlFiler(dist)) {
  let html = readFileSync(fil, "utf8");
  let andrad = false;

  if (toppRe.test(html)) {
    html = html.replace(toppRe, '<div id="toppbanner"></div>');
    andrad = true;
  }
  if (!html.includes('href="/moten"')) {
    html = html.replace(navRe, '<a class="$1" href="/moten">Kommunens möten</a><a class="$1" href="/bygga-och-bo">Bygga och bo</a>');
    html = html.replace(fotRe, '<li><a class="text-paper/80 hover:text-paper" href="/moten">Kommunens möten</a></li><li><a class="text-paper/80 hover:text-paper" href="/bygga-och-bo">Bygga och bo</a></li>');
    andrad = true;
  }
  if (!html.includes("/assets/banner.js")) {
    html = html.replace("</body>", '<script src="/assets/banner.js" defer></script></body>');
    andrad = true;
  }
  if (andrad) writeFileSync(fil, html);
}

console.log("Byggt dist/ från folkviljan-github-pages/ (" + nyheter.length + " nyheter i nyhetsindexet)");
