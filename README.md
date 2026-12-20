# Folkviljan Orust — hemsida

Live: **https://www.folkviljanorust.se/**

Oberoende lokalparti på Orust. Den här repot är **källan till hemsidan** och publicerar den till GitHub Pages.

## Struktur

```
folkviljan-github-pages/   ← redigera här (hela sajten: HTML, CSS, JS, bilder)
scripts/build.mjs          ← kopierar källan → dist/
scripts/nyhet.mjs          ← publicerar en nyhet från nyheter/<slug>.json
dist/                      ← skapas vid build (publiceras, ligger inte i git)
.github/workflows/         ← deploy vid push till main
package.json               ← npm run build / npm run dev / npm run nyhet
```

| Sökväg | Innehåll |
|--------|----------|
| `folkviljan-github-pages/` | **Källan** — det som blir live-sajten |
| `folkviljan-github-pages/index.html` | Startsida |
| `folkviljan-github-pages/politik/` | Sakfrågor |
| `folkviljan-github-pages/bygga-och-bo/` | Bygga och bo |
| `folkviljan-github-pages/aktuellt/` | Nyheter |
| `folkviljan-github-pages/kandidater/` | Vilka vi är |
| `folkviljan-github-pages/om-oss/` | Om oss |
| `folkviljan-github-pages/engagera/` | Engagera dig |
| `folkviljan-github-pages/kontakt/` | Kontakt |
| `folkviljan-github-pages/brand/` | Loggor |
| `folkviljan-github-pages/images/` | Foton |
| `folkviljan-github-pages/fonts/` | Egna typsnitt (inga Google Fonts) |
| `folkviljan-github-pages/sitemap.xml` | Sitemap |
| `folkviljan-github-pages/llms.txt` | Text för AI/sökmotorer |

## Lokal förhandsvisning

```bash
npm run dev
```

Öppna http://localhost:8080

## Bygg

```bash
npm run build
```

Skapar `dist/` från `folkviljan-github-pages/` (plus CNAME och `.nojekyll`).

## Nyheter

En nyhet läggs till i två steg:

1. Skriv `nyheter/<slug>.json` (samma slug används i adressen `/aktuellt/<slug>/`):

```json
{
  "slug": "minslug",
  "date": "2026-10-10",
  "category": "val",
  "title": "Rubrik",
  "excerpt": "Ingress i en eller två meningar.",
  "body": [
    "Ett brödtextstycke.",
    { "intro": "Rubrik före listan:", "items": ["Punkt ett.", "Punkt två."] }
  ]
}
```

2. Kör:

```bash
npm run nyhet -- <slug>
```

Scriptet skapar `folkviljan-github-pages/aktuellt/<slug>/index.html` (synlig HTML,
hydratiserings-payload, meta-taggar och JSON-LD samtidigt), lägger kortet högst i
listan på `/aktuellt/`, uppdaterar de tre senaste på startsidan och lägger till
URL:en i `sitemap.xml`. Körningen är idempotent – samma slug kan köras om.

Kategorier finns i `KATEGORIER` i `scripts/nyhet.mjs` (eller sätt `categoryLabel` i JSON-filen).

## Publicering

Push till `main` kör GitHub Actions: build → GitHub Pages.  
Domän: `www.folkviljanorust.se` (filen `folkviljan-github-pages/CNAME`).

Kontakt: info@folkviljanorust.se
