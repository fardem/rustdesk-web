# Third-party software

The files of this repository are under the [MIT licence](LICENSE), except for the texts in `rustdesk-web/licenses/`, which are also in the image under `/usr/share/licenses/rustdesk-web/`.
This is an independent project. It is not affiliated with RustDesk or Purslane Ltd.

The Docker image also contains:

| Part | Licence | Source |
|---|---|---|
| Web client `rustdesk-web-selfhosted` | MIT, © 2026 elzuzu ([text](rustdesk-web/licenses/MIT-rustdesk-web-selfhosted.txt)) | <https://github.com/elzuzu/rustdesk-web-selfhosted>, commit in `rustdesk-web/Dockerfile` |
| Compiled connection layer of the RustDesk web client V1 (`js/dist/`) | AGPL-3.0 ([text](rustdesk-web/licenses/AGPL-3.0.txt)) | <https://github.com/rustdesk/rustdesk>; origin of the compiled files and their checksum: `scripts/extract-assets.sh` and `assets/SHA256SUMS` in `rustdesk-web-selfhosted` |
| ogv.js 1.8.6 with its codecs | licence files in `ogvjs-1.8.6/` inside the image | <https://github.com/bvibber/ogv.js> |
| yuv-canvas 1.2.6 | MIT, © 2014-2016 Brion Vibber, text at the top of the file | <https://github.com/bvibber/yuv-canvas> |
| nginx, Alpine Linux, Python, OpenSSL | their own licences | <https://hub.docker.com/_/nginx> |

What the browser runs is a work derived from the RustDesk client and as a whole under **AGPL-3.0**. All changes to it are in
this repository (`rustdesk-web/anpassung/`) and in `scripts/patch-assets.sh` of `rustdesk-web-selfhosted`. If you run a
changed version for others over a network, section 13 of the AGPL asks you to offer them its source. The page links to this
repository under *Help*.

The compose file downloads `rustdesk/rustdesk-server` (AGPL-3.0) from Docker Hub. It is not part of this image.
