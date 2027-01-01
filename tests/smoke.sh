#!/usr/bin/env bash
# Starts the compose file with a given image and checks the real containers.
# Usage: tests/smoke.sh IMAGE
set -euo pipefail
IMAGE=$1
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DIR=$(mktemp -d); cd "$DIR"
sed -e "s|image: fardem/rustdesk-web:.*|image: $IMAGE|" -e 's|CHANGE_ME|test-pa$$word|' "$ROOT/docker-compose.example.yml" > docker-compose.yml
aufraeumen() { rc=$?; [ $rc = 0 ] || docker compose logs --tail 40; docker compose down -v >/dev/null 2>&1; [ -z "${NETZ:-}" ] || docker network rm npm_external-net >/dev/null; exit $rc; }
trap aufraeumen EXIT
URL=http://127.0.0.1:8080
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
expect() { [ "$2" = "$3" ] && echo "ok    $1" || { echo "FAIL  $1: got '$2', expected '$3'"; exit 1; }; }

# The example joins the network of a proxy, and this is the variant with an open port
docker network inspect npm_external-net >/dev/null 2>&1 || { docker network create npm_external-net >/dev/null; NETZ=1; }
sed -i -E 's/^    # (ports:)$/    \1/; s/^    # (  - "8080:80")$/    \1/' docker-compose.yml

# The compact example in the guides has to be the same setup as the example file
mkdir guide
for f in README.md README.de.md DOCKERHUB.md; do
  awk '/^## docker-compose.yml/ {a=1} a && /^```$/ {exit} a && b {print} a && /^```yaml/ {b=1}' "$ROOT/$f" > guide/docker-compose.yml
  cp "$ROOT/docker-compose.example.yml" guide/example.yml
  [ "$(cd guide && docker compose config)" = "$(cd guide && docker compose -f example.yml config)" ] \
    && echo "ok    compose example in $f" || { echo "FAIL  compose example in $f differs from docker-compose.example.yml"; exit 1; }
done

docker compose up -d hbbs
for _ in $(seq 30); do sudo test -s hbbs/id_ed25519.pub && break; sleep 1; done
docker compose up -d --pull never
for _ in $(seq 30); do [ "$(status $URL/healthz)" = 204 ] && break; sleep 1; done
sleep 2
A=(-u 'admin:test-pa$word')
expect "health"                    "$(status $URL/healthz)" 204
expect "page without login"        "$(status $URL/)" 401
expect "wrong password"            "$(status -u admin:nope $URL/)" 401
expect "page with login"           "$(status "${A[@]}" $URL/)" 200
expect "console script"            "$(status "${A[@]}" $URL/rd-console.js)" 200
expect "list without login"        "$(status $URL/api/devices)" 401
expect "add a machine"             "$(status "${A[@]}" -H 'X-RD: 1' -H 'Content-Type: application/json' -d '{"id":"123456789","nom":"Test"}' $URL/api/devices)" 201
expect "list has the machine"      "$(curl -s "${A[@]}" $URL/api/devices | grep -c 123456789)" 1
KEY=$(sudo cat hbbs/id_ed25519.pub)
expect "server key in the page"    "$(curl -s "${A[@]}" $URL/ | grep -m1 -cF "$KEY")" 1
expect "reachable by name for the proxy" "$(docker run --rm --network npm_external-net --entrypoint wget "$IMAGE" -qSO- http://rustdesk-web/healthz 2>&1 | grep -c '204 No Content')" 1
for p in id relay; do
  expect "websocket /ws/$p" "$(status "${A[@]}" --max-time 3 --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' $URL/ws/$p || true)" 101
done
expect "licence texts in the image" "$(docker exec rustdesk-web ls /usr/share/licenses/rustdesk-web | wc -l)" 3
docker compose up -d --force-recreate --pull never rustdesk-web
for _ in $(seq 30); do [ "$(status $URL/healthz)" = 204 ] && break; sleep 1; done; sleep 2
expect "list survives an update"   "$(curl -s "${A[@]}" $URL/api/devices | grep -c 123456789)" 1
expect "placeholder password refused" "$(docker run --rm -e WEB_DOMAIN=x -e RUSTDESK_KEY="$KEY" -e WEB_PASSWORD=CHANGE_ME "$IMAGE" 2>&1 | grep -c 'Set WEB_PASSWORD')" 1
echo "all checks passed"
