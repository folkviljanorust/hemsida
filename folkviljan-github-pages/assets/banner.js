/*
 * Dynamisk toppbanner + menylänk till /moten/
 *
 * HTML:en lämnas orörd (så att React-hydratiseringen matchar). Skriptet
 * arbetar i webbläsaren EFTER att sidan laddats och lägger tillbaka sina
 * ändringar om React ritar om DOM:en.
 *
 * Prioritet i bannern:
 *   1. Möte i dag
 *   2. Möte i morgon
 *   3. Senaste nyhet ≤ 14 dagar
 *   4. Annars göms bannern
 */
(function () {
  var matessida = document.getElementById("toppbanner") !== null;
  var data = null;
  var applying = false;

  function idagStr() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Stockholm",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function imorgonStr(idag) {
    var t = Date.parse(idag + "T12:00:00Z") + 86400000;
    var d = new Date(t);
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, "0");
    var dd = String(d.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + dd;
  }

  function dagarSedan(datum, idag) {
    var t = Date.parse(datum + "T00:00:00Z");
    var n = Date.parse(idag + "T00:00:00Z");
    if (isNaN(t)) return Infinity;
    return Math.round((n - t) / 86400000);
  }

  function kortaPlats(p) {
    if (!p) return "";
    return p.split(",")[0].replace("Sammanträdesrum ", "");
  }

  function findStaticBars() {
    var out = [];
    var divs = document.querySelectorAll("div.bg-sea.text-sea-fg");
    for (var i = 0; i < divs.length; i++) {
      if (divs[i].id === "toppbanner-dyn" || divs[i].id === "toppbanner") continue;
      if (divs[i].textContent.indexOf("Fastställt") !== -1) out.push(divs[i]);
    }
    return out;
  }

  function doljStatiska() {
    findStaticBars().forEach(function (el) {
      if (el.style.display !== "none") el.style.display = "none";
    });
  }

  function innehall() {
    if (!data) return null;
    var idag = idagStr();
    var imorgon = imorgonStr(idag);
    var motesdata = data[0];
    var nyheter = data[1];
    var idagMoten = [];
    var imorgonMoten = [];

    if (motesdata && motesdata.moten) {
      motesdata.moten.forEach(function (m) {
        var organ = motesdata.organ && motesdata.organ[m.organ];
        if (organ && organ.banner === false) return;
        if (m.date === idag) idagMoten.push(m);
        else if (m.date === imorgon) imorgonMoten.push(m);
      });
    }

    function beskriv(m) {
      var organ = (motesdata.organ && motesdata.organ[m.organ]) || {};
      var s = organ.namn || m.organ;
      if (m.time) s += " kl. " + m.time;
      var plats = kortaPlats(m.place);
      if (plats) s += ", " + plats;
      return s;
    }

    if (idagMoten.length) {
      return { text: "I dag: " + idagMoten.map(beskriv).join(" och "), href: "/moten/", knapp: "Kommunens möten" };
    }
    if (imorgonMoten.length) {
      return { text: "I morgon: " + imorgonMoten.map(beskriv).join(" och "), href: "/moten/", knapp: "Kommunens möten" };
    }

    if (nyheter && nyheter.length) {
      var senaste = null;
      nyheter.forEach(function (n) {
        var dagar = dagarSedan(n.date, idag);
        if (dagar < 0 || dagar > 14) return;
        if (!senaste || n.date > senaste.date) senaste = n;
      });
      if (senaste) {
        return { text: "Nyhet: " + senaste.title, href: "/aktuellt/" + senaste.slug + "/", knapp: "Läs mer" };
      }
    }
    return null;
  }

  function byggInnehall(c) {
    var inner = document.createElement("div");
    inner.className = "mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6";
    var p = document.createElement("p");
    p.className = "text-[13px] font-medium leading-snug tracking-tight sm:text-sm";
    p.textContent = c.text;
    var a = document.createElement("a");
    a.className = "shrink-0 text-[13px] font-semibold underline-offset-4 hover:underline sm:text-sm";
    a.href = c.href;
    a.textContent = c.knapp;
    inner.appendChild(p);
    inner.appendChild(a);
    return inner;
  }

  function sattBanner() {
    doljStatiska();
    var c = innehall();
    var host = matessida ? document.getElementById("toppbanner") : document.getElementById("toppbanner-dyn");

    if (!c) {
      if (host && !matessida && host.parentNode) host.parentNode.removeChild(host);
      else if (host) host.innerHTML = "";
      return;
    }
    var sign = c.text + "|" + c.href;
    if (host && host.getAttribute("data-sign") === sign) return;

    if (!host) {
      var bars = findStaticBars();
      if (!bars.length) return;
      host = document.createElement("div");
      host.id = "toppbanner-dyn";
      host.className = "bg-sea text-sea-fg";
      bars[0].parentNode.insertBefore(host, bars[0]);
    }
    host.innerHTML = "";
    host.appendChild(byggInnehall(c));
    host.setAttribute("data-sign", sign);
    doljStatiska();
  }

  function infogaMeny() {
    var lankar = document.querySelectorAll('a[href="/bygga-och-bo"]');
    for (var i = 0; i < lankar.length; i++) {
      var a = lankar[i];
      var par = a.parentElement;
      if (!par) continue;
      var behallare = par.tagName === "LI" ? par.parentElement : par;
      if (!behallare) continue;
      if (behallare.querySelector('a[href="/moten"]')) continue;

      var ny = a.cloneNode(true);
      ny.setAttribute("href", "/moten");
      ny.textContent = "Kommunens möten";
      ny.removeAttribute("aria-current");
      ny.removeAttribute("data-status");
      ny.classList.remove("active");

      if (par.tagName === "LI") {
        var li = par.cloneNode(false);
        li.appendChild(ny);
        par.parentNode.insertBefore(li, par);
      } else {
        par.insertBefore(ny, a);
      }
    }
  }

  function applicera() {
    if (applying) return;
    applying = true;
    try {
      sattBanner();
      infogaMeny();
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

  function hamta(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  observer.observe(document.documentElement, { childList: true, subtree: true });
  applicera();

  Promise.all([hamta("/moten/moten.json"), hamta("/nyheter.json")]).then(function (res) {
    data = res;
    applicera();
  });
}());
