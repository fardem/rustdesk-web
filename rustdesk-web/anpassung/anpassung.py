# Setzt die eigenen Anpassungen in den Webclient ein. Läuft beim Bauen, im Ordner des Quellcodes,
# nach patch-assets.sh und vor build-page.py / build-web.sh.
import pathlib, shutil, sys

hier = pathlib.Path(__file__).resolve().parent

def ersetzen(datei, alt, neu, name):
    p = pathlib.Path(datei)
    s = p.read_text(encoding="utf-8")
    if s.count(alt) != 1:
        sys.exit(f"Anpassung „{name}“: Stelle in {datei} nicht gefunden, der Quellcode hat sich geändert.")
    p.write_text(s.replace(alt, neu), encoding="utf-8")
    print(f"  Anpassung eingesetzt: {name}")

# 1) Trennt jemand am PC von Hand, schickt RustDesk "Closed manually by the peer".
#    Das Original verbindet sich trotzdem sofort neu, der Windows-Client tut das nicht.
stelle = "    var bn = m.misc && m.misc.back_notification;\n"
ersetzen("web/src/30-session.js", stelle,
         "    var grund = m.misc && m.misc.close_reason;\n"
         "    if (grund && /manually|inactivity/i.test(String(grund))){\n"
         "      reprise.voulue = true; repriseAnnuler(); repriseInfo(\"\");\n"
         "      return m;\n"
         "    }\n" + stelle,
         "kein Neuverbinden nach Trennen am PC")

# 2) Eigener Player statt des übersteuerten Originals (siehe 25-anpassung.js).
ersetzen("html/js/dist/index.js",
         "return new G3({channels:u,sampleRate:e,flushingTime:2e3})",
         "return window.__rdTon?window.__rdTon.player(u,e):new G3({channels:u,sampleRate:e,flushingTime:2e3})",
         "Ton ohne Übersteuern, mit Lautstärkeregler")

# 2b) Codec von Hand umgestellt: Das Original ließ den Decoder auf dem alten Codec stehen, das Bild fror ein.
sitz = "web/src/30-session.js"
ersetzen(sitz, "  function configDecodeur(){\n    return {",
         "  function configDecodeur(){\n    RD.decCodec = RD.codec;\n    return {", "Decoder kennt seinen Codec")
ersetzen(sitz, '    if (RD.dec && RD.dec.state !== "closed") return RD.dec;\n',
         '    if (RD.dec && RD.dec.state !== "closed" && RD.decCodec !== RD.codec) changerCodec(RD.codec);\n'
         '    if (RD.dec && RD.dec.state !== "closed") return RD.dec;\n', "Decoder beim Codecwechsel umstellen")
ersetzen(sitz, "    RD.codec = nom; RD.errors = 0; RD.wantKey = true;\n",
         "    RD.codec = nom; RD.errors = 0; RD.wantKey = true; RD.stumm = 0;\n", "Überwachung beim Codecwechsel neu starten")
#     Kann der Browser oder der PC den gewählten Codec nicht, gleich zurück auf Auto statt auf einen Fehler zu warten.
ersetzen(sitz, "  function codecForce(){",
         "  // Was der PC erzeugen kann, steht in peer_info.encoding. Spätere Meldungen (supported_encoding) enthalten nur,\n"
         "  // was die Zuschauer gerade angefordert haben: Ein „nein“ darin heißt nicht, dass der PC den Codec nicht kann.\n"
         "  function codecGeht(n){\n"
         "    var c = window.curConn, e = c && c._peerInfo && c._peerInfo.encoding;\n"
         '    return { browser: !(RD.caps && RD.caps[n] === false), pc: n === "vp9" || !(e && e[n] === false) || !!(RD.pcCodecs && RD.pcCodecs[n]) };\n'
         "  }\n"
         "  window.__rdaCodecGeht = codecGeht;\n"
         "  function codecForce(){", "Codecs von Browser und PC")
ersetzen(sitz, "    if (codecForce()){ RD.codec = RD.forced; }\n",
         "    var geht = codecForce() ? codecGeht(RD.forced) : null;\n"
         "    if (geht && !(geht.browser && geht.pc)){\n"
         '      if (RD.forced === "vp9"){ RD.codec = null; showActive(); negotiate(); return; }\n'
         '      var ohne = RD.forced; RD.forced = "auto"; prefs.set({ codec: "auto" });\n'
         '      if (ui.cod) ui.cod.value = "auto";\n'
         '      notifier(T("Codec {0} indisponible ({1}) : retour en automatique.", ohne.toUpperCase(),\n'
         '                 T(geht.browser ? "le poste ne sait pas l\'encoder" : "ce navigateur ne sait pas le décoder")), "erreur");\n'
         "    }\n"
         "    if (codecForce()){ RD.codec = RD.forced; }\n", "nicht unterstützter Codec")
ersetzen(sitz, "    saisieBloquee = false;             //", "    RD.pcCodecs = null; if (window.__rdaCodecs) window.__rdaCodecs();\n    saisieBloquee = false;             //", "Codecs des PCs je Sitzung")
ersetzen(sitz, stelle, "    if (m.misc && m.misc.supported_encoding){ var neu = m.misc.supported_encoding; RD.pcCodecs = RD.pcCodecs || {}; ['h265', 'h264', 'av1'].forEach(function(n){ if (neu[n]) RD.pcCodecs[n] = true; }); if (window.__rdaCodecs) window.__rdaCodecs(); }\n" + stelle, "Codecs des PCs nachführen")
#     Schickt der PC etwas, das nur die Software lesen kann, wartete die Seite auf 30 Bilder. Auf einem
#     stehenden Desktop kommen die nie. Jetzt zählt auch die Zeit.
ersetzen(sitz, "          if (RD.horsPortee > 30){\n",
         "          if (RD.horsPortee === 1) RD.horsSeit = performance.now();\n"
         "          if (RD.horsPortee > 30 || performance.now() - RD.horsSeit > 3000){\n", "Wechsel auf Software nach Zeit")
#     Zählt, seit wann Daten ohne Bild ankommen; 25-anpassung.js fordert dann nach oder wechselt den Codec.
ersetzen(sitz, "          RD.stats.pend.push(performance.now());\n",
         "          RD.stats.pend.push(performance.now());\n"
         "          if (!RD.stumm){ RD.stumm = performance.now(); RD.stummZahl = 0; }\n          RD.stummZahl++;\n", "Bilder ohne Ausgabe zählen")
#     Übersprungene Bilder blieben in der Messung stehen, die Decoderzeit wurde dadurch viel zu hoch angezeigt.
ersetzen(sitz, "        if (pendingFrame) { pendingFrame.close(); }\n",
         "        RD.stumm = 0;\n        if (pendingFrame) { pendingFrame.close(); RD.stats.pend.shift(); }\n", "Decoderzeit richtig messen")
ersetzen(sitz, "ancien.toUpperCase(), raison)", "ancien.toUpperCase(), T(raison))", "Grund übersetzen")
ersetzen(sitz, "    RD.caps = caps;\n", "    RD.caps = caps;\n    if (window.__rdaCodecs) window.__rdaCodecs();\n", "Codecliste nach der Prüfung")
ersetzen("web/src/20-rdlib.js", '    "Codec {0} indisponible ({1}) : retour en automatique.":',
         '    "ce navigateur ne sait pas le décoder": "this browser cannot decode it",\n'
         '    "le poste ne sait pas l\'encoder": "the remote machine cannot encode it",\n'
         '    "erreurs de decodage repetees": "repeated decoding errors",\n'
         '    "configuration impossible": "this browser cannot decode it",\n'
         '    "decode a echoue 3 fois": "decoding failed",\n'
         '    "aucune image": "no picture from the decoder",\n'
         '    "Codec {0} indisponible ({1}) : retour en automatique.":', "Texte zum Grund")

# 2c) "Block the machine's input": Der PC meldet nur Fehler, nie den Erfolg. Die Seite wartete auf eine Bestätigung,
#     der Schalter sprang zurück und der nächste Klick sperrte noch einmal. Wie im Windows-Client gilt jetzt der gesendete Befehl.
ersetzen(sitz, 'if (nom === "block-input") window.setByName("toggle_option", saisieBloquee ? "unblock-input" : "block-input");',
         'if (nom === "block-input"){ window.setByName("toggle_option", saisieBloquee ? "unblock-input" : "block-input"); saisieBloquee = !saisieBloquee; }',
         "Eingabesperre im Menü der Seite")
ersetzen(sitz, "    window.__rdPoste = {\n", "    window.__rdPoste = {\n      bloque: function(on){ saisieBloquee = !!on; window.__rdActions(); },\n", "Eingabesperre merken")
ersetzen("web/js/20-poste.js", 'etatLocal.bloque = !bloque; bascule(bloque ? "unblock-input" : "block-input"); });',
         'etatLocal.bloque = !bloque;\n'
         '          if (bascule(bloque ? "unblock-input" : "block-input") && page() && page().bloque) page().bloque(!bloque); });', "Eingabesperre im Fenster Machine")

#     "Refresh" aus dem Windows-Client: Decoder neu starten und ein vollständiges Bild anfordern.
ersetzen("web/js/20-poste.js", "      actions.appendChild(cad); actions.appendChild(verrou); actions.appendChild(redem);\n",
         "      var frisch = bouton(t(\"anp.frisch\"), function(){\n"
         "        try { if (window.RD && window.RD.codec) window.__rdResetDecoder(); else window.curConn.refresh(); } catch (e) { toast(\"poste.echec\", \"erreur\"); }\n"
         "      }, \"ecran\");\n"
         "      frisch.setAttribute(\"data-action\", \"auffrischen\"); frisch.title = t(\"anp.frisch.aide\");\n"
         "      actions.appendChild(cad); actions.appendChild(verrou); actions.appendChild(frisch); actions.appendChild(redem);\n", "Bild neu anfordern")

ersetzen("web/js/08-ui.js", '    fermer:    [[', '    heften:    [["path", "M12 17v5"], ["path", "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"]],\n    fermer:    [[', "Symbol für die Nadel")

# 2e) Bitrate in Mbit/s (27-rate.js). Das Original schickte zu Beginn den Rohwert 150 und meinte 150 %. Der PC liest
#     daraus 0 % und nimmt die schlechteste Stufe, wenn danach keine Qualität gewählt wird.
ersetzen(sitz, '    if (rdSend({misc:{option:{custom_image_quality:150}}})) console.log("[qualite] ratio 1.5 applique");\n', "", "falscher Startwert der Qualität")
ersetzen(sitz, "    }catch(e){ console.warn(\"[reglages] qualite :\", e); }\n", "    }catch(e){ console.warn(\"[reglages] qualite :\", e); }\n    if (p.quality || p.fps || p.codec) majSelects(p);\n    if (window.__rdaRate) window.__rdaRate.start();\n", "eigene Bitrate beim Start")
ersetzen(sitz, "    if (p.quality || p.fps || p.codec) majSelects(p);\n    // Une session", "    // Une session", "Reihenfolge beim Start")
ersetzen(sitz, "    qual.onchange=function(){\n", "    qual.onchange=function(){\n      if (window.__rdaRate && window.__rdaRate.wahl(qual.value)){ var z=active(); if(z) z.focus(); return; }\n", "eigene Bitrate in der Liste")

# 2d) Vollbild wie im Windows-Client: Bild über den ganzen Schirm, Leiste und Einstellungen liegen darüber (26-vollbild.js).
schale = "web/js/10-shell.js"
ersetzen(schale, "  // Variables CSS lues par console.css (conteneur #canvas, HUD, panneau de fichiers)",
         "  // Im Vollbild haben die Einstellungen einen eigenen Zustand: beim Betreten zu, der Zustand im Fenster bleibt gemerkt.\n"
         '  var tiroirPlein = false;\n'
         '  function estEpure(){ return enPlein() && etat.plein === "masquees"; }\n'
         "  // Variables CSS lues par console.css (conteneur #canvas, HUD, panneau de fichiers)", "Vollbild: eigener Zustand")
ersetzen(schale, '    if (C.vkb) C.vkb.afficher(enSession && etat.clavierV === "ouvert");\n    tiroir.hidden = !(enSession && etat.drawer === "ouvert" && !epure);\n',
         '    if (C.vkb) C.vkb.afficher(enSession && etat.clavierV === "ouvert");\n'
         '    if (epure) ins.top = 0;\n'
         '    else if (tiroirPlein){ if (plein) memoriser({ drawer: "ouvert" }); tiroirPlein = false; }\n'
         '    var auf = epure ? tiroirPlein : etat.drawer === "ouvert";\n'
         '    tiroir.hidden = !(enSession && auf);\n', "Vollbild: Einstellungen zeigen")
ersetzen(schale, '    btnSession.setAttribute("aria-expanded", etat.drawer === "ouvert" ? "true" : "false");\n',
         '    btnSession.setAttribute("aria-expanded", auf ? "true" : "false");\n', "Vollbild: Knopf Session")
ersetzen(schale, "ins.statutBas, etat.drawer, etat.statut, plein, etat.vue]", "ins.statutBas, auf, etat.statut, plein, epure, etat.vue]", "Vollbild: neu zeichnen")
ersetzen(schale, '    cl.toggle("rd-tiroir", etat.drawer === "ouvert");\n', '    cl.toggle("rd-tiroir", auf);\n    cl.toggle("rda-voll", epure);\n', "Vollbild: Klassen")
ersetzen(schale, '    memoriser({ drawer: ouvert ? "ouvert" : "ferme" });\n',
         '    if (estEpure()) tiroirPlein = ouvert; else memoriser({ drawer: ouvert ? "ouvert" : "ferme" });\n', "Vollbild: auf und zu")
ersetzen(schale, 'reglerTiroir(etat.drawer !== "ouvert", true); });', "reglerTiroir(tiroir.hidden, true); });", "Vollbild: umschalten")
ersetzen(sitz, '      if (memoriser) prefs.set({ bar: replie ? "repliee" : "ouverte" });\n    }\n',
         '      if (memoriser && !enPlein()) prefs.set({ bar: replie ? "repliee" : "ouverte" });\n    }\n'
         '    window.__rdaLeiste = { zu: function(){ return bar.classList.contains("replie"); }, setzen: function(zu){ fixerBarre(zu, false); },\n'
         '                           fenster: function(){ fixerBarre(prefs.get().bar !== "ouverte", false); } };\n', "Vollbild: Leiste steuern")

# 3) Rechner-Übersicht auf der Startseite (71-uebersicht.js) statt der Liste aus 70-flotte.js.
flotte = "web/js/70-flotte.js"
ersetzen(flotte, "if (etat.dispo) monterPanneau(); });",
         "if (etat.dispo) { if (C.uebersicht) C.uebersicht.monter(); else monterPanneau(); } });", "Übersicht auf der Startseite")
ersetzen(flotte, "C.poste.surChangement(surSession);",
         "C.poste.surChangement(function(){ if (C.uebersicht) C.uebersicht.sitzung(); else surSession(); });", "Rechner nach dem Verbinden eintragen")
ersetzen(flotte, "C.flotteUi = { etat:",
         "C.flotteUi = { abonner: function(f){ abonnesListe.push(f); }, majPoste: majPoste, etat:", "Zugriff auf die Liste")

# 4) Der Listendienst merkt sich zusätzlich System, Benutzer@Rechner und den Zeitpunkt der Verbindung.
dienst = "fleet/server.py"
ersetzen(dienst, "cree INTEGER NOT NULL, derniere_connexion INTEGER\n",
         "cree INTEGER NOT NULL, derniere_connexion INTEGER,\n"
         "  systeme TEXT NOT NULL DEFAULT '', compte TEXT NOT NULL DEFAULT ''\n", "Datenbankfelder")
ersetzen(dienst, '"derniere_connexion": r["derniere_connexion"]}',
         '"derniere_connexion": r["derniere_connexion"],\n                "systeme": r["systeme"], "compte": r["compte"]}', "Felder ausgeben")
ersetzen(dienst, 'for k in ("nom", "note"):', 'for k in ("nom", "note", "systeme", "compte", "derniere_connexion"):', "Felder speichern")
ersetzen(dienst, '    if "etiquettes" in corps:\n        e = corps["etiquettes"]',
         '    for k, n in (("systeme", 40), ("compte", 120)):\n'
         '        if k in corps:\n'
         '            if not isinstance(corps[k], str) or len(corps[k]) > n or re.search(r"[\\x00-\\x1f]", corps[k]):\n'
         '                raise Refus(400, k + "_invalide")\n'
         '            out[k] = corps[k].strip()\n'
         '    if "derniere_connexion" in corps:\n'
         '        d = corps["derniere_connexion"]\n'
         '        if type(d) is not int or not 0 < d <= time.time() + 86400:\n'
         '            raise Refus(400, "date_invalide")\n'
         '        out["derniere_connexion"] = d\n'
         '    if "etiquettes" in corps:\n        e = corps["etiquettes"]', "Felder prüfen")
# Die Seite fragt alle 15 s nach dem Online-Stand: nur Fehler ins Log schreiben.
ersetzen(dienst, "            if not SILENCIEUX:\n                sys.stderr.write(\"%s %s\\n\" % (self.address_string(), fmt % a))",
         "            if not SILENCIEUX and not (len(a) > 1 and str(a[1]).startswith(\"2\")):\n"
         "                sys.stderr.write(\"%s %s\\n\" % (self.address_string(), fmt % a))", "ruhiges Log")

# 5) Eigene Module und Gestaltung.
for name in ("03-sprache.js", "25-anpassung.js", "26-vollbild.js", "27-rate.js", "71-uebersicht.js"):
    shutil.copy(hier / name, "web/js/" + name)
shutil.copy(hier / "zz-anpassung.css", "web/css/zz-anpassung.css")
print("  Anpassung eingesetzt: Regler und Übersicht")

# 6) Oberfläche auf Deutsch und Englisch statt Französisch und Englisch. Ohne eigene Wahl entscheidet die Sprache
#    des Browsers: Deutsch bei "de", sonst Englisch. Texte: 03-sprache.js (Bedienung) und sprache-seite.js (Seite).
bib, spr, tasten, hilfe, datei = ("web/src/20-rdlib.js", "web/js/02-i18n.js", "web/js/32-clavier-virtuel.js",
                                  "web/js/60-aide.js", "web/src/40-fichiers.js")
ersetzen(bib, 'lang:    ["fr", "en"],', 'lang:    ["de", "en"],', "Sprache: erlaubte Werte")
ersetzen(bib, '  function creerI18n(langue){\n    var en = langue === "en";\n',
         (hier / "sprache-seite.js").read_text(encoding="utf-8") +
         '  function creerI18n(langue){\n    var hat = Object.prototype.hasOwnProperty, tafel = langue === "de" ? DE : EN;\n', "Sprache: Texte der Seite")
ersetzen(bib, "      var t = (en && Object.prototype.hasOwnProperty.call(EN, cle)) ? EN[cle] : cle;\n",
         "      var t = hat.call(tafel, cle) ? tafel[cle] : hat.call(EN, cle) ? EN[cle] : cle;\n", "Sprache: Text suchen")
ersetzen(bib, '    if (pref === "fr" || pref === "en") return pref;\n    if (typeof nav !== "string" || !nav) return "fr";\n'
              '    return nav.toLowerCase().indexOf("fr") === 0 ? "fr" : "en";\n',
         '    if (pref === "de" || pref === "en") return pref;\n    return /^de\\b/i.test(String(nav || "")) ? "de" : "en";\n', "Sprache: Vorgabe")
ersetzen(sitz, '[["fr","Français"],["en","English"]]', '[["de","Deutsch"],["en","English"]]', "Sprache: Auswahl")
ersetzen(sitz, 'T("Serveur") + " : "', 'T("Serveur") + ": "', "Sprache: Doppelpunkt")
ersetzen("web/src/page.html", '<html lang="fr">', '<html lang="en">', "Sprache: Grundseite")
ersetzen("html/manifest.json", "Client web RustDesk auto-hébergé", "RustDesk web client", "Sprache: App-Beschreibung")
ersetzen(spr, 'var CAT = { fr: {}, en: {} }, courante = "fr"', 'var CAT = { de: {}, en: {} }, courante = "en"', "Sprache: Tabellen")
ersetzen(spr, '["fr", "en"].forEach', '["de", "en"].forEach', "Sprache: Texte sammeln")
ersetzen(spr, '    if (pref === "fr" || pref === "en") return pref;\n', '    if (pref === "de" || pref === "en") return pref;\n', "Sprache: feste Wahl")
ersetzen(spr, 'window.__rdLangue === "fr" || ', 'window.__rdLangue === "de" || ', "Sprache: wie die Seite")
ersetzen(spr, '    var l = "fr";\n', '    var l = "en";\n', "Sprache: ohne Angabe")
ersetzen(spr, 'window.navigator.language) || "fr")', 'window.navigator.language) || "en")', "Sprache: Browser")
ersetzen(spr, 'return l.indexOf("fr") === 0 ? "fr" : "en";', 'return /^de\\b/.test(l) ? "de" : "en";', "Sprache: Vorgabe der Bedienung")
ersetzen(spr, "if (s == null) s = CAT.fr[cle];", "if (s == null) s = CAT.en[cle];", "Sprache: Ersatztext")
ersetzen(datei, 'window.__rdLangue === "en" ? "en-GB" : "fr-CH"', 'window.__rdLangue === "de" ? "de-DE" : "en-GB"', "Sprache: Datum")
ersetzen(datei, '.localeCompare(b.name||"", "fr")', '.localeCompare(b.name||"", window.__rdLangue || "en")', "Sprache: Sortierung")
ersetzen(datei, 'echec("instanciation impossible : " + e)', 'echec(T("instanciation impossible : {0}", e))', "Sprache: Dateifehler")
# Zahlen mit Komma und "fps" statt "i/s".
ersetzen(spr, "  C.i18n = {\n", '  function zahl(s){ return courante === "de" ? String(s).replace(".", ",") : String(s); }\n  C.i18n = {\n    zahl: zahl,\n', "Sprache: Komma")
ersetzen("web/js/01-pure.js", '" i/s"', '" fps"', "Sprache: fps")
ersetzen("web/js/30-input.js", 'return (v / 10).toFixed(1) + "×";', 'return C.i18n.zahl((v / 10).toFixed(1)) + "×";', "Komma: Maus")
ersetzen("web/js/50-stats.js", "(dec ? v.toFixed(dec) : String(Math.round(v)))", "(dec ? C.i18n.zahl(v.toFixed(dec)) : String(Math.round(v)))", "Komma: Statistik")
ersetzen(datei, "    return (n/Math.pow(1024,i)).toFixed(i ? 1 : 0) + ",
         '    var z = (n/Math.pow(1024,i)).toFixed(i ? 1 : 0);\n    return (window.__rdLangue === "de" ? z.replace(".", ",") : z) + ', "Komma: Dateigrößen")
ersetzen(sitz, 'codec {2}", ips.toFixed(1), S.bitrate', 'codec {2}", LANGUE === "de" ? ips.toFixed(1).replace(".", ",") : ips.toFixed(1), S.bitrate', "Komma: Messfeld")
# Bildschirmtastatur: deutsche Belegung, auch mit Umschalt.
ersetzen(tasten, "    qwerty: [FONCTION, CHIFFRES,",
         '    qwertz: [FONCTION, lettres("1234567890ß").concat([["⌫", "k", "Backspace", 1.6]]),\n'
         '             [["Tab", "k", "Tab", 1.4]].concat(lettres("qwertzuiopü+"), [["Entf", "k", "Delete", 1.5]]),\n'
         '             lettres("asdfghjklöä#").concat([["↵", "k", "Return", 1.6]]),\n'
         '             [["kb.maj", "m", "shift", 1.6]].concat(lettres("<yxcvbnm,.-")),\n'
         '             MODS.concat([["kb.espace", "k", "Space", 5]], FLECHES)],\n'
         "    qwerty: [FONCTION, CHIFFRES,", "Tastatur: deutsche Belegung")
ersetzen(tasten, '  var panneau = null, armes = {',
         """  var OBEN = { "1": "!", "2": '"', "3": "§", "4": "$", "5": "%", "6": "&", "7": "/", "8": "(", "9": ")", "0": "=", "ß": "?",\n"""
         """               "+": "*", "#": "'", "<": ">", ",": ";", ".": ":", "-": "_" };\n"""
         '  function gross(z){ return C.i18n.langue() === "de" && OBEN[z] || z.toUpperCase(); }\n'
         '  var panneau = null, armes = {', "Tastatur: Umschalt")
ersetzen(tasten, "armes.shift ? valeur.toUpperCase() : valeur", "armes.shift ? gross(valeur) : valeur", "Tastatur: große Zeichen")
ersetzen(tasten, 'C.i18n.langue() === "fr" ? "azerty" : "qwerty"', 'C.i18n.langue() === "de" ? "qwertz" : "qwerty"', "Tastatur: Auswahl")
# Eigene Tastenkürzel auch mit deutschen Namen (strg+alt+entf).
kuerzel = "web/js/03-pure-input.js"
ersetzen(kuerzel, 'var ALIAS = { ctrl: "ctrl",', 'var ALIAS = { strg: "ctrl", umschalt: "shift", ctrl: "ctrl",', "Kürzel: Strg und Umschalt")
ersetzen(kuerzel, 'var NOMS = { enter: "Return",', 'var NOMS = { entf: "Delete", einfg: "Insert", pos1: "Home", ende: "End", druck: "Snapshot", leertaste: "Space", eingabe: "Return",\n'
         '               enter: "Return",', "Kürzel: deutsche Tastennamen")
ersetzen(kuerzel, 'if (c.ctrl) p.push("Ctrl"); if (c.alt) p.push("Alt"); if (c.shift) p.push("Maj");',
         'var de = window.RDConsole.i18n.langue() === "de";\n'
         '    if (c.ctrl) p.push(de ? "Strg" : "Ctrl"); if (c.alt) p.push("Alt"); if (c.shift) p.push(de ? "Umschalt" : "Shift");', "Kürzel: Anzeige")
ersetzen(kuerzel, 'c.name.length === 1 ? c.name.toUpperCase() : c.name);',
         'c.name.length === 1 ? c.name.toUpperCase() :\n'
         '           de && { Delete: "Entf", Escape: "Esc", Insert: "Einfg", Home: "Pos1", End: "Ende", Snapshot: "Druck", Space: "Leertaste", Return: "Eingabe",\n'
         '                   PageUp: "Bild auf", PageDown: "Bild ab", UpArrow: "↑", DownArrow: "↓", LeftArrow: "←", RightArrow: "→", Backspace: "Rücktaste", Apps: "Menü" }[c.name] || c.name);', "Kürzel: Tastennamen anzeigen")
# Diagnose zum Kopieren und der Kopf des Protokolls. Die Meldungen darunter stammen aus dem Original.
p = pathlib.Path(hilfe)
s = p.read_text(encoding="utf-8")
for alt, neu in (
    ('"Client web : console "', 'w("Webclient: ", "Web client: ")'), ('", langue "', 'w(", Sprache ", ", language ")'),
    ('", theme "', 'w(", Farbgebung ", ", theme ")'), ('"Navigateur : "', '"Browser: "'), ('"Page : "', 'w("Seite: ", "Page: ")'),
    ('", ecran "', 'w(", Fenster ", ", window ")'), ('"Poste : "', 'w("Rechner: ", "Machine: ")'),
    ('"Liaison : relais"', 'w("Verbindung: Relay", "Link: relay")'), ('", chiffre"', 'w(", verschlüsselt", ", encrypted")'),
    ('", NON chiffre"', 'w(", NICHT verschlüsselt", ", NOT encrypted")'), ('", ecrans "', 'w(", Bildschirme ", ", displays ")'),
    ('" (courant "', 'w(" (aktuell ", " (current ")'), ('"Video : "', '"Video: "'), ('|| "logiciel")', '|| "Software")'),
    ('", debit cible "', 'w(", Ziel-Bitrate ", ", target bitrate ")'), ('"Aller-retour ms p50/p95/p99 : "', 'w("Umlaufzeit ms p50/p95/p99: ", "Round trip ms p50/p95/p99: ")'),
    ('"Decodage ms p50/p95/p99 : "', 'w("Dekodierung ms p50/p95/p99: ", "Decode ms p50/p95/p99: ")'),
    ('"=== Diagnostic RustDesk Web ==="', 'w("=== Diagnose RustDesk Web ===", "=== RustDesk Web diagnostics ===")'),
    ('"=== Journal (" + tampon.length + " lignes) ==="', 'w("=== Protokoll (", "=== Log (") + tampon.length + w(" Zeilen) ===", " lines) ===")'),
    ('"rustdesk-web-journal-"', '"rustdesk-web-log-"'),
    ("  function lignesEtat(){\n", '  function w(de, en){ return C.i18n.langue() === "de" ? de : en; }\n  function lignesEtat(){\n')):
    if s.count(alt) != 1:
        sys.exit(f"Anpassung „Sprache: Diagnose“: {alt} nicht gefunden, der Quellcode hat sich geändert.")
    s = s.replace(alt, neu)
p.write_text(s, encoding="utf-8")
print("  Anpassung eingesetzt: Sprache: Diagnose")
# Hilfe > Info: der Quellcode dieser Fassung (AGPL-3.0, Abschnitt 13) liegt in diesem Repository.
ersetzen(hilfe, 'var DEPOT = "https://github.com/elzuzu/rustdesk-web-selfhosted";', 'var DEPOT = "https://github.com/fardem/rustdesk-web";', "Quellcode: Adresse")
ersetzen(hilfe, '"github.com/elzuzu/rustdesk-web-selfhosted"', '"github.com/fardem/rustdesk-web"', "Quellcode: Anzeige")
