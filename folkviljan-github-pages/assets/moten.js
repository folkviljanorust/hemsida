(function () {
  var box = document.getElementById("moteslista");
  if (!box) return;

  var MANADER = [
    "januari", "februari", "mars", "april", "maj", "juni",
    "juli", "augusti", "september", "oktober", "november", "december"
  ];

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function datumText(iso) {
    var d = new Date(iso + "T12:00:00");
    var s = new Intl.DateTimeFormat("sv-SE", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(d);
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function manadText(nyckel) {
    var y = Number(nyckel.slice(0, 4));
    var m = Number(nyckel.slice(5, 7));
    return MANADER[m - 1] + " " + y;
  }

  function prickStyle(organ) {
    if (organ === "kf") return "background-color:var(--color-sea)";
    if (organ === "ks") return "background-color:var(--color-ink)";
    return "background-color:var(--color-muted)";
  }

  fetch("/moten/moten.json")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.moten) {
        box.innerHTML = '<p class="text-sm text-muted">Kunde inte läsa möteslistan just nu.</p>';
        return;
      }

      var organ = data.organ || {};
      var moten = data.moten.slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return (a.time || "").localeCompare(b.time || "");
      });

      var grupper = [];
      var nyckel = null;
      moten.forEach(function (m) {
        var k = m.date.slice(0, 7);
        if (k !== nyckel) {
          grupper.push({ nyckel: k, items: [] });
          nyckel = k;
        }
        grupper[grupper.length - 1].items.push(m);
      });

      var html = "";
      grupper.forEach(function (g) {
        html += '<section class="mt-10"><h2 class="font-display text-3xl tracking-tight">' + esc(manadText(g.nyckel)) + "</h2><ul class=\"mt-4\">";
        g.items.forEach(function (m) {
          var namn = (organ[m.organ] && organ[m.organ].namn) || m.organ;
          html +=
            '<li class="border-t border-line py-4">' +
            '<p class="text-xs font-semibold uppercase tracking-[0.16em] text-muted">' + esc(datumText(m.date)) + (m.time ? " · kl. " + esc(m.time) : "") + "</p>" +
            '<p class="mt-2 flex items-center gap-3"><span class="size-1.5 shrink-0 rounded-full" style="' + prickStyle(m.organ) + '"></span><span class="font-display text-2xl tracking-tight">' + esc(namn) + "</span></p>" +
            (m.place ? '<p class="mt-1 text-sm text-muted">' + esc(m.place) + "</p>" : "") +
            (m.open ? '<p class="mt-1 text-sm text-muted">' + esc(m.open) + "</p>" : "") +
            (m.url
              ? '<a class="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-sea hover:underline" href="' + esc(m.url) + '" target="_blank" rel="noreferrer">Kallelse och handlingar hos kommunen</a>'
              : "") +
            "</li>";
        });
        html += "</ul></section>";
      });

      box.innerHTML = html;
    })
    .catch(function () {
      box.innerHTML = '<p class="text-sm text-muted">Kunde inte läsa möteslistan just nu.</p>';
    });
}());
