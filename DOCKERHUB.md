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

## Quick start

The example file starts hbbs, hbbr and the web client:

```bash
mkdir rustdesk && cd rustdesk
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/fardem/rustdesk-web/main/docker-compose.example.yml
```

Set `WEB_DOMAIN` and `WEB_PASSWORD` in it, then start hbbs (it creates the server key) and a few seconds later the rest:

```bash
docker compose up -d hbbs
docker compose up -d
```

Port forwarding, reverse proxy (HTTPS is required) and all settings: see the
[README](https://github.com/fardem/rustdesk-web#installation).

## Licence

MIT, with compiled parts of RustDesk under AGPL-3.0:
[third-party notices](https://github.com/fardem/rustdesk-web/blob/main/THIRD-PARTY-NOTICES.md).
