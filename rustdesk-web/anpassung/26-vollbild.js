// Vollbild wie im Windows-Client: Das Bild füllt den Schirm, die Leiste liegt darüber und klappt sich ein,
// wenn die Maus im Bild ist. Eine kleine Lasche am oberen Rand holt sie zurück und lässt sich verschieben.
(function(){
  var C = window.RDConsole;
  if (!C || !C.shell || !C.anpassung) return;
  var t = C.i18n.t, A = C.anpassung, WARTEN = 3000, uhr = null, gezogen = false, heft = null;

  C.i18n.ajouter({
    de: { "voll.heften": "Leiste anheften", "voll.loesen": "Leiste lösen",
          "aff.plein.aide": "Im Vollbild füllt das Bild den ganzen Schirm. Die Leiste klappt von selbst ein, die Lasche oben holt sie zurück." },
    en: { "voll.heften": "Pin the bar", "voll.loesen": "Unpin the bar",
          "aff.plein.aide": "In full screen, the picture fills the screen; the bar hides itself and the tab at the top brings it back." }
  });

  function leiste(){ return window.__rdaLeiste; }
  function voll(){ return document.body.classList.contains("rda-voll"); }
  function lasche(){ document.documentElement.style.setProperty("--rda-lasche", A.werte.lasche + "%"); }
  function halt(){ clearTimeout(uhr); uhr = null; }
  // Solange etwas offen ist oder die Maus auf der Leiste steht, bleibt sie da.
  function belegt(){
    var b = C.shell.barre(), e = document.activeElement;
    return b.matches(":hover") || !document.getElementById("rddrawer").hidden ||
           !!document.querySelector('#rdbar [aria-haspopup="dialog"][aria-expanded="true"]') ||
           !!document.querySelector("#rdfiles.ouvert") ||
           !!(e && e.tagName === "SELECT" && b.contains(e));
  }
  function starten(){
    halt();
    if (!voll() || A.werte.angeheftet || leiste().zu()) return;
    uhr = setTimeout(function(){
      uhr = null;
      if (!voll() || A.werte.angeheftet) return;
      if (belegt()) starten(); else leiste().setzen(true);
    }, WARTEN);
  }

  function heftStand(){
    if (!heft) return;
    heft.setAttribute("aria-pressed", A.werte.angeheftet ? "true" : "false");
    heft.title = t(A.werte.angeheftet ? "voll.loesen" : "voll.heften");
    heft.querySelector(".rdlbl").textContent = heft.title;
  }
  C.shell.ajouterBouton({
    id: "heften", icone: "heften", libelle: "voll.heften", ordre: 80,
    surClic: function(){ A.werte.angeheftet = !A.werte.angeheftet; A.merken(); heftStand(); starten(); },
    cree: function(b){ heft = b; heftStand(); }
  });

  C.shell.surMontage(function(){
    var b = C.shell.barre();
    if (!leiste() || b.__rda) return;
    b.__rda = true; lasche();
    document.addEventListener("fullscreenchange", function(){
      if (document.fullscreenElement) setTimeout(starten, 0);
      else { halt(); leiste().fenster(); }
    });
    // Nur anstoßen, nicht bei jeder Mausbewegung neu: sonst käme die Leiste während der Arbeit nie weg.
    document.addEventListener("pointermove", function(){ if (!uhr && voll()) starten(); }, { passive: true, capture: true });
    // Klick ins Bild schließt die Einstellungen, wie bei den Menüs im Windows-Client.
    document.addEventListener("pointerdown", function(ev){
      if (voll() && ev.target.closest && ev.target.closest("#canvas")) C.shell.ouvrirTiroir(false);
    }, { passive: true, capture: true });

    var g = b.querySelector(".rdhandle"), ab = null;
    g.addEventListener("pointerdown", function(ev){
      gezogen = false;
      if (!voll() || !leiste().zu()) return;
      ab = ev.clientX; try { g.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    g.addEventListener("pointermove", function(ev){
      if (ab == null || (!gezogen && Math.abs(ev.clientX - ab) < 5)) return;
      gezogen = true;
      var rand = 2500 / window.innerWidth;
      A.werte.lasche = Math.round(Math.max(rand, Math.min(100 - rand, ev.clientX * 100 / window.innerWidth)) * 100) / 100;
      lasche();
    });
    ["pointerup", "pointercancel"].forEach(function(n){ g.addEventListener(n, function(){ if (ab != null && gezogen) A.merken(); ab = null; }); });
    // Nach dem Ziehen ist der Klick kein Klick.
    b.addEventListener("click", function(ev){
      if (!gezogen) return;
      gezogen = false; ev.stopPropagation(); ev.preventDefault();
    }, true);
    g.addEventListener("click", function(){ setTimeout(starten, 0); });
  });
})();
