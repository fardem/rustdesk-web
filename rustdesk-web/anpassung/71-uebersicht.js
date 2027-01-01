// Startseite mit Rechner-Übersicht, angelehnt an den Windows-Client: oben das Feld für die ID, darunter die
// bekannten Rechner als Kacheln mit Online-Punkt. Doppelklick verbindet.
// Nutzt die Liste und die Bausteine aus 70-flotte.js; Passwörter bleiben im Browser.
(function(){
  var C = window.RDConsole;
  if (!C || !C.flotte || !C.flotteUi || !C.flotteUi.abonner) return;
  var t = C.i18n.t, el = C.ui.noeud, F = C.flotte, U = C.flotteUi;
  C.i18n.ajouter({
    de: {
      "ueb.tab.zuletzt": "Zuletzt", "ueb.tab.favoriten": "Favoriten", "ueb.tab.adressbuch": "Adressbuch",
      "ueb.leer.zuletzt": "Noch kein Rechner. Gib oben eine ID ein, um dich zu verbinden.",
      "ueb.leer.favoriten": "Keine Favoriten. Klicke bei einem Rechner auf den Stern.",
      "ueb.leer.adressbuch": "Keine Rechner. Füge einen hinzu oder verbinde dich einmal.",
      "ueb.hinweis": "Doppelklick zum Verbinden", "ueb.hinweis.touch": "Antippen zum Verbinden",
      "ueb.passwort": "Passwort in diesem Browser gespeichert", "ueb.menue": "Optionen für {nom}", "ueb.bearbeiten": "Bearbeiten…",
      "ueb.vergessen": "Gespeichertes Passwort löschen", "ueb.vergessen.ok": "Passwort in diesem Browser gelöscht."
    },
    en: {
      "ueb.tab.zuletzt": "Recent", "ueb.tab.favoriten": "Favorites", "ueb.tab.adressbuch": "Address book",
      "ueb.leer.zuletzt": "No recent machine. Enter an ID above to connect.",
      "ueb.leer.favoriten": "No favorites. Click the star on a machine to add it.",
      "ueb.leer.adressbuch": "No machines. Add one, or connect once.",
      "ueb.hinweis": "Double-click to connect", "ueb.hinweis.touch": "Tap to connect",
      "ueb.passwort": "Password saved in this browser", "ueb.menue": "Options for {nom}", "ueb.bearbeiten": "Edit…",
      "ueb.vergessen": "Forget password", "ueb.vergessen.ok": "Password forgotten in this browser."
    }
  });

  // ------------------------------------------------------------- Browserspeicher
  function lesen(k){ try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function schreiben(k, v){ try { window.localStorage.setItem(k, v); } catch (e) {} }
  function bekannte(){ try { return JSON.parse(lesen("peers") || "{}") || {}; } catch (e) { return {}; } }
  function hatPasswort(id){ var p = bekannte()[id]; return !!(p && p.password && p.password.length); }
  function passwortVergessen(id){
    var alle = bekannte();
    if (!alle[id]) return;
    delete alle[id].password;
    schreiben("peers", JSON.stringify(alle));
  }
  function text(s, max){ return String(s == null ? "" : s).replace(/[\x00-\x1f]/g, " ").trim().slice(0, max); }
  // Was RustDesk über den Rechner meldet: System für das Symbol, Benutzer@Name für die Kachel.
  function angaben(info){
    var o = {}; if (!info) return o;
    if (info.platform) o.systeme = text(info.platform, 40);
    if (info.hostname || info.username) o.compte = text((info.username ? info.username + "@" : "") + (info.hostname || ""), 120);
    return o;
  }

  // ------------------------------------------------------------- Symbole
  var NS = "http://www.w3.org/2000/svg";
  var FORMEN = {
    windows: ["M3 5.6 10.6 4.5v7H3zM11.6 4.35 21 3v8.5h-9.4zM3 12.5h7.6v7L3 18.4zM11.6 12.5H21V21l-9.4-1.35z"],
    mac: ["M16.4 12.7c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.3.8-.7 0-1.8-.8-2.9-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.7 2.3 2.8 2.2 1.1 0 1.6-.7 2.9-.7s1.8.7 2.9.7c1.2 0 2-1.1 2.7-2.1.9-1.2 1.2-2.4 1.2-2.5-.1 0-2.4-.9-2.4-3.7zM14.2 6.1c.6-.8 1-1.8.9-2.8-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.7-1 2.7 1 .1 2.1-.5 2.7-1.2z"],
    linux: ["M4 4h16a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 4 4zm2.2 4.3 3 2.7-3 2.7 1.2 1.3 4.4-4-4.4-4zM12.5 14v1.7h5V14z"],
    android: ["M5 10.5h14V18a1.5 1.5 0 0 1-1.5 1.5H16v2.25a1.25 1.25 0 0 1-2.5 0V19.5h-3v2.25a1.25 1.25 0 0 1-2.5 0V19.5H6.5A1.5 1.5 0 0 1 5 18zM5.1 9.5c.2-2.2 1.5-4 3.4-5L7.4 2.7l.8-.5 1.2 1.9a8 8 0 0 1 5.2 0l1.2-1.9.8.5-1.1 1.8c1.9 1 3.2 2.8 3.4 5zM2.3 11.7a1.15 1.15 0 0 1 2.3 0v4.6a1.15 1.15 0 0 1-2.3 0zM19.4 11.7a1.15 1.15 0 0 1 2.3 0v4.6a1.15 1.15 0 0 1-2.3 0z"],
    rechner: ["M4 4h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 16h-6.5v2H17v2H7v-2h3.5v-2H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 4z"],
    uhr: ["M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm1 4.5v4.6l3.3 2-1 1.6L11 12.7V7z"],
    stern: ["m12 2.8 2.85 5.9 6.45.9-4.7 4.5 1.15 6.4L12 17.4l-5.75 3.1 1.15-6.4-4.7-4.5 6.45-.9z"],
    buch: ["M6 2.5h12A1.5 1.5 0 0 1 19.5 4v16a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5zm6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM7.5 16.5h9c0-2.2-2.2-3.5-4.5-3.5s-4.5 1.3-4.5 3.5z"],
    schluessel: ["M14.5 3a6.5 6.5 0 0 0-6.2 8.5L3 16.8V21h4.2v-2.2h2.2v-2.2h2.1l.9-.9A6.5 6.5 0 1 0 14.5 3zm2 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"]
  };
  function symbol(name, klasse){
    var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", klasse || "rdu-symbol");
    FORMEN[name].forEach(function(d){ var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.setAttribute("fill-rule", "evenodd"); s.appendChild(p); });
    return s;
  }
  function systemSymbol(s){
    s = String(s || "").toLowerCase();
    return /windows/.test(s) ? "windows" : /mac|ios/.test(s) ? "mac" : /android/.test(s) ? "android" : /linux/.test(s) ? "linux" : "rechner";
  }
  // Gleicher Rechner, gleiche Farbe, wie im Windows-Client.
  function farbe(id){ var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % 360; }

  // ------------------------------------------------------------- Menü einer Kachel
  var menue = null;
  function menueZu(){ if (menue && menue.parentNode) menue.parentNode.removeChild(menue); menue = null; }
  function menueAuf(p, knopf){
    var offen = menue && menue.getAttribute("data-id") === p.id;
    menueZu(); if (offen) return;
    var m = el("div", "rdu-menue"); m.setAttribute("role", "menu"); m.setAttribute("data-id", p.id);
    function punkt(name, schluessel, f){
      var b = el("button", null, t(schluessel)); b.type = "button"; b.setAttribute("role", "menuitem"); b.setAttribute("data-action", name);
      b.addEventListener("click", function(){ menueZu(); f(); }); m.appendChild(b);
    }
    punkt("connecter", "flotte.connecter", function(){ U.seConnecter(p.id); });
    punkt("modifier", "ueb.bearbeiten", function(){ U.dialogue(p); });
    if (hatPasswort(p.id)) punkt("vergessen", "ueb.vergessen", function(){
      passwortVergessen(p.id); zeichnen();
      if (typeof window.__rdToast === "function") window.__rdToast(t("ueb.vergessen.ok"), "info");
    });
    m.addEventListener("keydown", function(ev){
      var alle = [].slice.call(m.children), i = alle.indexOf(document.activeElement);
      if (ev.key === "Escape") { ev.preventDefault(); menueZu(); knopf.focus(); }
      else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); alle[(i + (ev.key === "ArrowDown" ? 1 : alle.length - 1)) % alle.length].focus(); }
    });
    document.body.appendChild(m); menue = m;
    var r = knopf.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8)) + "px";
    m.style.top = (r.bottom + m.offsetHeight + 12 > window.innerHeight ? Math.max(8, r.top - m.offsetHeight - 4) : r.bottom + 4) + "px";
    m.firstChild.focus();
  }
  document.addEventListener("pointerdown", function(ev){ if (menue && !menue.contains(ev.target) && !(ev.target.closest && ev.target.closest(".rdu-mehr"))) menueZu(); });
  window.addEventListener("scroll", menueZu, true); window.addEventListener("resize", menueZu);

  // ------------------------------------------------------------- Kachel
  function kachel(p){
    var name = F.nomAffiche(p), zustand = p.en_ligne === true ? "en_ligne" : p.en_ligne === false ? "hors_ligne" : "inconnu";
    var li = el("li", "rdu-kachel"); li.setAttribute("data-id", p.id); li.setAttribute("data-etat", zustand); li.tabIndex = 0;
    li.setAttribute("aria-label", name + ", " + t("flotte.etat." + zustand));
    li.title = [name, F.fmtId(p.id), p.note].filter(function(x, i, a){ return x && a.indexOf(x) === i; }).join("\n") + "\n" + t("ueb.hinweis");
    var kopf = el("div", "rdu-kopf"); kopf.style.setProperty("--rdu-h", farbe(p.id));
    kopf.appendChild(symbol(systemSymbol(p.systeme), "rdu-os"));
    kopf.appendChild(el("span", "rdu-konto", p.compte || ""));
    var st = el("button", "rdu-stern"); st.type = "button"; st.setAttribute("aria-pressed", p.favori ? "true" : "false");
    st.setAttribute("aria-label", t(p.favori ? "flotte.favori.off" : "flotte.favori", { nom: name })); st.title = st.getAttribute("aria-label");
    st.appendChild(symbol("stern"));
    st.addEventListener("click", function(){ p.favori = !p.favori; zeichnen(); U.majPoste(p.id, { favori: p.favori }); });
    kopf.appendChild(st);
    if (hatPasswort(p.id)) { var s = el("span", "rdu-schluessel"); s.title = t("ueb.passwort"); s.setAttribute("role", "img"); s.setAttribute("aria-label", s.title); s.appendChild(symbol("schluessel")); kopf.appendChild(s); }
    li.appendChild(kopf);
    var fuss = el("div", "rdu-fuss"), punkt = el("span", "rdu-punkt"); punkt.title = t("flotte.etat." + zustand); fuss.appendChild(punkt);
    var txt = el("span", "rdu-text"); txt.appendChild(el("span", "rdu-name", name));
    txt.appendChild(el("span", "rdu-zustand", (p.nom ? F.fmtId(p.id) + " · " : "") + t("flotte.etat." + zustand))); fuss.appendChild(txt);
    var mehr = el("button", "rdu-mehr", "⋮"); mehr.type = "button"; mehr.setAttribute("aria-haspopup", "menu"); mehr.setAttribute("aria-label", t("ueb.menue", { nom: name }));
    mehr.addEventListener("click", function(){ menueAuf(p, mehr); }); fuss.appendChild(mehr);
    li.appendChild(fuss);
    var beruehrt = false;
    function knopfGetroffen(ev){ return !!(ev.target.closest && ev.target.closest("button")); }
    li.addEventListener("pointerup", function(ev){ beruehrt = ev.pointerType === "touch"; });
    li.addEventListener("click", function(ev){ if (beruehrt && !knopfGetroffen(ev)) U.seConnecter(p.id); });
    li.addEventListener("dblclick", function(ev){ if (!beruehrt && !knopfGetroffen(ev)) { ev.preventDefault(); U.seConnecter(p.id); } });
    li.addEventListener("contextmenu", function(ev){ ev.preventDefault(); menueAuf(p, mehr); });
    li.addEventListener("keydown", function(ev){ if (ev.key === "Enter" && ev.target === li) { ev.preventDefault(); U.seConnecter(p.id); } });
    return li;
  }

  // ------------------------------------------------------------- Übersicht
  var feld = null, raster = null, suche = null, tabs = {}, stand = "", filter = "";
  var reiter = lesen("rd-anpassung-reiter"); if (["zuletzt", "favoriten", "adressbuch"].indexOf(reiter) < 0) reiter = "zuletzt";
  function auswahl(){
    var alle = U.etat().postes.slice();
    // Zuletzt: die Reihenfolge bleibt ruhig, auch wenn ein Rechner an- oder ausgeht.
    if (reiter === "zuletzt") alle = alle.filter(function(p){ return p.derniere_connexion; }).sort(function(a, b){ return b.derniere_connexion - a.derniere_connexion; });
    else {
      if (reiter === "favoriten") alle = alle.filter(function(p){ return p.favori; });
      alle.sort(function(a, b){ return F.plier(F.nomAffiche(a)).localeCompare(F.plier(F.nomAffiche(b))); });
    }
    return F.filtrer(alle, filter);
  }
  function zeichnen(){
    if (!feld) return;
    var liste = auswahl();
    Object.keys(tabs).forEach(function(k){ tabs[k].setAttribute("aria-selected", k === reiter ? "true" : "false"); tabs[k].tabIndex = k === reiter ? 0 : -1; });
    // Alle 15 s kommt der Online-Stand neu: nur neu aufbauen, wenn sich etwas geändert hat (sonst ginge ein Doppelklick daneben).
    var neu = JSON.stringify([reiter, filter, liste, liste.map(function(p){ return hatPasswort(p.id); })]);
    if (neu === stand) return;
    stand = neu;
    var fokus = document.activeElement && raster.contains(document.activeElement) && document.activeElement.closest("[data-id]");
    fokus = fokus && fokus.getAttribute("data-id");
    while (raster.firstChild) raster.removeChild(raster.firstChild);
    liste.forEach(function(p){ var k = kachel(p); raster.appendChild(k); if (p.id === fokus) k.focus(); });
    if (!liste.length) raster.appendChild(el("li", "rdu-leer", t(filter ? "flotte.aucun" : "ueb.leer." + reiter)));
  }
  function waehlen(k){ reiter = k; schreiben("rd-anpassung-reiter", k); menueZu(); zeichnen(); }
  function montieren(){
    var app = document.getElementById("app"), connect = document.getElementById("connect");
    if (feld || !app || !connect) return;
    app.classList.add("rdu-an");
    feld = el("section"); feld.id = "rduebersicht"; feld.setAttribute("aria-label", t("flotte.titre"));
    var leiste = el("div", "rdu-leiste"), gruppe = el("div", "rdu-tabs"); gruppe.setAttribute("role", "tablist");
    [["zuletzt", "uhr"], ["favoriten", "stern"], ["adressbuch", "buch"]].forEach(function(x){
      var b = el("button", "rdu-tab"); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("data-tab", x[0]);
      b.appendChild(symbol(x[1])); b.appendChild(el("span", null, t("ueb.tab." + x[0])));
      b.addEventListener("click", function(){ waehlen(x[0]); }); tabs[x[0]] = b; gruppe.appendChild(b);
    });
    gruppe.addEventListener("keydown", function(ev){
      if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
      var k = Object.keys(tabs), i = (k.indexOf(reiter) + (ev.key === "ArrowRight" ? 1 : k.length - 1)) % k.length; ev.preventDefault(); waehlen(k[i]); tabs[k[i]].focus();
    });
    leiste.appendChild(gruppe);
    suche = el("input", "rdu-suche"); suche.type = "search"; suche.placeholder = t("flotte.rechercher"); suche.setAttribute("aria-label", suche.placeholder);
    suche.setAttribute("autocomplete", "off"); suche.setAttribute("spellcheck", "false");
    suche.addEventListener("input", function(){ filter = suche.value; zeichnen(); });
    suche.addEventListener("keydown", function(ev){ if (ev.key === "Enter") ev.stopPropagation(); });
    leiste.appendChild(suche);
    var plus = el("button", "rdu-plus", "+"); plus.type = "button"; plus.title = t("flotte.ajouter"); plus.setAttribute("aria-label", plus.title); plus.setAttribute("data-action", "ajouter");
    plus.addEventListener("click", function(){ U.dialogue(null); }); leiste.appendChild(plus);
    feld.appendChild(leiste);
    raster = el("ul", "rdu-raster"); feld.appendChild(raster);
    var nurTouch = false; try { nurTouch = window.matchMedia("(hover: none)").matches; } catch (e) {}
    feld.appendChild(el("p", "rdu-hinweis", t(nurTouch ? "ueb.hinweis.touch" : "ueb.hinweis")));
    app.insertBefore(feld, connect.nextSibling);
    U.abonner(zeichnen);
    var folgen = function(){
      var weg = getComputedStyle(connect).display === "none", vorher = feld.hidden;
      feld.hidden = weg; if (weg) menueZu(); else if (vorher) { stand = ""; zeichnen(); U.charger(); }
    };
    try { new MutationObserver(folgen).observe(connect, { attributes: true, attributeFilter: ["style", "class"] }); } catch (e) {}
    folgen(); zeichnen(); uebernehmen();
    setInterval(function(){ if (!feld.hidden && !document.hidden) U.charger(); }, 15000);
    document.addEventListener("visibilitychange", function(){ if (!document.hidden && !feld.hidden) U.charger(); });
  }

  // Rechner, mit denen dieser Browser schon verbunden war, einmalig in die Liste übernehmen.
  // Der Browser kennt davon nur die ID; Name und System kommen beim nächsten Verbinden dazu.
  function uebernehmen(){
    if (lesen("rd-anpassung-uebernommen")) return;
    var alt = bekannte(), da = {}; U.etat().postes.forEach(function(p){ da[p.id] = true; });
    var neu = Object.keys(alt).filter(function(id){ return !da[id] && F.idValide(id) && alt[id] && alt[id].tm; });
    var gut = true;
    neu.reduce(function(kette, id){
      return kette.then(function(){
        return U.appel("POST", "/api/devices", { id: id, derniere_connexion: Math.floor(alt[id].tm / 1000) }).then(function(r){ if (!r.ok) gut = false; });
      });
    }, Promise.resolve()).then(function(){ if (gut) schreiben("rd-anpassung-uebernommen", "1"); if (neu.length) U.charger(); });
  }

  // Verbindung steht: Rechner eintragen oder seine Angaben und den Zeitpunkt auffrischen.
  var letzte = 0;
  function sitzung(){
    var e = C.poste.etat(), c = window.curConn, id = C.poste.info().id;
    if (!U.etat().dispo || !id || e.session === letzte || !F.idValide(id)) return;
    letzte = e.session;
    var da = U.etat().postes.filter(function(p){ return p.id === id; })[0];
    var koerper = Object.assign({ derniere_connexion: Math.floor(Date.now() / 1000) }, angaben(c && c._peerInfo));
    if (!da) koerper.id = id;
    if (e.hote && !(da && da.nom)) koerper.nom = F.nomDepuisHote(e.hote);      // ein eigener Name bleibt stehen
    (da ? U.appel("PUT", "/api/devices/" + encodeURIComponent(id), koerper) : U.appel("POST", "/api/devices", koerper)).then(function(r){ if (r.ok) U.charger(); });
  }
  C.uebersicht = { monter: montieren, sitzung: sitzung, zeichnen: zeichnen };
})();
