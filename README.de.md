# RustDesk Web

[Changelog](CHANGELOG.md) · [Lizenz](LICENSE) · [English](README.md) · **Deutsch**

Erreiche deine Rechner aus jedem Browser, über deinen eigenen, kostenlosen [RustDesk](https://rustdesk.com)-Server. Eine
Compose-Datei startet die beiden RustDesk-Server und einen Webclient. RustDesk Server Pro ist nicht nötig, und die normalen
RustDesk-Programme nutzen denselben Server.

> Unabhängiges Projekt, nicht mit RustDesk oder Purslane Ltd. verbunden. Es baut auf
> [rustdesk-web-selfhosted](https://github.com/elzuzu/rustdesk-web-selfhosted) von elzuzu auf.

![Startseite mit vier Rechnern, zwei davon online](docs/images/start-de.png)

## Was es kann

- **Fernsteuerung im Browser:** Bild, Ton, Maus, Tastatur, Zwischenablage, mehrere Bildschirme und Dateiübertragung.
- **Startseite** mit Rechnerkarten, Favoriten, Adressbuch und Online-Anzeige. Die Liste liegt auf deinem Server und ist in
  jedem Browser gleich.
- **Bild nach Bedarf:** H.265, H.264, AV1 oder VP9, je nach Browser und Rechner, dazu ein Regler für die Bitrate von
  1 bis 30 Mbit/s.
- **Vollbild** mit einklappbarer Leiste, wie im Windows-Client.
- **Deutsch und Englisch.**

![Laufende Sitzung mit geöffnetem Menü „Aktionen“](docs/images/session-german.png)

## So hängt es zusammen

```mermaid
flowchart LR
  B[Browser] -- HTTPS 443 --> P[Reverse Proxy]
  P -- 80 --> W[rustdesk-web]
  W -- WebSocket 21118 --> S[hbbs: findet den Rechner]
  W -- WebSocket 21119 --> R[hbbr: Relay]
  C[RustDesk-Programm] -- 21115, 21116 --> S
  C -- 21117 --> R
  M[Dein Rechner] --> S
  M --> R
```

Der Browser geht immer über das Relay. Die RustDesk-Programme verbinden sich direkt, wenn das Netz es zulässt.

## Voraussetzungen

- Ein Docker-Host mit Compose-Plugin, `amd64` oder `arm64`
- Eine Domain, die auf dein Netz zeigt, zum Beispiel `rustdesk.example.com`
- Ein Reverse Proxy mit Zertifikat, etwa Nginx Proxy Manager, NPMplus, Traefik oder Caddy. **HTTPS ist Pflicht:** Ohne
  HTTPS sperren Browser die Video-Decoder.
- Das RustDesk-Programm auf jedem Rechner, den du erreichen willst

## Installation

1. Beispieldatei herunterladen:

   ```bash
   mkdir rustdesk && cd rustdesk
   curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
   ```

2. In `docker-compose.yml` `WEB_DOMAIN` und `WEB_PASSWORD` eintragen.

3. Zuerst hbbs starten. Es erzeugt den Server-Schlüssel, den der Webclient braucht:

   ```bash
   docker compose up -d hbbs
   ```

   Ein paar Sekunden später den Rest:

   ```bash
   docker compose up -d
   ```

4. Im Router diese Ports an den Docker-Host weiterleiten: `21115/tcp`, `21116/tcp`, `21116/udp`, `21117/tcp`.
   8080, 21118 und 21119 **nicht** weiterleiten.

5. Den [Reverse Proxy](#reverse-proxy) einrichten.

6. Im RustDesk-Programm auf deinen Rechnern *Einstellungen → Netzwerk → ID/Relay-Server* öffnen. Als *ID-Server* deine
   Domain eintragen, als *Key* den Inhalt von `hbbs/id_ed25519.pub`. Nimm auch zu Hause die Domain und nicht die lokale
   IP-Adresse, denn die Adresse wird auch für das Relay weitergegeben. Unter *Sicherheit* ein permanentes Passwort setzen.

7. `https://rustdesk.example.com` öffnen, mit `WEB_USER` und `WEB_PASSWORD` anmelden und die ID des Rechners eingeben.

**Sichere den Ordner `hbbs/` und gib ihn nicht weiter.** Darin liegt der private Server-Schlüssel. Ohne ihn brauchen alle
Clients einen neuen Key.

## Reverse Proxy

Der Proxy muss **WebSockets** und den Header `X-Real-IP` durchreichen. Den Header setzen die Proxys unten von selbst.

| Wo der Proxy läuft | Ziel |
|---|---|
| irgendwo im Netz | `http://<docker-host>:8080` |
| in Docker auf demselben Host, in einem gemeinsamen Netz | `http://rustdesk-web:80` (die Zeilen stehen als Kommentar in der Compose-Datei) |

**Nginx Proxy Manager, NPMplus:** neuer *Proxy Host* mit deiner Domain, Schema `http` und dem Ziel aus der Tabelle.
*Websockets Support* einschalten, unter *SSL* ein Zertifikat wählen und *Force SSL* einschalten.

**Traefik:** `rustdesk-web` in das Netz von Traefik aufnehmen und Labels ergänzen. Die Namen `websecure` und `letsencrypt`
hängen von deinem Traefik ab. Dieses Beispiel ist nicht getestet.

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.rustdesk.rule=Host(`rustdesk.example.com`)
      - traefik.http.routers.rustdesk.entrypoints=websecure
      - traefik.http.routers.rustdesk.tls.certresolver=letsencrypt
      - traefik.http.services.rustdesk.loadbalancer.server.port=80
```

**Caddy** (nicht getestet):

```
rustdesk.example.com {
	reverse_proxy <docker-host>:8080 {
		header_up X-Real-IP {remote_host}
	}
}
```

## Einstellungen

| Variable | Standard | Bedeutung |
|---|---|---|
| `WEB_DOMAIN` | Pflicht | Adresse der Webseite, ohne `https://` |
| `WEB_PASSWORD` | Pflicht | Passwort der Webseite. Ein `$` in der Compose-Datei als `$$` schreiben |
| `WEB_USER` | `admin` | Benutzername der Webseite |
| `DEFAULT_PEER_ID` | leer | RustDesk-ID, die auf der Startseite schon eingetragen ist |
| `RUSTDESK_KEY` | leer | Öffentlicher Server-Schlüssel als Text, falls du `id_ed25519.pub` nicht einbindest |
| `HBBS_HOST`, `HBBR_HOST` | `hbbs`, `hbbr` | Containernamen oder Adressen eines vorhandenen RustDesk-Servers |

| Ordner | Inhalt |
|---|---|
| `./hbbs` | Server-Schlüssel und Datenbank von RustDesk |
| `./web-data` | Rechnerliste der Startseite, ohne Passwörter |

## Aktualisieren

In `docker-compose.yml` bei `image:` die neue Version eintragen, dann:

```bash
docker compose pull && docker compose up -d
```

Nach einem Neustart des Webclients muss sich jeder Browser einmal neu anmelden.

## Sicherheit

- Die Anmeldung schützt die Webseite, das Passwort des entfernten Rechners kommt dazu. Nimm für beide lange Passwörter.
- *Passwörter auf diesem Gerät merken* speichert das Passwort des entfernten Rechners in diesem Browser. Auf fremden Rechnern
  ausschalten.
- `-k _` in der Compose-Datei lässt nur Clients mit deinem Key auf den Server.

## Wenn etwas nicht geht

| Was du siehst | Was du prüfst |
|---|---|
| `id_ed25519.pub did not exist yet` im Protokoll | Beim ersten Mal wurde alles auf einmal gestartet. Die Meldung in `docker logs rustdesk-web` nennt die Befehle. |
| Die Seite geht auf, aber keine Verbindung | *Websockets Support* im Proxy; ob das RustDesk-Programm auf dem Rechner *Bereit* anzeigt |
| Verbindung ohne Bild | Seite ohne HTTPS geöffnet, oder unter *Sitzung* einen anderen Codec wählen |
| Verbindung nur im eigenen Netz | Weiterleitung der Ports 21115 bis 21117, und auf allen Rechnern die Domain als ID-Server |

## Selbst bauen

```bash
git clone https://github.com/fardem/rustdesk-web && cd rustdesk-web
docker build -t rustdesk-web:test rustdesk-web
tests/smoke.sh rustdesk-web:test
```

Der Bau holt `rustdesk-web-selfhosted` in einem festen Stand und setzt die Änderungen aus `rustdesk-web/anpassung/` ein. Hat
sich dort eine Stelle geändert, bricht der Bau ab, statt eine halb geänderte Seite zu liefern.

## Lizenz

Die Dateien hier stehen unter der [MIT-Lizenz](LICENSE). Der fertige Webclient enthält kompilierte Teile von RustDesk unter
AGPL-3.0, siehe [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
