// Anpassungen für diesen Server: Ton mit Lautstärkeregler, Anzeige der Messwerte, Überwachung des Codecs.
// Wird beim Bauen als eigenes Modul in die Oberfläche eingefügt (siehe anpassung.py).
(function(){
  var SCHLUESSEL = "rd-anpassung", MAX = 300;
  // pegel: 100 = Originalpegel des PCs, darüber wird verstärkt.
  var werte = { pegel: 200, messwerte: false, angeheftet: false, lasche: 62, rate: null };
  try {
    var alt = JSON.parse(window.localStorage.getItem(SCHLUESSEL) || "{}") || {};
    if (typeof alt.pegel === "number" && alt.pegel >= 0 && alt.pegel <= MAX) werte.pegel = Math.round(alt.pegel);
    if (typeof alt.lasche === "number" && alt.lasche >= 0 && alt.lasche <= 100) werte.lasche = alt.lasche;
    if (typeof alt.rate === "number") werte.rate = alt.rate;
    if (typeof alt.messwerte === "boolean") werte.messwerte = alt.messwerte;
    if (typeof alt.angeheftet === "boolean") werte.angeheftet = alt.angeheftet;
  } catch (e) {}
  function merken(){ try { window.localStorage.setItem(SCHLUESSEL, JSON.stringify(werte)); } catch (e) {} }

  // ------------------------------------------------------------------ Ton
  // Der Player im Original verstärkt fest um das Zehnfache (gain = 10) und übersteuert dadurch,
  // außerdem blendet er jede Sekunde kurz aus und ein. Dieser hier hängt die Tonpakete lückenlos
  // aneinander. Bis 100 % geht der Ton unverändert durch, darüber sorgt ein Begrenzer dafür,
  // dass laute Stellen nicht übersteuern.
  var ctx = null, regler = null, begrenzer = null, ausgang = null, rate = 0, verstaerkt = null;
  var MIN_PUFFER = 0.12, MAX_PUFFER = 0.40;
  // Begrenzer plus Nachverstärkung heben leise Stellen um 10 dB an; das wird vorher abgezogen.
  var HUB = Math.pow(10, 10 / 20), NACH = Math.pow(10, 3.16 / 20);

  // Das Gehör arbeitet nicht linear: 50 auf dem Regler soll sich auch etwa halb so laut anhören.
  function gain(){ var v = werte.pegel / 100; return v * v; }

  function einpegeln(sofort){
    if (!regler) return;
    var g = gain(), laut = g > 1, ziel = laut ? g / HUB : g;
    if (laut !== verstaerkt) {
      verstaerkt = laut; sofort = true;
      regler.disconnect(); regler.connect(laut ? begrenzer : ausgang);
    }
    if (sofort) { regler.gain.cancelScheduledValues(0); regler.gain.value = ziel; }
    else regler.gain.setTargetAtTime(ziel, ctx.currentTime, 0.02);
  }

  function aufbauen(c){
    ctx = c; verstaerkt = null;
    regler = c.createGain(); ausgang = c.createGain(); ausgang.connect(c.destination);
    begrenzer = c.createDynamicsCompressor();
    begrenzer.threshold.value = -12; begrenzer.knee.value = 0; begrenzer.ratio.value = 20;
    begrenzer.attack.value = 0.002; begrenzer.release.value = 0.15;
    // Ein plötzlicher Schlag ist schneller als der Begrenzer: Die Spitze wird dann weich abgerundet
    // (bis 0,8 unverändert, höchstens 0,99). Die Kurve deckt ±2 ab, daher vorher halbieren.
    var nach = c.createGain(); nach.gain.value = NACH / 2;
    var rund = c.createWaveShaper(), kurve = new Float32Array(4001);
    for (var i = 0; i < kurve.length; i++) {
      var x = (i - 2000) / 1000, b = Math.abs(x);
      kurve[i] = b <= 0.8 ? x : (x < 0 ? -1 : 1) * (0.8 + 0.19 * Math.tanh((b - 0.8) / 0.19));
    }
    rund.curve = kurve;
    begrenzer.connect(nach); nach.connect(rund); rund.connect(ausgang);
    regler.gain.value = 0;
    einpegeln(true);
  }

  function kontext(r){
    if (ctx && rate === r && ctx.state !== "closed") return;
    var AC = window.AudioContext || window.webkitAudioContext, neu;
    if (ctx) {
      var liste = window.__audioCtxs, i = liste ? liste.indexOf(ctx) : -1;
      if (i >= 0) liste.splice(i, 1);
      try { ctx.close(); } catch (e) {}
    }
    try { neu = new AC({ sampleRate: r, latencyHint: "interactive" }); } catch (e) { neu = new AC(); }
    rate = r;
    aufbauen(neu);
  }

  function player(kanaele, r){
    kontext(r);
    var naechster = 0;          // Startzeit des nächsten Pakets, in ganzen Samples
    var puffer = MIN_PUFFER, verwerfen = false;
    return {
      feed: function(pcm){
        if (!pcm || !pcm.length || !ctx || ctx.state === "closed") return;
        var n = Math.floor(pcm.length / kanaele);
        if (!n) return;
        var jetzt = Math.ceil(ctx.currentTime * r), einblenden = false;
        if (naechster < jetzt + Math.round(r * 0.005)) {
          // Puffer leer. Kam das Paket nur etwas zu spät, war der Puffer zu klein: etwas vergrößern.
          // Bei längerer Stille schickt der PC gar nichts, dann ist das kein Aussetzer.
          if (naechster && jetzt - naechster < r * 0.5) puffer = Math.min(MAX_PUFFER, puffer + 0.05);
          naechster = jetzt + Math.round(r * puffer);
          einblenden = true; verwerfen = false;
        } else if (naechster - jetzt > r * (puffer + 0.5)) verwerfen = true;
        // Zu weit hinterher: Pakete auslassen, bis der Ton wieder zum Bild passt.
        if (verwerfen) {
          if (naechster - jetzt > r * puffer) return;
          verwerfen = false; einblenden = true;
        }
        var buf = ctx.createBuffer(kanaele, n, r);
        for (var k = 0; k < kanaele; k++) {
          var d = buf.getChannelData(k);
          for (var i = 0, j = k; i < n; i++, j += kanaele) d[i] = pcm[j] / 32768;
          if (einblenden) for (var e = 0, m = Math.min(n, 128); e < m; e++) d[e] *= e / m;
        }
        var q = ctx.createBufferSource();
        q.buffer = buf; q.connect(regler);
        q.start(naechster / r);
        naechster += n;
      },
      volume: function(){}, destroy: function(){}
    };
  }
  window.__rdTon = {
    player: player,
    stand: function(){ return { ctx: ctx, regler: regler, ausgang: ausgang, werte: werte }; },
    _aufbauen: aufbauen, _pegel: function(v){ werte.pegel = v; einpegeln(true); }     // nur für Tests
  };

  // ------------------------------------------------------------- Messwerte
  // Die drei Zahlenzeilen des Originals unten links bleiben aus. Auf Wunsch stehen die Werte wie im
  // Windows-Client oben rechts im Bild. Meldungen ("reconnecting …") erscheinen weiterhin unten links.
  if (document.documentElement) document.documentElement.classList.add("rd-ohne-messwerte");

  var C = window.RDConsole;
  if (!C || !C.shell || !C.ui || !C.i18n) return;
  var ui = C.ui, t = C.i18n.t, noeud = ui.noeud;
  C.i18n.ajouter({
    de: {
      "anp.ton": "Lautstärke", "anp.ton.aide": "In diesem Browser. 100 % ist der Originalpegel des Rechners, darüber wird der Ton verstärkt, ohne zu übersteuern.",
      "anp.frisch": "Bild aktualisieren", "anp.frisch.aide": "Fordert ein vollständiges Bild vom Rechner an.", "anp.mess": "Messwerte im Bild", "anp.mess.aide": "Verzögerung, Bildrate, Bitrate und Codec oben rechts.",
      "anp.m.delai": "Verzögerung", "anp.m.ips": "FPS", "anp.m.decode": "Dekodierung", "anp.m.debit": "Ziel-Bitrate", "anp.m.codec": "Codec", "anp.m.image": "Bild",
      "anp.codec.non": "{c} (nicht in diesem Browser)", "anp.codec.poste": "{c} (nicht auf dem Rechner)"
    },
    en: {
      "anp.ton": "Volume", "anp.ton.aide": "In this browser. 100%: the machine's original level; above that, the sound is amplified without clipping.",
      "anp.frisch": "Refresh picture", "anp.frisch.aide": "Requests a complete picture from the machine.", "anp.mess": "Figures on the image", "anp.mess.aide": "Delay, frame rate, bitrate and codec at the top right.",
      "anp.m.delai": "Delay", "anp.m.ips": "FPS", "anp.m.decode": "Decode", "anp.m.debit": "Target bitrate", "anp.m.codec": "Codec", "anp.m.image": "Picture",
      "anp.codec.non": "{c} (not in this browser)", "anp.codec.poste": "{c} (not on the machine)"
    }
  });

  var kasten = null, zellen = {}, letzte = { n: 0, t: 0 }, schalter = [];
  function mitte(liste){
    var a = (liste || []).slice(-9).sort(function(x, y){ return x - y; });
    return a.length ? Math.round(a[a.length >> 1]) + " ms" : "–";
  }
  function messen(){
    var an = werte.messwerte && document.body && document.body.classList.contains("rd-en-session");
    if (!kasten) {
      if (!an) return;
      kasten = noeud("dl"); kasten.id = "rda-werte"; kasten.setAttribute("aria-hidden", "true");
      ["ips", "delai", "decode", "debit", "codec", "image"].forEach(function(k){
        kasten.appendChild(noeud("dt", null, t("anp.m." + k)));
        kasten.appendChild(zellen[k] = noeud("dd", null, "–"));
      });
      document.body.appendChild(kasten);
    }
    kasten.hidden = !an;
    var RD = window.RD || {}, S = RD.stats || {}, jetzt = performance.now(), n = S.frames || 0;
    var fps = letzte.t && jetzt - letzte.t < 3000 ? Math.round((n - letzte.n) * 1000 / (jetzt - letzte.t)) : null;
    letzte = { n: n, t: jetzt };
    if (!an) return;
    var c = ui.actif();
    zellen.ips.textContent = fps == null ? "–" : fps + " fps";
    zellen.delai.textContent = mitte(S.delay);
    zellen.decode.textContent = RD.codec ? mitte(S.decode) : "–";
    zellen.debit.textContent = S.bitrate > 0 ? Math.round(S.bitrate) + " kbit/s" : "–";
    zellen.codec.textContent = RD.codec ? C.statut.nomCodec(RD.codec) : "VP9 (software)";
    zellen.image.textContent = c && c.width ? c.width + "×" + c.height : "–";
  }
  setInterval(messen, 950);
  function messwerte(an){
    werte.messwerte = an; merken(); messen();
    schalter.forEach(function(s){ s.checked = an; });
  }
  function messSchalter(name){ var s = ui.interrupteur(werte.messwerte, messwerte, name); schalter.push(s); return s; }

  // ---------------------------------------------------------------- Regler
  C.shell.ajouterLigne("audio", 20, function(){
    return ui.ligne(t("anp.ton"), ui.curseur(werte.pegel, 0, MAX, 5, function(v, fertig){
      werte.pegel = v; einpegeln(false);
      if (fertig) merken();
    }, function(v){ return v + " %"; }, "lautstaerke"), t("anp.ton.aide"));
  });
  C.shell.ajouterLigne("affichage", 35, function(){
    return ui.ligne(t("anp.mess"), messSchalter("messwerte"), t("anp.mess.aide"));
  });
  // Derselbe Schalter im Fenster "Stats": so ist er auch im Vollbild mit zwei Klicks erreichbar.
  C.shell.surMontage(function(){
    var k = document.querySelector("#rdpop-stats .rdpop-corps");
    if (k && !k.querySelector(".rda-zeile")) {
      var z = ui.ligne(t("anp.mess"), messSchalter("messwerte-stats"), t("anp.mess.aide"));
      z.classList.add("rda-zeile"); k.insertBefore(z, k.firstChild);
    }
  });

  // ----------------------------------------------------------------- Codec
  // Wie im Windows-Client: Was dieser Browser nicht kann, lässt sich gar nicht erst auswählen.
  // VP9 geht immer, notfalls ohne Hardware.
  function codecs(){
    var s = document.querySelector('[data-rd="codec"]'), geht = window.__rdaCodecGeht;
    if (!s || !geht) return;
    Array.prototype.forEach.call(s.options, function(o){
      if (o.disabled) o.textContent = o.getAttribute("data-rda") || o.textContent;
      var g = geht(o.value);
      o.disabled = o.value !== "vp9" && !(g.browser && g.pc);
      if (o.disabled) { o.setAttribute("data-rda", o.textContent); o.textContent = t(g.browser ? "anp.codec.poste" : "anp.codec.non", { c: o.textContent }); }
    });
  }
  window.__rdaCodecs = codecs;
  C.shell.surMontage(codecs);

  // Kommen Bilddaten an, aber der Decoder liefert kein Bild: erst ein vollständiges Bild nachfordern,
  // nach drei Sekunden auf einen anderen Codec wechseln. Sonst bliebe das letzte Bild einfach stehen.
  var gezaehlt = 0, seit = 0, zuletzt = 0;
  setInterval(function(){
    var RD = window.RD, c = window.curConn, jetzt = performance.now();
    if (!RD || !RD.codec || document.hidden) return;
    function nachfordern(){ zuletzt = jetzt; try { c && c.refresh(); } catch (e) {} }
    if (RD.horsPortee && jetzt - RD.horsSeit > 1000 && jetzt - zuletzt > 900) nachfordern();
    if (!RD.stumm) return;
    if (RD.stumm !== seit) { seit = RD.stumm; gezaehlt = 0; }
    if (jetzt - seit > 3000 && RD.stummZahl >= 3) {
      console.warn("[codec] " + RD.codec + ": " + RD.stummZahl + " Bilder an den Decoder, keines zurück");
      RD.stumm = 0;
      if (window.__rdFallback) window.__rdFallback("aucune image");
    } else if (gezaehlt < 3 && jetzt - seit > 800 * (gezaehlt + 1)) { gezaehlt++; nachfordern(); }
  }, 450);

  C.anpassung = { werte: werte, merken: merken };
})();
