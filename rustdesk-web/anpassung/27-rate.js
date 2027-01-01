// Regler für die Bitrate des Bildes. RustDesk kennt keine Mbit-Angabe, sondern nur einen Faktor auf eine
// Grundrate, die der PC aus Auflösung und Codec berechnet. Hier steht dieselbe Rechnung wie im PC
// (libs/scrap: base_bitrate, calc_bitrate), damit man einfach Mbit/s einstellen kann.
(function(){
  var C = window.RDConsole;
  if (!C || !C.shell || !C.anpassung) return;
  var ui = C.ui, t = C.i18n.t, A = C.anpassung;
  var STUFEN = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30];
  var GRUND = [[640, 480, 400], [800, 600, 500], [1024, 768, 800], [1280, 720, 1000], [1366, 768, 1100], [1440, 900, 1300],
               [1600, 900, 1500], [1920, 1080, 2073], [2048, 1080, 2200], [2560, 1440, 3000], [3440, 1440, 4000], [3840, 2160, 5000], [7680, 4320, 12000]];
  var VOREINSTELLUNG = { low: 25, balanced: 33.5, best: 75 };      // Faktor 0,5 / 0,67 / 1,5 in Schritten von 2 %
  var wunsch = typeof A.werte.rate === "number" && STUFEN.indexOf(A.werte.rate) >= 0 ? A.werte.rate : null;
  var regler = null, anzeige = null, gesendet = "", vorher = "";

  C.i18n.ajouter({
    de: { "rate.titre": "Bitrate des Bildes", "rate.aide": "Eine Obergrenze: Bei langsamer Verbindung geht der Rechner von selbst herunter.", "opt.qualite.rda": "Benutzerdefiniert" },
    en: { "rate.titre": "Picture bitrate", "rate.aide": "A maximum: the machine lowers it by itself when the link is slow.", "opt.qualite.rda": "Custom" }
  });

  function kbit(w, h, codec, q){
    var px = w * h, best = GRUND[7], d = Infinity;
    GRUND.forEach(function(g){ var a = Math.abs(g[0] * g[1] - px); if (a < d) { d = a; best = g; } });
    var b = Math.round(best[2] * px / (best[0] * best[1])) * Math.max(0.2, Math.min(40, q * 2 / 100));
    var zuschlag = codec === "h264" ? 1 : codec === "h265" ? 0.5 : 0;
    return Math.floor(b * (1 + (b > 2000 ? zuschlag / (1 + (b - 2000) * 0.001) : zuschlag)));
  }
  function lage(){
    var c = ui.actif(), RD = window.RD || {}, da = !!(c && c.width > 0 && c.height > 0);
    return { da: da, w: da ? c.width : 1920, h: da ? c.height : 1080, codec: RD.codec || "vp9" };
  }
  function faktor(l, mbit){
    var bester = 10, d = Infinity;
    for (var q = 10; q <= 2000; q++) { var a = Math.abs(kbit(l.w, l.h, l.codec, q) - mbit * 1000); if (a < d) { d = a; bester = q; } }
    return bester;
  }
  function liste(){ return document.querySelector('[data-rd="qualite"]'); }
  function text(mbit){
    var l = lage(), k = kbit(l.w, l.h, l.codec, faktor(l, mbit)) / 1000;
    return C.i18n.zahl(Math.abs(k - mbit) <= mbit * 0.08 ? mbit : k.toFixed(1)) + " Mbit/s";
  }
  function zeigen(){
    if (!regler) return;
    var s = liste(), l = lage();
    if (wunsch != null) { regler.value = STUFEN.indexOf(wunsch); anzeige.textContent = text(wunsch); }
    else {
      var k = kbit(l.w, l.h, l.codec, VOREINSTELLUNG[s && s.value] || VOREINSTELLUNG.balanced) / 1000, i = 0;
      STUFEN.forEach(function(x, n){ if (Math.abs(x - k) < Math.abs(STUFEN[i] - k)) i = n; });
      regler.value = i; anzeige.textContent = C.i18n.zahl(k.toFixed(1)) + " Mbit/s";
    }
    regler.setAttribute("aria-valuetext", anzeige.textContent);
    if (s && wunsch != null) s.value = "rda";
  }
  function senden(){
    if (wunsch == null || typeof window.__rdSend !== "function") return;
    var l = lage();
    if (!l.da) return;
    if (window.__rdSend({ misc: { option: { custom_image_quality: faktor(l, wunsch) << 8 } } })) {
      gesendet = [l.codec, l.w, l.h].join("|");
      console.log("[bitrate] " + wunsch + " Mbit/s (" + gesendet + ")");
    }
  }
  function setzen(m){ wunsch = m; A.werte.rate = m; A.merken(); if (m != null) senden(); zeigen(); }

  window.__rdaRate = {
    // Auswahl in der Liste "Quality". Wahr: hier erledigt, die Seite soll nichts weiter schicken.
    wahl: function(v){
      if (v !== "rda") { setzen(null); return false; }
      if (wunsch == null) setzen(STUFEN[+regler.value] || 5); else senden();
      return true;
    },
    start: function(){ gesendet = ""; zeigen(); }
  };
  A.stufen = STUFEN; A.kbit = kbit;

  C.shell.ajouterLigne("video", 32, function(){
    var g = ui.curseur(0, 0, STUFEN.length - 1, 1, function(i, fertig){
      if (fertig) setzen(STUFEN[i]); else anzeige.textContent = text(STUFEN[i]);
    }, null, "rate");
    regler = g.querySelector("input"); anzeige = g.querySelector("output");
    return ui.ligne(t("rate.titre"), g, t("rate.aide"));
  });
  C.shell.surMontage(function(){
    var s = liste();
    if (s && !s.querySelector('[value="rda"]')) { var o = document.createElement("option"); o.value = "rda"; o.textContent = t("opt.qualite.rda"); s.appendChild(o); }
    zeigen();
  });
  // Codec oder Auflösung geändert: Der PC rechnet jetzt mit einer anderen Grundrate, also neu setzen.
  setInterval(function(){
    if (!document.body || !document.body.classList.contains("rd-en-session")) return;
    var l = lage(), k = [l.codec, l.w, l.h].join("|");
    if (l.da && k === vorher && k !== gesendet) { if (wunsch != null) senden(); else gesendet = k; zeigen(); }
    vorher = k;
  }, 500);
})();
