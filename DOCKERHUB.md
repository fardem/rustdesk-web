# RustDesk Web

Web client for the free [RustDesk](https://rustdesk.com) server: reach your computers from any browser, without RustDesk
Server Pro. Interface in English and German. Independent project, not affiliated with RustDesk or Purslane Ltd.

![Start page](https://raw.githubusercontent.com/fardem/rustdesk-web/main/docs/images/start.png)

Source, documentation (English, German) and changelog: <https://github.com/fardem/rustdesk-web>

## Tags

| Tag | Content |
|---|---|
| `MAJOR.MINOR.PATCH` | One release. Use this kind of tag in `docker-compose.yml`. |
| `MAJOR.MINOR` | The newest patch release of that version. |
| `latest` | The newest release. |

Images for `linux/amd64` and `linux/arm64`.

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

You only need the compose file. It starts all three containers:

```bash
mkdir rustdesk && cd rustdesk
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
```

To build the image from the source instead, see the [README on GitHub](https://github.com/fardem/rustdesk-web#installation).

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

A few seconds later start all three:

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

NPMplus works the same way. Traefik and Caddy: see [other reverse proxies](https://github.com/fardem/rustdesk-web#other-reverse-proxies).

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

All settings, updating and troubleshooting: [README on GitHub](https://github.com/fardem/rustdesk-web#settings).

## Licence

MIT, with compiled parts of RustDesk under AGPL-3.0:
[third-party notices](https://github.com/fardem/rustdesk-web/blob/main/THIRD-PARTY-NOTICES.md).
