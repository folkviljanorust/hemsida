(function () {
  var el = document.getElementById("toppbanner");
  if (!el) return;

  var fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  var nu = new Date();
  var idag = fmt.format(nu);
  var imorgon = fmt.format(new Date(nu.getTime() + 86400000));

  function dagarSedan(datum) {
    var t = Date.parse(datum + "T00:00:00Z");
    var n = Date.parse(idag + "T00:00:00Z");
    if (isNaN(t)) return Infinity;
    return Math.round((n - t) / 86400000);
  }

  function kortaPlats(p) {
    if (!p) return "";
    return p.split(",")[0].replace("Sammanträdesrum ", "");
  }

  function visa(text, href, knapp) {
    el.className = "bg-sea text-sea-fg";
    var inner = document.createElement("div");
    inner.className = "mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6";
    var p = document.createElement("p");
    p.className = "text-[13px] font-medium leading-snug tracking-tight sm:text-sm";
    p.textContent = text;
    var a = document.createElement("a");
    a.className = "shrink-0 text-[13px] font-semibold underline-offset-4 hover:underline sm:text-sm";
    a.href = href;
    a.textContent = knapp;
    inner.appendChild(p);
    inner.appendChild(a);
    el.appendChild(inner);
  }

  function hamta(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  Promise.all([hamta("/moten/moten.json"), hamta("/nyheter.json")]).then(function (res) {
    var motesdata = res[0];
    var nyheter = res[1];
    var idagMoten = [];
    var imorgonMoten = [];

    if (motesdata && motesdata.moten) {
      motesdata.moten.forEach(function (m) {
        var organ = motesdata.organ && motesdata.organ[m.organ];
        if (m.organ && organ && organ.banner === false) return;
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
      visa("I dag: " + idagMoten.map(beskriv).join(" och "), "/moten/", "Kommunens möten");
      return;
    }
    if (imorgonMoten.length) {
      visa("I morgon: " + imorgonMoten.map(beskriv).join(" och "), "/moten/", "Kommunens möten");
      return;
    }

    if (nyheter && nyheter.length) {
      var senaste = null;
      nyheter.forEach(function (n) {
        var dagar = dagarSedan(n.date);
        if (dagar < 0 || dagar > 14) return;
        if (!senaste || n.date > senaste.date) senaste = n;
      });
      if (senaste) {
        visa("Nyhet: " + senaste.title, "/aktuellt/" + senaste.slug + "/", "Läs mer");
        return;
      }
    }

    el.remove();
  });
}());
