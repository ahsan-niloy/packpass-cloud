#!/bin/sh
# Builds the API image, starts it and checks that it answers. Used by `npm run docker:check`
# and GitHub. Needs the test database: `npm run services`.
set -eu
cd "$(dirname "$0")/.."

image=packpass-api:check
if [ -z "${TEST_DATABASE_URL:-}" ] && [ -f .env ]; then
  TEST_DATABASE_URL=$(sed -n 's/^TEST_DATABASE_URL=//p' .env)
fi
: "${TEST_DATABASE_URL:?is missing. Copy .env.example to .env first.}"
# Inside a container, 127.0.0.1 is the container itself.
DATABASE_URL=$(printf '%s' "$TEST_DATABASE_URL" | sed 's/@127\.0\.0\.1:/@host.docker.internal:/')
export DATABASE_URL

# Lambda does not accept the extra build record that Docker adds by default.
docker build --provenance=false --platform linux/arm64 -f apps/api/Dockerfile -t "$image" .

container=$(docker run -d --platform linux/arm64 --read-only -p 127.0.0.1::3001 \
  --add-host host.docker.internal:host-gateway -e DATABASE_URL \
  -e APP_URL=http://localhost:5173 -e SMTP_URL=smtp://127.0.0.1:1025 -e MAIL_FROM=packpass@example.com "$image")
trap 'docker rm -f "$container" >/dev/null' EXIT
address=$(docker port "$container" 3001/tcp)

fail() {
  echo "FAILED: $1" >&2
  docker logs "$container" >&2
  exit 1
}

for path in /api/health /api/health/db; do
  curl -fsS --retry 15 --retry-delay 1 --retry-all-errors --max-time 10 "http://$address$path" ||
    fail "$path did not answer"
  echo "  $path"
done

[ "$(docker exec "$container" id -u)" != 0 ] || fail "the image runs as root"

docker stop -t 12 "$container" >/dev/null
[ "$(docker inspect -f '{{.State.ExitCode}}' "$container")" = 0 ] || fail "it did not stop cleanly"

echo "The API image works."
