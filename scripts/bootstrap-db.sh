#!/usr/bin/env bash
# First-time setup, run on the k3s node. Creates the MongoDB user "links" (readWrite on
# the database "interesting-links" only, user stored in "admin") in the shared MongoDB
# (default/mongodb) and writes secrets/links.env with the connection string, the sign-in
# password and the cookie-signing secret.
# Does nothing when secrets/links.env already exists. Prints no secrets: read the sign-in
# password (LINKS_PASSWORD) from secrets/links.env afterwards.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
ENV_FILE=secrets/links.env
[[ -f "$ENV_FILE" ]] && { echo "bootstrap: $ENV_FILE exists, nothing to do" >&2; exit 0; }
KUBECTL="${KUBECTL:-kubectl}"
db_pw="$(openssl rand -hex 24)"
jwt_secret="$(openssl rand -hex 32)"
# Easy to type on a phone: 12 lowercase letters and digits in three groups, without the
# look-alikes (l/1, o/0). About 59 bits, and the server limits wrong guesses.
raw="$(set +o pipefail; LC_ALL=C tr -dc 'abcdefghjkmnpqrstuvwxyz23456789' </dev/urandom | head -c 12)"
[[ ${#raw} -eq 12 ]] || { echo "bootstrap: could not generate a password" >&2; exit 1; }
app_pw="${raw:0:4}-${raw:4:4}-${raw:8:4}"
# mongosh runs inside the MongoDB pod with the root credentials that are already in that
# pod's environment; they never leave it. The script arrives on stdin, so the new
# password is not on any command line.
printf '%s\n' \
  'const admin = db.getSiblingDB("admin");' \
  "const pwd = \"${db_pw}\";" \
  'const roles = [{ role: "readWrite", db: "interesting-links" }];' \
  'if (admin.getUser("links")) { admin.updateUser("links", { pwd, roles }); } else { admin.createUser({ user: "links", pwd, roles }); }' \
  | $KUBECTL -n "${MONGO_NS:-default}" exec -i "${MONGO_TARGET:-deploy/mongodb}" -- sh -c \
    'exec mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
  >/dev/null
umask 077
mkdir -p secrets
printf 'MONGODB_URI=mongodb://links:%s@mongodb.default.svc.cluster.local:27017/interesting-links?authSource=admin\nLINKS_PASSWORD=%s\nJWT_SECRET=%s\n' \
  "$db_pw" "$app_pw" "$jwt_secret" > "$ENV_FILE"
echo "bootstrap: MongoDB user ready, wrote $ENV_FILE (the sign-in password is LINKS_PASSWORD in that file)"
