# RustDesk Web

[Changelog](CHANGELOG.md) · [Licence](LICENSE) · **English** · [Deutsch](README.de.md)

Reach your computers from any browser with your own, free [RustDesk](https://rustdesk.com) server. One compose file starts
the two RustDesk servers and a web client. RustDesk Server Pro is not needed, and the normal RustDesk apps work with the same
server.

> Independent project, not affiliated with RustDesk or Purslane Ltd. It builds on
> [rustdesk-web-selfhosted](https://github.com/elzuzu/rustdesk-web-selfhosted) by elzuzu.

![Start page with four machines, two of them online](docs/images/start.png)

## What it does

- **Remote control in the browser:** picture, sound, mouse, keyboard, clipboard, several displays and file transfer.
- **Start page** with machine cards, favorites, address book and online status. The list is stored on your server and is the
  same in every browser.
- **Picture as you need it:** H.265, H.264, AV1 or VP9, depending on browser and machine, and a bitrate slider from
  1 to 30 Mbit/s.
- **Full screen** with a bar that folds away, as in the Windows client.
- **English and German.**

![Session in full screen with the settings open](docs/images/session-fullscreen.png)

## How it is connected

```mermaid
flowchart LR
  B[Browser] -- HTTPS 443 --> P[Reverse proxy]
  P -- 80 --> W[rustdesk-web]
  W -- WebSocket 21118 --> S[hbbs: finds the machine]
  W -- WebSocket 21119 --> R[hbbr: relay]
  C[RustDesk app] -- 21115, 21116 --> S
  C -- 21117 --> R
  M[Your computer] --> S
  M --> R
```

The browser always uses the relay. The RustDesk apps connect directly where the network allows it.

## The three containers

| Container | Image | Task |
|---|---|---|
| `hbbs` | `rustdesk/rustdesk-server` | ID server. Every computer reports here, and every connection starts here. It creates the server key. |
| `hbbr` | `rustdesk/rustdesk-server` | Relay. Passes on picture, sound and input when two sides cannot reach each other directly. The browser always uses it. |
| `rustdesk-web` | `fardem/rustdesk-web` | The web page with login and machine list. Talks to hbbs and hbbr inside the Docker network. |

All three belong together: without `hbbs` no computer is found, without `hbbr` the browser gets no picture. `hbbs` and `hbbr`
share the folder `./hbbs`, because both need the same key. They are the official, free RustDesk server; only the web client
comes from this project.

## docker-compose.yml

The whole setup at a glance. To install it, follow the steps below; the file they download is the same with more comments.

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
      - ./hbbs:/root          # same folder as hbbs: both need the same key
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
      - ./web-data:/data      # machine list of the start page
    networks: [npm-net]
    depends_on: [hbbs, hbbr]
    restart: unless-stopped

networks:
  npm-net:
    external: true
    name: npm_external-net   # network of your proxy, see: docker network ls
```

## Requirements

- A Docker host with the Compose plugin, `amd64` or `arm64`
- A domain that points to your public IP address, for example `rustdesk.example.com`
- A router in which you can forward ports. Without a public IPv4 address of your own (CGNAT, DS-Lite) forwarding does not work.
- A reverse proxy with a certificate, such as Nginx Proxy Manager. **HTTPS is required:** without it browsers block the
  video decoders.
- The RustDesk app on every computer you want to reach

## Installation

### 1. Get the files

Choose one of the two ways. Everything after this step is the same for both.

**Way A: ready-made image from Docker Hub** (recommended). You only need the compose file:

```bash
mkdir rustdesk && cd rustdesk
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
```

**Way B: build the image from GitHub.** The second line makes your own compose file, the third one switches it from the
ready-made image to building:

```bash
git clone https://github.com/fardem/rustdesk-web.git rustdesk && cd rustdesk
cp docker-compose.example.yml docker-compose.yml
sed -i 's|image: fardem/rustdesk-web:.*|build: ./rustdesk-web|' docker-compose.yml
```

### 2. Set domain, password and network

Open `docker-compose.yml` and change these lines at `rustdesk-web`:

```yaml
      - WEB_DOMAIN=rustdesk.example.com
      - WEB_USER=admin
      - WEB_PASSWORD=CHANGE_ME
```

The containers join the Docker network of your reverse proxy, so the proxy reaches the web client by its name. Look up the
name of that network and enter it at the end of the file:

```bash
docker network ls
```

```yaml
networks:
  npm-net:
    external: true
    name: npm_external-net
```

If the proxy runs on another machine, create the network once with `docker network create npm_external-net` and remove the
`# ` in front of the two `ports` lines at `rustdesk-web`.

### 3. Start the containers

The first time, start `hbbs` alone. It creates the key that the web client needs:

```bash
docker compose up -d hbbs
```

A few seconds later start all three (with way B this also builds the image):

```bash
docker compose up -d
docker compose ps
```

### 4. Forward the ports

**This is the step that most often goes wrong.** RustDesk does not run over the reverse proxy. The RustDesk apps talk to
`hbbs` and `hbbr` directly, so these ports have to be forwarded in the router to the Docker host, and be open in its firewall:

| Port | Protocol | Container | What it is for | If it is missing |
|---|---|---|---|---|
| 21115 | **TCP** | hbbs | Test of the network type | Direct connections fail |
| 21116 | **TCP** | hbbs | Setting up connections | No connection can be set up |
| 21116 | **UDP** | hbbs | Computers report their ID and that they are online | Computers stay offline |
| 21117 | **TCP** | hbbr | Relay | No connection when a direct one is not possible |
| 443 | **TCP** | your reverse proxy | The web page | The page cannot be reached |

- **21116 is needed twice, as TCP and as UDP.** Many routers create only TCP by default, so add a second rule for UDP.
- Do **not** forward 8080, 21118 and 21119. The web client uses them only internally.

### 5. Set up Nginx Proxy Manager

The proxy only handles the web page. Create a new *Proxy Host*:

| Tab | Field | Value |
|---|---|---|
| Details | Domain Names | your domain from `WEB_DOMAIN` |
| Details | Scheme | `http` |
| Details | Forward Hostname / IP | `rustdesk-web` (proxy on another machine: IP address of the Docker host) |
| Details | Forward Port | `80` (proxy on another machine: `8080`) |
| Details | Websockets Support | **on**, otherwise the page opens but no connection is made |
| SSL | SSL Certificate | request a new one or choose an existing one |
| SSL | Force SSL | **on** |

NPMplus works the same way. Traefik and Caddy: see [other reverse proxies](#other-reverse-proxies).

### 6. Connect your computers

Show the public key:

```bash
cat hbbs/id_ed25519.pub
```

In the RustDesk app on every computer, open *Settings → Network → ID/Relay server*:

- *ID server*: your domain
- *Key*: the output of the command above
- leave the other fields empty

Use the domain at home as well, not the local IP address, because the address is also passed on for the relay. Then set a
permanent password under *Security*. The app should now show *Ready*.

### 7. Open the page

Open `https://rustdesk.example.com`, log in with `WEB_USER` and `WEB_PASSWORD`, and enter the ID of the computer.

**Keep the folder `hbbs/` safe and back it up.** It holds the private server key. Without it all computers need a new key.

## Other reverse proxies

The proxy has to pass on **WebSockets** and the header `X-Real-IP`. The proxies below do the latter by themselves.

| Where the proxy runs | Forward to |
|---|---|
| in Docker on the same host, in the same network | `http://rustdesk-web:80` |
| on another machine | `http://<docker-host>:8080`, with the `ports` lines in the compose file |

**Traefik:** enter the network of Traefik at the end of the compose file and add labels. The names `websecure` and `letsencrypt` depend on
your Traefik. This example has not been tested.

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.rustdesk.rule=Host(`rustdesk.example.com`)
      - traefik.http.routers.rustdesk.entrypoints=websecure
      - traefik.http.routers.rustdesk.tls.certresolver=letsencrypt
      - traefik.http.services.rustdesk.loadbalancer.server.port=80
```

**Caddy** (not tested):

```
rustdesk.example.com {
	reverse_proxy rustdesk-web:80 {
		header_up X-Real-IP {remote_host}
	}
}
```

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `WEB_DOMAIN` | required | Address of the web page, without `https://` |
| `WEB_PASSWORD` | required | Password of the web page. Write a `$` as `$$` in the compose file |
| `WEB_USER` | `admin` | User name of the web page |
| `DEFAULT_PEER_ID` | empty | RustDesk ID that is filled in on the start page |
| `RUSTDESK_KEY` | empty | Public server key as text, if you do not mount `id_ed25519.pub` |
| `HBBS_HOST`, `HBBR_HOST` | `hbbs`, `hbbr` | Container names or addresses of an existing RustDesk server |

| Folder | Content |
|---|---|
| `./hbbs` | Server key and database of RustDesk |
| `./web-data` | Machine list of the start page, without passwords |

## Updating

Set the new version at `image:` in `docker-compose.yml`, then:

```bash
docker compose pull && docker compose up -d
```

If you build the image from GitHub (way B):

```bash
git pull && docker compose up -d --build
```

After a restart of the web client every browser has to log in once more.

## Security

- The web login protects the page, and the password of the remote computer comes on top. Choose long passwords for both.
- *Remember passwords on this device* stores the password of the remote computer in this browser. Leave it off on computers
  that are not yours.
- `-k _` in the compose file lets only clients with your key use the server.

## When something does not work

| What you see | What to check |
|---|---|
| `id_ed25519.pub did not exist yet` in the log | Everything was started at once the first time. The message in `docker logs rustdesk-web` lists the commands. |
| The page opens, but no connection | *Websockets Support* in the proxy; whether the RustDesk app on the computer shows *Ready* |
| Connection without a picture | Page opened without HTTPS, or another codec under *Session* |
| A computer stays offline | Port 21116 as **UDP**, domain and key in the RustDesk app |
| Connection only inside your own network | Forwarding of all ports from [step 4](#4-forward-the-ports), and the domain as ID server on all computers |

## Testing a change

```bash
docker build -t rustdesk-web:test rustdesk-web
tests/smoke.sh rustdesk-web:test
```

The build takes `rustdesk-web-selfhosted` at a fixed commit and applies the changes from `rustdesk-web/anpassung/`. If a
passage has changed there, the build stops instead of producing a half-changed page.

## Licence

The files here are under the [MIT licence](LICENSE). The finished web client contains compiled parts of RustDesk under
AGPL-3.0, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
