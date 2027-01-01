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

## Die drei Container

| Container | Image | Aufgabe |
|---|---|---|
| `hbbs` | `rustdesk/rustdesk-server` | ID-Server. Hier meldet sich jeder Rechner, und hier beginnt jede Verbindung. Er erzeugt den Server-Schlüssel. |
| `hbbr` | `rustdesk/rustdesk-server` | Relay. Leitet Bild, Ton und Eingaben weiter, wenn sich zwei Seiten nicht direkt erreichen. Der Browser nutzt es immer. |
| `rustdesk-web` | `fardem/rustdesk-web` | Die Webseite mit Anmeldung und Rechnerliste. Spricht im Docker-Netz mit hbbs und hbbr. |

Alle drei gehören zusammen: Ohne `hbbs` wird kein Rechner gefunden, ohne `hbbr` bekommt der Browser kein Bild. `hbbs` und
`hbbr` teilen sich den Ordner `./hbbs`, weil beide denselben Schlüssel brauchen. Sie sind der offizielle, kostenlose
RustDesk-Server; nur der Webclient stammt aus diesem Projekt.

## docker-compose.yml

Der ganze Aufbau auf einen Blick. Zum Einrichten folge den Schritten darunter; die Datei, die dort geladen wird, ist dieselbe mit mehr Kommentaren.

```yaml
name: rustdesk
services:
  hbbs:
    container_name: rustdesk-signal-server
    image: rustdesk/rustdesk-server:1.1.16
    command: hbbs -k _
    ports:
      - "21115:21115"
      - "21116:21116"
      - "21116:21116/udp"
    volumes:
      - ./hbbs:/root
    networks: [npm-net]
    restart: unless-stopped

  hbbr:
    container_name: rustdesk-relay-server
    image: rustdesk/rustdesk-server:1.1.16
    command: hbbr -k _
    ports:
      - "21117:21117"
    volumes:
      - ./hbbs:/root          # derselbe Ordner wie hbbs: beide brauchen denselben Schlüssel
    networks: [npm-net]
    depends_on: [hbbs]
    restart: unless-stopped

  rustdesk-web:
    container_name: rustdesk-web
    image: fardem/rustdesk-web:0.1.0
    environment:
      - WEB_DOMAIN=rustdesk.example.com
      - WEB_USER=admin
      - WEB_PASSWORD=CHANGE_ME
      - DEFAULT_PEER_ID=
    volumes:
      - ./hbbs/id_ed25519.pub:/run/rustdesk/id_ed25519.pub:ro
      - ./web-data:/data      # Rechnerliste der Startseite
    networks: [npm-net]
    depends_on: [hbbs, hbbr]
    restart: unless-stopped

networks:
  npm-net:
    external: true
    name: npm_external-net   # Netz deines Proxys, siehe: docker network ls
```

## Voraussetzungen

- Ein Docker-Host mit Compose-Plugin, `amd64` oder `arm64`
- Eine Domain, die auf deine öffentliche IP-Adresse zeigt, zum Beispiel `rustdesk.example.com`
- Ein Router, in dem du Ports freigeben kannst. Ohne eigene öffentliche IPv4-Adresse (CGNAT, DS-Lite) geht die Freigabe nicht.
- Ein Reverse Proxy mit Zertifikat, etwa Nginx Proxy Manager. **HTTPS ist Pflicht:** Ohne HTTPS sperren Browser die
  Video-Decoder.
- Das RustDesk-Programm auf jedem Rechner, den du erreichen willst

## Installation

### 1. Dateien holen

Wähle einen der beiden Wege. Alles danach ist für beide gleich.

**Weg A: fertiges Image von Docker Hub** (empfohlen). Du brauchst nur die Compose-Datei:

```bash
mkdir rustdesk && cd rustdesk
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
```

**Weg B: Image aus GitHub bauen.** Die zweite Zeile legt deine eigene Compose-Datei an, die dritte stellt sie vom fertigen
Image auf Selbstbauen um:

```bash
git clone https://github.com/fardem/rustdesk-web.git rustdesk && cd rustdesk
cp docker-compose.example.yml docker-compose.yml
sed -i 's|image: fardem/rustdesk-web:.*|build: ./rustdesk-web|' docker-compose.yml
```

### 2. Domain, Passwort und Netz eintragen

In `docker-compose.yml` diese Zeilen bei `rustdesk-web` ändern:

```yaml
      - WEB_DOMAIN=rustdesk.example.com
      - WEB_USER=admin
      - WEB_PASSWORD=CHANGE_ME
```

Die Container kommen in das Docker-Netz deines Reverse Proxys, damit er den Webclient über den Namen erreicht. Sieh nach, wie
das Netz heißt, und trage den Namen am Ende der Datei ein:

```bash
docker network ls
```

```yaml
networks:
  npm-net:
    external: true
    name: npm_external-net
```

Läuft der Proxy auf einem anderen Rechner, lege das Netz einmal mit `docker network create npm_external-net` an und entferne
bei `rustdesk-web` das `# ` vor den beiden `ports`-Zeilen.

### 3. Container starten

Beim ersten Mal `hbbs` allein starten. Es erzeugt den Schlüssel, den der Webclient braucht:

```bash
docker compose up -d hbbs
```

Ein paar Sekunden später alle drei starten (bei Weg B wird dabei auch das Image gebaut):

```bash
docker compose up -d
docker compose ps
```

### 4. Ports freigeben

**An diesem Schritt scheitert es am häufigsten.** RustDesk läuft nicht über den Reverse Proxy. Die RustDesk-Programme sprechen
direkt mit `hbbs` und `hbbr`, deshalb müssen diese Ports im Router an den Docker-Host weitergeleitet und in dessen Firewall
offen sein:

| Port | Protokoll | Container | Wofür | Wenn er fehlt |
|---|---|---|---|---|
| 21115 | **TCP** | hbbs | Test der Netzart | Direkte Verbindungen scheitern |
| 21116 | **TCP** | hbbs | Verbindungsaufbau | Es kommt keine Verbindung zustande |
| 21116 | **UDP** | hbbs | Rechner melden ihre ID und dass sie online sind | Rechner bleiben offline |
| 21117 | **TCP** | hbbr | Relay | Keine Verbindung, wenn es direkt nicht geht |
| 443 | **TCP** | dein Reverse Proxy | Die Webseite | Die Seite ist nicht erreichbar |

- **21116 wird zweimal gebraucht, als TCP und als UDP.** Viele Router legen nur TCP an, dann fehlt eine zweite Regel für UDP.
- 8080, 21118 und 21119 **nicht** freigeben. Der Webclient nutzt sie nur intern.

### 5. Nginx Proxy Manager einrichten

Der Proxy ist nur für die Webseite zuständig. Lege einen neuen *Proxy Host* an:

| Reiter | Feld | Wert |
|---|---|---|
| Details | Domain Names | deine Domain aus `WEB_DOMAIN` |
| Details | Scheme | `http` |
| Details | Forward Hostname / IP | `rustdesk-web` (Proxy auf anderem Rechner: IP-Adresse des Docker-Hosts) |
| Details | Forward Port | `80` (Proxy auf anderem Rechner: `8080`) |
| Details | Websockets Support | **an**, sonst geht die Seite auf, aber keine Verbindung |
| SSL | SSL Certificate | neues anfordern oder vorhandenes wählen |
| SSL | Force SSL | **an** |

NPMplus geht genauso. Traefik und Caddy: siehe [andere Reverse Proxys](#andere-reverse-proxys).

### 6. Rechner verbinden

Den öffentlichen Schlüssel anzeigen:

```bash
cat hbbs/id_ed25519.pub
```

Im RustDesk-Programm auf jedem Rechner *Einstellungen → Netzwerk → ID/Relay-Server* öffnen:

- *ID-Server*: deine Domain
- *Key*: die Ausgabe des Befehls
- die anderen Felder leer lassen

Nimm auch zu Hause die Domain und nicht die lokale IP-Adresse, denn die Adresse wird auch für das Relay weitergegeben. Danach
unter *Sicherheit* ein permanentes Passwort setzen. Das Programm sollte jetzt *Bereit* anzeigen.

### 7. Seite öffnen

`https://rustdesk.example.com` öffnen, mit `WEB_USER` und `WEB_PASSWORD` anmelden und die ID des Rechners eingeben.

**Sichere den Ordner `hbbs/` und gib ihn nicht weiter.** Darin liegt der private Server-Schlüssel. Ohne ihn brauchen alle
Rechner einen neuen Key.

## Andere Reverse Proxys

Der Proxy muss **WebSockets** und den Header `X-Real-IP` durchreichen. Den Header setzen die Proxys unten von selbst.

| Wo der Proxy läuft | Ziel |
|---|---|
| in Docker auf demselben Host, im selben Netz | `http://rustdesk-web:80` |
| auf einem anderen Rechner | `http://<docker-host>:8080`, mit den `ports`-Zeilen in der Compose-Datei |

**Traefik:** das Netz von Traefik am Ende der Compose-Datei eintragen und Labels ergänzen. Die Namen `websecure` und `letsencrypt`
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
	reverse_proxy rustdesk-web:80 {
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

Wenn du das Image aus GitHub baust (Weg B):

```bash
git pull && docker compose up -d --build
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
| Ein Rechner bleibt offline | Port 21116 als **UDP**, Domain und Key im RustDesk-Programm |
| Verbindung nur im eigenen Netz | Freigabe aller Ports aus [Schritt 4](#4-ports-freigeben), und auf allen Rechnern die Domain als ID-Server |

## Eine Änderung testen

```bash
docker build -t rustdesk-web:test rustdesk-web
tests/smoke.sh rustdesk-web:test
```

Der Bau holt `rustdesk-web-selfhosted` in einem festen Stand und setzt die Änderungen aus `rustdesk-web/anpassung/` ein. Hat
sich dort eine Stelle geändert, bricht der Bau ab, statt eine halb geänderte Seite zu liefern.

## Lizenz

Die Dateien hier stehen unter der [MIT-Lizenz](LICENSE). Der fertige Webclient enthält kompilierte Teile von RustDesk unter
AGPL-3.0, siehe [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
