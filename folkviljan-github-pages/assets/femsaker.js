/*
 * Texten i startsidans "Fem saker"-sektion ligger i React-bundlen och skrivs
 * tillbaka av hydrationen. Skriptet byter rubriken efter att sidan laddats och
 * håller den bytt om React ritar om.
 *
 * Rubriken ändras även i den statiska HTML:en vid bygget (scripts/build.mjs),
 * så att den nya texten syns redan innan hydrationen.
 */
(function () {
  var GAMMAL = "Fem saker vi faktiskt ska göra.";
  var NY = "Fem saker vi faktiskt ska kämpa för.";
  var applying = false;

  function applicera() {
    if (applying) return;
    if (location.pathname.replace(/\/+$/, "") !== "") return;
    applying = true;
    try {
      var rubriker = document.querySelectorAll("h2");
      for (var i = 0; i < rubriker.length; i++) {
        if (rubriker[i].textContent === GAMMAL) rubriker[i].textContent = NY;
      }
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

  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  applicera();
  window.addEventListener("popstate", applicera);
}());
