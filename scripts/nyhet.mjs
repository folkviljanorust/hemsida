#!/usr/bin/env node
/**
 * Nyhetspublicering för Folkviljan Orust.
 *
 *   node scripts/nyhet.mjs <slug>        (eller: npm run nyhet -- <slug>)
 *
 * Läser nyheter/<slug>.json och uppdaterar allt som hör till nyheten:
 *   1. folkviljan-github-pages/aktuellt/<slug>/index.html  – nyhetssidan
 *   2. folkviljan-github-pages/aktuellt/index.html         – kortet i listan
 *   3. folkviljan-github-pages/index.html                  – de 3 senaste på start
 *   4. folkviljan-github-pages/sitemap.xml                 – ny URL
 *
 * Nyhetssidans innehåll skrivs samtidigt på alla ställen: synlig HTML,
 * hydratiserings-payload, <head>-meta och JSON-LD.
 *
 * Format på nyheter/<slug>.json:
 * {
 *   "slug": "min-nyhet",
 *   "date": "2026-10-10",
 *   "category": "val",
 *   "categoryLabel": "Val och mandat",   // valfri om category finns i KATEGORIER
 *   "title": "Rubrik",
 *   "excerpt": "Ingress i en eller två meningar.",
 *   "highlight": false,                   // valfri
 *   "body": [
 *     "Brödtextstycke.",
 *     { "intro": "Rubrik före listan:", "items": ["Punkt ett.", "Punkt två."] }
 *   ]
 * }
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://www.folkviljanorust.se";
const PAGES = join(root, "folkviljan-github-pages");

const KATEGORIER = {
  val: "Val och mandat",
  budget: "Budget och ekonomi"
};

const MANADER = [
  "januari", "februari", "mars", "april", "maj", "juni",
  "juli", "augusti", "september", "oktober", "november", "december"
];

// ---------------------------------------------------------------- argument & källa

const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error("Användning: node scripts/nyhet.mjs <slug>   (t.ex. budget-2027)");
  process.exit(1);
}

const kallfil = join(root, "nyheter", `${slug}.json`);
if (!existsSync(kallfil)) {
  console.error(`Saknar ${kallfil}. Skapa filen med rubrik, datum m.m. först.`);
  process.exit(1);
}

const a = JSON.parse(readFileSync(kallfil, "utf8"));

for (const falt of ["slug", "date", "category", "title", "excerpt", "body"]) {
  if (!a[falt]) {
    console.error(`Fältet "${falt}" saknas i ${kallfil}.`);
    process.exit(1);
  }
}
if (a.slug !== slug) {
  console.error(`"slug" i filen (${a.slug}) måste vara samma som filnamnet (${slug}).`);
  process.exit(1);
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date)) {
  console.error(`"date" måste vara YYYY-MM-DD (är "${a.date}").`);
  process.exit(1);
}
const kategoriText = a.categoryLabel || KATEGORIER[a.category];
if (!kategoriText) {
  console.error(`Okänd kategori "${a.category}". Lägg till "categoryLabel" i filen eller i KATEGORIER i scriptet.`);
  process.exit(1);
}
if (!Array.isArray(a.body) || a.body.length === 0) {
  console.error(`"body" måste vara en lista med stycken.`);
  process.exit(1);
}

// ---------------------------------------------------------------- hjälpare

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function svensktDatum(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MANADER[m - 1]} ${y}`;
}

/**
 * Serialiserar ett objekt till samma $R[n]-form som TanStack-exporterna
 * använder i hydratiserings-payloaden (djup-först, samma nyckelordning).
 */
function serialisera(rot) {
  let n = 0;
  const ser = (v) => {
    if (v === null || typeof v !== "object") {
      return JSON.stringify(v).replace(/</g, "\\u003c");
    }
    const id = n++;
    if (Array.isArray(v)) {
      return `$R[${id}]=[${v.map(ser).join(",")}]`;
    }
    const props = Object.keys(v)
      .map((k) => `${JSON.stringify(k)}:${ser(v[k])}`)
      .join(",");
    return `$R[${id}]={${props}}`;
  };
  return ser(rot);
}

// ---------------------------------------------------------------- nyhetssidan

const BOOTSTRAP =
  '(self.$R=self.$R||{})["tsr"]=[];' +
  "self.$_TSR={h(){this.hydrated=!0,this.c()},e(){this.streamEnded=!0,this.c()}," +
  "c(){this.hydrated&&this.streamEnded&&(delete self.$_TSR,delete self.$R.tsr)}," +
  "p(e){this.initialized?e():this.buffer.push(e)},buffer:[]};";

function renderaSida(a) {
  const url = `${SITE}/aktuellt/${a.slug}/`;
  const sidtitel = `${a.title} · Folkviljan Orust`;
  const datum = svensktDatum(a.date);
  const nu = Date.now();

  const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

  const ldParti = ld({
    "@context": "https://schema.org",
    "@type": "PoliticalParty",
    "@id": "https://www.folkviljanorust.se/#parti",
    "name": "Folkviljan Orust",
    "alternateName": ["Folkviljan på Orust", "FO"],
    "url": "https://www.folkviljanorust.se/",
    "logo": "https://www.folkviljanorust.se/brand/logo.png",
    "image": "https://www.folkviljanorust.se/og.jpg?v=20260904",
    "email": "info@folkviljanorust.se",
    "description": "Oberoende lokalparti på Orust. 100 % lojalitet till öarna. Lägre skatt, enklare bygglov, mer till skola och omsorg.",
    "address": { "@type": "PostalAddress", "addressLocality": "Orust", "addressRegion": "Västra Götaland", "addressCountry": "SE" },
    "areaServed": { "@type": "AdministrativeArea", "name": "Orust kommun" },
    "sameAs": ["https://www.facebook.com/folkviljanorust"]
  });

  const ldWebb = ld({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Folkviljan Orust",
    "url": "https://www.folkviljanorust.se/",
    "inLanguage": "sv-SE",
    "publisher": { "@id": "https://www.folkviljanorust.se/#parti" }
  });

  const ldBrot = ld({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Start", "item": "https://www.folkviljanorust.se/" },
      { "@type": "ListItem", "position": 2, "name": "Aktuellt", "item": "https://www.folkviljanorust.se/aktuellt/" },
      { "@type": "ListItem", "position": 3, "name": a.title, "item": url }
    ]
  });

  const ldArtikel = ld({
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": a.title,
    "datePublished": a.date,
    "articleSection": kategoriText,
    "description": a.excerpt,
    "url": url,
    "author": { "@type": "Organization", "name": "Folkviljan Orust" },
    "publisher": { "@id": "https://www.folkviljanorust.se/#parti" }
  });

  const head =
    `<!DOCTYPE html><html lang="sv" class="antialiased"><head>` +
    `<meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>` +
    `<link rel="preload" as="image" href="/brand/logo.png"/>` +
    `<link rel="stylesheet" href="/assets/styles-4PtY6h8e.css" data-precedence="default"/>` +
    `<title>${esc(sidtitel)}</title>` +
    `<meta name="theme-color" content="#602858"/>` +
    `<meta name="application-name" content="Folkviljan Orust"/>` +
    `<meta name="apple-mobile-web-app-title" content="Folkviljan Orust"/>` +
    `<meta name="format-detection" content="telephone=no"/>` +
    `<meta name="description" content="${esc(a.excerpt)}"/>` +
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1"/>` +
    `<meta name="author" content="Folkviljan Orust"/>` +
    `<meta name="geo.region" content="SE-O"/>` +
    `<meta name="geo.placename" content="Orust"/>` +
    `<meta name="geo.position" content="58.23;11.58"/>` +
    `<meta name="ICBM" content="58.23, 11.58"/>` +
    `<meta property="og:type" content="website"/>` +
    `<meta property="og:locale" content="sv_SE"/>` +
    `<meta property="og:site_name" content="Folkviljan Orust"/>` +
    `<meta property="og:title" content="${esc(sidtitel)}"/>` +
    `<meta property="og:description" content="${esc(a.excerpt)}"/>` +
    `<meta property="og:url" content="${url}"/>` +
    `<meta property="og:image" content="https://www.folkviljanorust.se/og.jpg?v=20260904"/>` +
    `<meta property="og:image:alt" content="Kustlandskap på Orust — Folkviljan Orust"/>` +
    `<meta property="og:image:width" content="1200"/>` +
    `<meta property="og:image:height" content="630"/>` +
    `<meta name="twitter:card" content="summary_large_image"/>` +
    `<meta name="twitter:title" content="${esc(sidtitel)}"/>` +
    `<meta name="twitter:description" content="${esc(a.excerpt)}"/>` +
    `<meta name="twitter:image" content="https://www.folkviljanorust.se/og.jpg?v=20260904"/>` +
    `<link rel="modulepreload" href="/assets/index-Bq6Q4RX8.js"/>` +
    `<link rel="modulepreload" href="/assets/jsx-runtime-Cltr0gcK.js"/>` +
    `<link rel="modulepreload" href="/assets/aktuellt-CfYbSOih.js"/>` +
    `<link rel="modulepreload" href="/assets/aktuellt._slug-BNfXlGOG.js"/>` +
    `<link rel="modulepreload" href="/assets/election-result-DWrzk256.js"/>` +
    `<link rel="icon" href="/favicon.ico" sizes="any"/>` +
    `<link rel="icon" type="image/png" href="/brand/logo-icon.png"/>` +
    `<link rel="apple-touch-icon" href="/brand/logo-icon.png"/>` +
    `<link rel="sitemap" type="application/xml" href="/sitemap.xml"/>` +
    `<link rel="canonical" href="${url}"/>` +
    `<link rel="alternate" hrefLang="sv" href="${url}"/>` +
    `<link rel="alternate" type="text/plain" href="https://www.folkviljanorust.se/llms.txt" title="LLM"/>` +
    ldParti + ldWebb + ldBrot + ldArtikel +
    `</head>`;

  const toppbar =
    `<div class="bg-sea text-sea-fg"><div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">` +
    `<p class="text-[13px] font-medium leading-snug tracking-tight sm:text-sm">Fastställt: 11,87 % och 5 mandat. Mer än dubbelt mot 2022.</p>` +
    `<a class="shrink-0 text-[13px] font-semibold underline-offset-4 hover:underline sm:text-sm" href="/aktuellt/resultatet-faststallt">Läs mer</a>` +
    `</div></div>`;

  const sidhuvud =
    `<header class="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md"><div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">` +
    `<a class="flex items-center gap-2.5" href="/"><img src="/brand/logo.png" alt="Folkviljan Orust" class="h-10 w-10 object-contain" width="40" height="40"/>` +
    `<span class="flex flex-col leading-none"><span class="font-display text-[15px] font-semibold tracking-tight text-ink">Folkviljan</span>` +
    `<span class="mt-0.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">Orust</span></span></a>` +
    `<nav class="hidden items-center gap-1 lg:flex" aria-label="Huvudmeny">` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/">Start</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/politik">Politik</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink active" href="/aktuellt" data-status="active" aria-current="page">Aktuellt</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/bygga-och-bo">Bygga och bo</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/kandidater">Vilka vi är</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/om-oss">Om oss</a>` +
    `<a class="rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink" href="/engagera">Engagera dig</a>` +
    `</nav>` +
    `<div class="flex items-center gap-2">` +
    `<a class="items-center justify-center gap-2 whitespace-nowrap font-sans text-sm font-semibold tracking-tight transition-[background-color,color,border-color,transform,opacity] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sea disabled:pointer-events-none disabled:opacity-50 active:not-disabled:scale-[0.96] bg-sea text-sea-fg hover:bg-sea-hover h-10 px-4 rounded-sm hidden sm:inline-flex" href="/engagera">Bli medlem</a>` +
    `<button type="button" class="inline-flex size-11 items-center justify-center rounded-sm text-ink lg:hidden" aria-expanded="false" aria-label="Öppna meny">` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-menu size-5" aria-hidden="true"><path d="M4 12h16"></path><path d="M4 18h16"></path><path d="M4 6h16"></path></svg>` +
    `</button></div></div></header>`;

  const brodsmulor =
    `<p class="text-xs font-semibold uppercase tracking-[0.18em] text-muted">` +
    `<a class="hover:text-ink active" href="/aktuellt" data-status="active" aria-current="page">Aktuellt</a>` +
    `<span class="mx-2 text-line">/</span>${esc(kategoriText)}` +
    `<span class="mx-2 text-line">/</span>${datum}</p>`;

  const brodtext = a.body
    .map((b) => {
      if (typeof b === "string") return `<p>${esc(b)}</p>`;
      return (
        `<div><p>${esc(b.intro)}</p><ul class="mt-4 space-y-2.5">` +
        b.items
          .map(
            (i) =>
              `<li class="flex gap-3"><span class="mt-2.5 size-1.5 shrink-0 rounded-full bg-sea"></span><span>${esc(i)}</span></li>`
          )
          .join("") +
        `</ul></div>`
      );
    })
    .join("");

  const artikel =
    `<main class="flex-1 pb-20 md:pb-0"><!--$--><article class="mx-auto max-w-3xl px-4 py-16 sm:px-6">` +
    brodsmulor +
    `<h1 class="mt-4 font-display text-4xl tracking-tight sm:text-5xl">${esc(a.title)}</h1>` +
    `<div class="mt-8 space-y-5 text-lg leading-relaxed text-ink-soft">${brodtext}</div>` +
    `<p class="mt-12"><a class="text-sm font-semibold text-sea hover:underline active" href="/aktuellt" data-status="active" aria-current="page">← Alla inlägg</a></p>` +
    `</article><!--/$--></main>`;

  const sidfot =
    `<footer class="border-t border-line bg-ink text-paper"><div class="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-12">` +
    `<div class="md:col-span-5"><div><img src="/brand/logo.png" alt="Folkviljan Orust" class="h-28 w-auto" width="150" height="112"/>` +
    `<p class="mt-2 text-sm text-paper/65">Oberoende lokalparti</p></div>` +
    `<p class="mt-5 max-w-sm text-sm leading-relaxed text-paper/75">100 % lojalitet till Orust. Inget Stockholm, inga nationella linjer — bara sakfrågor som är bra för öarna.</p></div>` +
    `<div class="md:col-span-3"><p class="text-xs font-semibold uppercase tracking-[0.16em] text-paper/50">Sidor</p><ul class="mt-3 space-y-2 text-sm">` +
    `<li><a class="text-paper/80 hover:text-paper" href="/">Start</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/politik">Politik</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper active" href="/aktuellt" data-status="active" aria-current="page">Aktuellt</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/bygga-och-bo">Bygga och bo</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/kandidater">Vilka vi är</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/om-oss">Om oss</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/engagera">Engagera dig</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/kontakt">Kontakt</a></li>` +
    `<li><a class="text-paper/80 hover:text-paper" href="/rosta">Valet 2026</a></li>` +
    `</ul></div>` +
    `<div class="md:col-span-4"><p class="text-xs font-semibold uppercase tracking-[0.16em] text-paper/50">Kontakt</p><ul class="mt-3 space-y-2 text-sm text-paper/80">` +
    `<li><a class="hover:text-paper" href="mailto:info@folkviljanorust.se">info@folkviljanorust.se</a></li>` +
    `<li><a class="hover:text-paper" href="https://www.facebook.com/folkviljanorust/" target="_blank" rel="noreferrer">Facebook</a></li>` +
    `<li>Ideell förening · Orust kommun</li></ul></div></div>` +
    `<div class="border-t border-paper/10"><p class="mx-auto max-w-6xl px-4 py-4 text-xs text-paper/45 sm:px-6">Ideell förening. Inte momsregistrerad. 100 % lojalitet till Orust. Besöksstatistik utan cookies.</p></div></footer>` +
    `<div class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 p-3 backdrop-blur-md md:hidden">` +
    `<a class="flex h-12 items-center justify-center rounded-md bg-sea text-sm font-semibold text-sea-fg" href="/engagera">Bli medlem</a></div></div>`;

  // Hydratiserings-payloaden – samma innehåll som den synliga texten
  const loader = {
    slug: a.slug,
    date: a.date,
    category: a.category,
    title: a.title,
    excerpt: a.excerpt
  };
  if (a.highlight) loader.highlight = true;
  loader.body = a.body;

  const router = {
    manifest: {
      routes: {
        "__root__": {
          preloads: ["/assets/index-Bq6Q4RX8.js", "/assets/jsx-runtime-Cltr0gcK.js"],
          scripts: [{ attrs: { type: "module", async: true, src: "/assets/index-Bq6Q4RX8.js" } }]
        },
        "/aktuellt": { preloads: ["/assets/aktuellt-CfYbSOih.js"] },
        "/aktuellt/$slug": { preloads: ["/assets/aktuellt._slug-BNfXlGOG.js", "/assets/election-result-DWrzk256.js"] }
      }
    },
    matches: [
      { i: "__root__\u0000", u: nu, s: "success", ssr: true },
      { i: "\u0000aktuellt\u0000aktuellt", u: nu, s: "success", ssr: true },
      { i: "\u0000aktuellt\u0000$slug\u0000aktuellt\u0000" + a.slug, u: nu, s: "success", l: loader, ssr: true }
    ]
  };

  const skript =
    `<script data-tsr-stream-part="">${BOOTSTRAP}` +
    `$_TSR.router=($R=>$R[0]=${serialisera(router)})($R["tsr"]);$_TSR.e();` +
    `{let s=document.currentScript,p;while((p=s.previousElementSibling)&&p.hasAttribute('data-tsr-stream-part'))p.remove();s.remove()}</script>` +
    `<script type="module" async="" src="/assets/index-Bq6Q4RX8.js"></script>` +
    `<script>document.currentScript.remove();/*$tsr-stream-boundary*/</script>` +
    `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;:&quot;3b9a5ecd60b348dc998edc0ec976ad20&quot;,&quot;spa&quot;:true}"></script>` +
    `</body></html>`;

  return head + `<body>` + `<div class="flex min-h-dvh flex-col bg-paper text-ink">` + toppbar + sidhuvud + artikel + sidfot + skript;
}

// ---------------------------------------------------------------- kort & listor

const PIL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right size-4" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>';

function kortAktuellt(a) {
  return (
    `<li><a class="group block rounded-xl border border-line bg-cream p-6 sm:p-8" href="/aktuellt/${a.slug}">` +
    `<p class="text-xs font-semibold uppercase tracking-[0.16em] text-muted">${esc(kategoriText)}<span class="mx-2 text-line">·</span>${svensktDatum(a.date)}</p>` +
    `<h2 class="mt-3 font-display text-3xl tracking-tight group-hover:text-sea">${esc(a.title)}</h2>` +
    `<p class="mt-3 max-w-2xl text-[16px] leading-relaxed text-muted">${esc(a.excerpt)}</p>` +
    `<span class="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-sea">Läs mer ${PIL}</span></a></li>`
  );
}

function kortStart(a) {
  return (
    `<li><a class="group flex h-full flex-col rounded-xl border border-line bg-paper p-6" href="/aktuellt/${a.slug}">` +
    `<p class="text-xs font-semibold uppercase tracking-[0.16em] text-muted">${esc(kategoriText)}<span class="mx-2 text-line">·</span>${svensktDatum(a.date)}</p>` +
    `<h3 class="mt-3 font-display text-2xl tracking-tight group-hover:text-sea">${esc(a.title)}</h3>` +
    `<p class="mt-3 flex-1 text-[15px] leading-relaxed text-muted">${esc(a.excerpt)}</p>` +
    `<span class="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-sea">Läs mer ${PIL}</span></a></li>`
  );
}

/**
 * Sätter in kortet först i listan (nyast först). Finns kortet för samma
 * slug sedan tidigare ersätts det, så scriptet kan köras flera gånger.
 */
function uppdateraLista(fil, ulKlass, nyttKort, max) {
  const html = readFileSync(fil, "utf8");
  const oppning = `<ul class="${ulKlass}">`;
  const start = html.indexOf(oppning);
  if (start === -1) throw new Error(`Hittade inte listan <ul class="${ulKlass}"> i ${fil}`);
  const innehallStart = start + oppning.length;
  const slut = html.indexOf("</ul>", innehallStart);

  const kort = html.slice(innehallStart, slut).match(/<li>.*?<\/li>/gs) || [];
  const utan = kort.filter((k) => !k.includes(`href="/aktuellt/${slug}"`));
  let nya = [nyttKort, ...utan];
  if (max) nya = nya.slice(0, max);

  writeFileSync(fil, html.slice(0, innehallStart) + nya.join("") + html.slice(slut));
}

function uppdateraSitemap(a) {
  const fil = join(PAGES, "sitemap.xml");
  let xml = readFileSync(fil, "utf8");
  const loc = `${SITE}/aktuellt/${a.slug}/`;
  const ny =
    `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${a.date}</lastmod>\n` +
    `    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
  const spent = new RegExp(`  <url>\\s*<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>[\\s\\S]*?</url>\\n?`);
  if (spent.test(xml)) xml = xml.replace(spent, ny);
  else xml = xml.replace("</urlset>", ny + "</urlset>");
  writeFileSync(fil, xml);
}

// ---------------------------------------------------------------- kör

const artikelFil = join(PAGES, "aktuellt", slug, "index.html");
mkdirSync(dirname(artikelFil), { recursive: true });
writeFileSync(artikelFil, renderaSida(a));
uppdateraLista(join(PAGES, "aktuellt", "index.html"), "mx-auto max-w-6xl space-y-4 px-4 pb-20 sm:px-6", kortAktuellt(a));
uppdateraLista(join(PAGES, "index.html"), "mt-10 grid gap-4 md:grid-cols-2", kortStart(a), 3);
uppdateraSitemap(a);

console.log(`Klar: nyheter/${slug}.json`);
console.log(`  folkviljan-github-pages/aktuellt/${slug}/index.html  (nyhetssidan)`);
console.log(`  folkviljan-github-pages/aktuellt/index.html          (kortet i listan)`);
console.log(`  folkviljan-github-pages/index.html                   (de 3 senaste på start)`);
console.log(`  folkviljan-github-pages/sitemap.xml                  (ny URL)`);
console.log("");
console.log("Tips: llms.txt uppdateras inte automatiskt – lägg till en länk där vid behov.");
console.log("Förhandsvisa lokalt: npm run dev  →  http://localhost:8080/aktuellt/" + slug + "/");
