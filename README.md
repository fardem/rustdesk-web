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

## Requirements

- A Docker host with the Compose plugin, `amd64` or `arm64`
- A domain that points to your network, for example `rustdesk.example.com`
- A reverse proxy with a certificate, such as Nginx Proxy Manager, NPMplus, Traefik or Caddy. **HTTPS is required:** without
  it browsers block the video decoders.
- The RustDesk app on every computer you want to reach

## Installation

1. Download the example file:

   ```bash
   mkdir rustdesk && cd rustdesk
   curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
   ```

2. Set `WEB_DOMAIN` and `WEB_PASSWORD` in `docker-compose.yml`.

3. Start hbbs first. It creates the server key that the web client needs:

   ```bash
   docker compose up -d hbbs
   ```

   A few seconds later start the rest:

   ```bash
   docker compose up -d
   ```

4. Forward these ports in your router to the Docker host: `21115/tcp`, `21116/tcp`, `21116/udp`, `21117/tcp`.
   Do **not** forward 8080, 21118 or 21119.

5. Set up the [reverse proxy](#reverse-proxy).

6. In the RustDesk app on your computers, open *Settings → Network → ID/Relay server*. Enter your domain as *ID server* and
   the content of `hbbs/id_ed25519.pub` as *Key*. Use the domain at home as well, not the local IP address, because the
   address is also passed on for the relay. Set a permanent password under *Security*.

7. Open `https://rustdesk.example.com`, log in with `WEB_USER` and `WEB_PASSWORD`, and enter the ID of the computer.

**Keep `hbbs/` safe and back it up.** It holds the private server key. Without it all clients need a new key.

## Reverse proxy

The proxy has to pass on **WebSockets** and the header `X-Real-IP`. The proxies below do the latter by themselves.

| Where the proxy runs | Forward to |
|---|---|
| anywhere in your network | `http://<docker-host>:8080` |
| in Docker on the same host, in a shared network | `http://rustdesk-web:80` (the lines are prepared as comments in the compose file) |

**Nginx Proxy Manager, NPMplus:** new *Proxy Host* with your domain, scheme `http`, and the target from the table. Turn on
*Websockets Support*, choose a certificate under *SSL* and turn on *Force SSL*.

**Traefik:** put `rustdesk-web` into the network of Traefik and add labels. The names `websecure` and `letsencrypt` depend on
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
	reverse_proxy <docker-host>:8080 {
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
| Connection only inside your own network | Port forwarding of 21115 to 21117, and the domain as ID server on all computers |

## Building it yourself

```bash
git clone https://github.com/fardem/rustdesk-web && cd rustdesk-web
docker build -t rustdesk-web:test rustdesk-web
tests/smoke.sh rustdesk-web:test
```

The build takes `rustdesk-web-selfhosted` at a fixed commit and applies the changes from `rustdesk-web/anpassung/`. If a
passage has changed there, the build stops instead of producing a half-changed page.

## Licence

The files here are under the [MIT licence](LICENSE). The finished web client contains compiled parts of RustDesk under
AGPL-3.0, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
