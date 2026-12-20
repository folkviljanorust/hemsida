/*
 * Nyhetslistor som byggs i webbläsaren.
 *
 * React-hydratiseringen ritar listorna från data som är inbakad i JS-bundlen,
 * så kort som ligger i HTML:en skrivs över. Skriptet bygger i stället om
 * listorna från /nyheter.json efter att sidan laddats.
 *
 * Sidan navigerar utan omladdning (SPA), så vilken vy som gäller räknas ut
 * på nytt vid varje DOM-förändring, och listan kontrolleras mot det faktiska
 * innehållet innan den ritas om. Filterraden tas bort igen när sidan inte är
 * /aktuellt/ – den ligger utanför Reacts lista och städas inte av hydrationen.
 */
(function () {
  var nyheter = null;
  var valdKategori = null;
  var applying = false;

  var MANADER = [
    "januari", "februari", "mars", "april", "maj", "juni",
    "juli", "augusti", "september", "oktober", "november", "december"
  ];

  var PIL =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right size-4" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>';

  // Samma ram som listan på /aktuellt/ (mx-auto max-w-6xl px-4 sm:px-6)
  var FILTERKLASS =
    "mx-auto max-w-6xl mb-6 flex flex-wrap gap-2 px-4 sm:px-6";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function datumText(iso) {
    var d = String(iso || "").split("-");
    if (d.length < 3) return iso || "";
    return Number(d[2]) + " " + MANADER[Number(d[1]) - 1] + " " + d[0];
  }

  function kort(n, start) {
    if (start) {
      return (
        '<li><a class="group flex h-full flex-col rounded-xl border border-line bg-paper p-6" href="/aktuellt/' + esc(n.slug) + '">' +
        '<p class="text-xs font-semibold uppercase tracking-[0.16em] text-muted">' + esc(n.category || "") + '<span class="mx-2 text-line">·</span>' + esc(datumText(n.date)) + '</p>' +
        '<h3 class="mt-3 font-display text-2xl tracking-tight group-hover:text-sea">' + esc(n.title) + '</h3>' +
        '<p class="mt-3 flex-1 text-[15px] leading-relaxed text-muted">' + esc(n.excerpt) + '</p>' +
        '<span class="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-sea">Läs mer ' + PIL + '</span></a></li>'
      );
    }
    return (
      '<li><a class="group block rounded-xl border border-line bg-cream p-6 sm:p-8" href="/aktuellt/' + esc(n.slug) + '">' +
      '<p class="text-xs font-semibold uppercase tracking-[0.16em] text-muted">' + esc(n.category || "") + '<span class="mx-2 text-line">·</span>' + esc(datumText(n.date)) + '</p>' +
      '<h2 class="mt-3 font-display text-3xl tracking-tight group-hover:text-sea">' + esc(n.title) + '</h2>' +
      '<p class="mt-3 max-w-2xl text-[16px] leading-relaxed text-muted">' + esc(n.excerpt) + '</p>' +
      '<span class="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-sea">Läs mer ' + PIL + '</span></a></li>'
    );
  }

  // Vilken vy som gäller just nu (räknas ut varje gång – SPA byter sida utan omladdning)
  function vy() {
    var path = location.pathname.replace(/\/+$/, "");
    if (path === "") return "start";
    if (path === "/aktuellt") return "aktuellt";
    return null;
  }

  function hittaLista(v) {
    var uls = document.querySelectorAll("ul");
    for (var i = 0; i < uls.length; i++) {
      var c = String(uls[i].className || "");
      if (v === "start" && c.indexOf("mt-10") !== -1 && c.indexOf("md:grid-cols-2") !== -1) return uls[i];
      if (v === "aktuellt" && c.indexOf("space-y-4") !== -1 && c.indexOf("max-w-6xl") !== -1) return uls[i];
    }
    return null;
  }

  function taBortFilter() {
    var filter = document.getElementById("nyhetsfilter");
    if (filter) filter.remove();
  }

  function kategorier() {
    var ut = [];
    (nyheter || []).forEach(function (n) {
      if (n.category && ut.indexOf(n.category) === -1) ut.push(n.category);
    });
    return ut;
  }

  function knappKlass(aktiv) {
    return "rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-150 " +
      (aktiv ? "border-sea bg-sea text-sea-fg" : "border-line bg-cream text-ink hover:border-line-strong");
  }

  function knappar(aktiv) {
    var html = '<button type="button" data-kategori="" class="' + knappKlass(aktiv === null) + '">Alla</button>';
    kategorier().forEach(function (k) {
      html += '<button type="button" data-kategori="' + esc(k) + '" class="' + knappKlass(aktiv === k) + '">' + esc(k) + "</button>";
    });
    return html;
  }

  // Förväntad lista (slug-ordning) för aktuell vy och eventuellt filter
  function forvantad(v) {
    if (v === "start") return nyheter.slice(0, 3).map(function (n) { return n.slug; });
    return nyheter
      .filter(function (n) { return !valdKategori || n.category === valdKategori; })
      .map(function (n) { return n.slug; });
  }

  // Stämmer listans länkar med det förväntade innehållet?
  function stammer(ul, slugar) {
    var lankar = ul.querySelectorAll('a[href^="/aktuellt/"]');
    if (lankar.length !== slugar.length) return false;
    for (var i = 0; i < slugar.length; i++) {
      var href = String(lankar[i].getAttribute("href") || "");
      if (href !== "/aktuellt/" + slugar[i]) return false;
    }
    return true;
  }

  function ritaAktuellt(ul) {
    var lista = nyheter.filter(function (n) {
      return !valdKategori || n.category === valdKategori;
    });

    var html = "";
    var senastAr = null;
    lista.forEach(function (n) {
      var ar = String(n.date || "").slice(0, 4);
      if (ar && ar !== senastAr) {
        html += '<li class="pt-6"><h2 class="font-display text-3xl tracking-tight">' + esc(ar) + "</h2></li>";
        senastAr = ar;
      }
      html += kort(n, false);
    });
    if (!lista.length) {
      html = '<li><p class="text-muted">Inga inlägg i den kategorin än.</p></li>';
    }

    var filter = document.getElementById("nyhetsfilter");
    if (!filter || !filter.isConnected) {
      filter = document.createElement("div");
      filter.id = "nyhetsfilter";
      filter.className = FILTERKLASS;
      ul.parentNode.insertBefore(filter, ul);
    }
    filter.className = FILTERKLASS;
    filter.innerHTML = knappar(valdKategori);
    var knapparList = filter.querySelectorAll("button[data-kategori]");
    for (var i = 0; i < knapparList.length; i++) {
      knapparList[i].addEventListener("click", function () {
        var k = this.getAttribute("data-kategori");
        valdKategori = k || null;
        applicera();
      });
    }

    ul.innerHTML = html;
  }

  function applicera() {
    if (applying) return;
    applying = true;
    try {
      var v = vy();
      if (v !== "aktuellt") taBortFilter();
      if (!v) return;            // artikelsida eller annan sida – inget att göra
      if (!nyheter) return;
      var ul = hittaLista(v);
      if (!ul) {
        if (v === "aktuellt") taBortFilter();
        return;
      }

      var slugar = forvantad(v);
      var filterFinns = true;
      if (v === "aktuellt") {
        var f = document.getElementById("nyhetsfilter");
        filterFinns = !!(f && f.isConnected);
      }
      if (stammer(ul, slugar) && filterFinns) return;

      if (v === "start") {
        ul.innerHTML = nyheter.slice(0, 3).map(function (n) { return kort(n, true); }).join("");
        return;
      }
      ritaAktuellt(ul);
    } finally {
      applying = false;
    }
  }

  var tid = null;
  var observer = new MutationObserver(function () {
    if (applying || tid) return;
    tid = setTimeout(function () {
      tid = null;
      applicera();
    }, 60);
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });

  function ladda() {
    if (nyheter) {
      applicera();
      return;
    }
    fetch("/nyheter.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!Array.isArray(data)) return;
        nyheter = data;
        applicera();
      })
      .catch(function () {});
  }

  ladda();

  // SPA-navigering: popstate täcker tillbaka-knappen, observer täcker länkklick
  window.addEventListener("popstate", function () { applicera(); });
}());
