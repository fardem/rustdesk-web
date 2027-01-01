# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- The example compose file joins the network of the reverse proxy, which reaches the web client as `rustdesk-web:80`. Port
  8080 is only needed for a proxy on another machine.

## [0.1.0] – 2027-01-01

First public version. Compared with
[rustdesk-web-selfhosted](https://github.com/elzuzu/rustdesk-web-selfhosted) at commit `d7e714f`:

- One image and one compose file together with hbbs and hbbr, for any reverse proxy.
- Interface in English and German, German on-screen keyboard.
- Start page with machine cards, favorites, address book and online status, stored on the server.
- Switching the codec during a session no longer freezes the picture; codecs that are not possible are locked.
- Slider for the picture bitrate, 1 to 30 Mbit/s.
- Sound without clipping, volume up to 300 %.
- Full screen with a bar over the picture that folds away or can be pinned, as in the Windows client.
- No automatic reconnect after someone ends the session at the machine.
