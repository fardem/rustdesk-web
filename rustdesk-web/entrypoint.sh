#!/bin/sh
# Runs on every container start, before nginx. Fills domain, server key and login into the templates.
set -eu
T=/opt/rustdesk-web
KEY_FILE=/run/rustdesk/id_ed25519.pub
HBBS_HOST=${HBBS_HOST:-hbbs}
HBBR_HOST=${HBBR_HOST:-hbbr}

fail() { echo "rustdesk-web ERROR: $*" >&2; exit 1; }
# check NAME VALUE PATTERN: these values end up in configuration files
check() { [ "$(printf '%s\n' "$2" | wc -l)" = 1 ] && printf '%s\n' "$2" | grep -Eq "^$3\$" || fail "$1 is not valid: '$2'"; }

[ -n "${WEB_DOMAIN:-}" ] || fail "WEB_DOMAIN is missing in the compose file."
check WEB_DOMAIN "$WEB_DOMAIN" '[A-Za-z0-9.:-]+'
check HBBS_HOST "$HBBS_HOST" '[A-Za-z0-9._-]+'
check HBBR_HOST "$HBBR_HOST" '[A-Za-z0-9._-]+'
check DEFAULT_PEER_ID "${DEFAULT_PEER_ID:-}" '[A-Za-z0-9_-]*'
check WEB_USER "${WEB_USER:-admin}" '[^:[:space:]]+'

if [ -n "${RUSTDESK_KEY:-}" ]; then
  KEY=$RUSTDESK_KEY
elif [ -f "$KEY_FILE" ]; then
  KEY=$(tr -d '[:space:]' < "$KEY_FILE")
elif [ -d "$KEY_FILE" ]; then
  fail "id_ed25519.pub did not exist yet, so Docker created a directory with that name. Run: docker compose down; rmdir hbbs/id_ed25519.pub; docker compose up -d hbbs; wait a few seconds; docker compose up -d"
else
  fail "No server key. Mount ./hbbs/id_ed25519.pub to $KEY_FILE or set RUSTDESK_KEY."
fi
echo "$KEY" | grep -Eq '^[A-Za-z0-9+/]{43}=$' || fail "The server key is not a valid RustDesk public key."
case "${WEB_PASSWORD:-}" in
  ""|CHANGE_ME|HIER_PASSWORT) fail "Set WEB_PASSWORD in the compose file." ;;
esac

# Login of the web page: only the hash reaches nginx
HASH=$(printf '%s' "$WEB_PASSWORD" | openssl passwd -6 -stdin)
printf '%s:%s\n' "${WEB_USER:-admin}" "$HASH" > /etc/nginx/.htpasswd
chown root:nginx /etc/nginx/.htpasswd
chmod 640 /etc/nginx/.htpasswd

# New session token on every start: browsers have to log in again once
TOKEN=$(openssl rand -hex 32)

sed -e "s|__RD_DOMAIN__|$WEB_DOMAIN|g" \
    -e "s|__RD_PUBLIC_KEY__|$KEY|g" \
    -e "s|__RD_DEFAULT_PEER_ID__|${DEFAULT_PEER_ID:-}|g" \
    "$T/index.html.template" > /usr/share/nginx/html/index.html

# Changes to the nginx template:
# - hbbs and hbbr are two containers and are resolved on every request,
#   so restarting them does not break the web client
# - private networks may report the real visitor IP (reverse proxy)
# - log to stdout only (docker logs rustdesk-web)
sed -e "s|__RD_SESSION_TOKEN__|$TOKEN|g" \
    -e "s|proxy_pass http://__RD_BACKEND_HOST__:21118;|set \$rd_id http://$HBBS_HOST:21118; proxy_pass \$rd_id;|" \
    -e "s|proxy_pass http://__RD_BACKEND_HOST__:21119;|set \$rd_relay http://$HBBR_HOST:21119; proxy_pass \$rd_relay;|" \
    -e 's|^    server_name _;|    server_name _;\n    resolver 127.0.0.11 valid=10s ipv6=off;|' \
    -e 's|set_real_ip_from 172.18.0.0/16;|set_real_ip_from 172.16.0.0/12;\n    set_real_ip_from 192.168.0.0/16;\n    set_real_ip_from 10.0.0.0/8;|' \
    -e 's|set $rd_fleet http://fleet:8000;|set $rd_fleet http://127.0.0.1:8000; access_log off;|' \
    -e '/access_log \/var\/log\/nginx\/access.log/d' \
    "$T/nginx.conf.template" > /etc/nginx/conf.d/default.conf

if grep -q '__RD_' /etc/nginx/conf.d/default.conf /usr/share/nginx/html/index.html; then
  fail "A placeholder was left in the configuration."
fi
grep -q 'rd_fleet http://127.0.0.1:8000' /etc/nginx/conf.d/default.conf || fail "The machine list could not be wired in."

# Machine list of the start page. Listens inside this container only, nginx asks for the web password first.
# Asks hbbs (port 21115) which machines are online. Stored in /data, never with passwords.
mkdir -p /data
mountpoint -q /data || echo "rustdesk-web NOTE: no volume on /data, the machine list is lost when the container is recreated."
chown -R nginx:nginx /data
env -u WEB_PASSWORD FLEET_BIND=127.0.0.1 FLEET_PORT=8000 FLEET_DB=/data/rechner.db RD_BACKEND_HOST="$HBBS_HOST" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
  su -s /bin/sh nginx -c 'while :; do python3 -I /opt/rustdesk-web/rechnerliste.py; sleep 3; done' </dev/null &

echo "rustdesk-web: ready for $WEB_DOMAIN"
