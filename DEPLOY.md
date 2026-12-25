# Deploying to the home server (k3s)

Target: `https://links.dayshmookh.work`, namespace `links`, one container that serves the
API and the built SPA, data in the cluster's shared MongoDB. The Vercel setup
(`vercel.json`, `api/`) is untouched and still works.

```
Dockerfile              multi-stage build: frontend (quasar) + backend (tsc) -> node:22-alpine
k8s/                    namespace, deployment + service, ingress (traefik), kustomization
scripts/deploy.sh       build, push to localhost:30500, create Secret, apply, wait for rollout
secrets/links.env       real secrets, gitignored (copy from secrets/links.env.example)
```

## 1. GitHub OAuth app

GitHub > Settings > Developer settings > OAuth Apps > New OAuth App
(<https://github.com/settings/developers>). Use a separate app from the Vercel one: an
OAuth app has exactly one callback URL.

| Field | Value |
| --- | --- |
| Application name | anything, e.g. `Krushn's Links (home)` |
| Homepage URL | `https://links.dayshmookh.work` |
| Authorization callback URL | `https://links.dayshmookh.work/api/auth/github/callback` |
| Enable Device Flow | off |

Then "Generate a new client secret". The client ID and the secret go in
`secrets/links.env`. The app only requests the `read:user` scope.

## 2. MongoDB user

Create a user that can only touch this app's database. Run in `mongosh` as the MongoDB
admin (replace the placeholders; nothing here has been run for you):

```js
// mongosh "mongodb://<ADMIN_USER>:<ADMIN_PASSWORD>@mongodb.default.svc.cluster.local:27017/admin"
// from outside the cluster: kubectl -n default port-forward svc/mongodb 27017:27017
// and use 127.0.0.1 as the host.
use admin
db.createUser({
  user: "<LINKS_DB_USER>",            // e.g. "links"
  pwd: "<LINKS_DB_PASSWORD>",         // e.g. from: openssl rand -hex 24
  roles: [{ role: "readWrite", db: "interesting-links" }]
})
```

The user lives in `admin`, hence `authSource=admin` in the URI. A hex password needs no
URL-encoding. On first start the app creates its indexes and, if the `topics` collection
is empty, seeds five default topics.

## 3. secrets/links.env

```sh
cp secrets/links.env.example secrets/links.env
chmod 600 secrets/links.env
```

Every key (all four are required; `scripts/deploy.sh` refuses to run if one is missing or
still a placeholder):

| Key | Value |
| --- | --- |
| `MONGODB_URI` | `mongodb://<LINKS_DB_USER>:<LINKS_DB_PASSWORD>@mongodb.default.svc.cluster.local:27017/interesting-links?authSource=admin` |
| `GITHUB_CLIENT_ID` | client ID of the OAuth app from step 1 |
| `GITHUB_CLIENT_SECRET` | client secret of the OAuth app from step 1 |
| `JWT_SECRET` | signs the login cookie: `openssl rand -base64 48`. The server refuses to start in production without it (or with the dev default). Changing it logs everyone out. |

Non-secret settings are in `k8s/app.yaml`: `NODE_ENV=production`, `PORT=4000`,
`HOST=0.0.0.0`, `MONGODB_DB_NAME=interesting-links`, `GITHUB_CALLBACK_URL`,
`FRONTEND_ORIGIN` and `ALLOWED_GITHUB_LOGINS`.

### Who can sign in

`ALLOWED_GITHUB_LOGINS` (comma separated GitHub usernames, case-insensitive) is set to
`krushndayshmookh` in `k8s/app.yaml`. Anyone else who completes the GitHub login is sent
back to `/?error=not_allowed` and gets no session. Every signed-in user can add links, so
if this is set to empty, **any GitHub account can post links on the public site**. Add
more usernames to the list to let other people post.

## 4. Deploy

On the k3s node:

```sh
DOCKER_BUILD_ARGS=--network=host scripts/deploy.sh
```

(`--network=host` because plain `docker build` cannot resolve DNS on this host.) The
script builds the image, pushes it to `localhost:30500/links:<git sha>`, creates/updates
the Secret `links/links-env` from `secrets/links.env`, applies `k8s/` and waits for the
rollout. DNS for `links.dayshmookh.work` must point at the server like the other apps.

Check:

```sh
curl -s https://links.dayshmookh.work/api/health     # {"status":"ok"}; 503 if MongoDB is unreachable
kubectl -n links logs deploy/links
```

## 5. Copying the existing data (optional)

Links reference their author by the `_id` of the document in `users`, so copy the whole
database (`links`, `topics`, `users`), not just `links`. Needs the MongoDB Database Tools
(`mongodump`, `mongorestore`).

```sh
# 1. dump from the old database (the MONGODB_URI the Vercel project uses)
mongodump --uri="<OLD_MONGODB_URI>" --db=interesting-links --archive=links.archive.gz --gzip

# 2. make the cluster MongoDB reachable from this machine (separate terminal)
kubectl -n default port-forward svc/mongodb 27017:27017

# 3. restore. --drop replaces same-named collections in the target, including the
#    seeded topics. Leave it out to merge instead.
mongorestore --uri="mongodb://<LINKS_DB_USER>:<LINKS_DB_PASSWORD>@127.0.0.1:27017/?authSource=admin" \
  --nsInclude='interesting-links.*' --archive=links.archive.gz --gzip --drop

rm links.archive.gz
```

If the old database has a different name, add
`--nsFrom='<OLD_NAME>.*' --nsTo='interesting-links.*'` and change `--nsInclude` to
`'<OLD_NAME>.*'`. Restore before or after the first deploy; if after, the seeded topics
are what `--drop` replaces.

Existing sessions do not carry over (different domain and `JWT_SECRET`); sign in again.

## Local image test

```sh
docker build --network=host -t links:test .
docker network create links-test
docker run -d --name links-test-mongo --network links-test mongo:7
docker run --rm --network links-test --read-only --user 1000 --cap-drop ALL -p 127.0.0.1:4000:4000 \
  -e MONGODB_URI=mongodb://links-test-mongo:27017 -e JWT_SECRET="$(openssl rand -hex 32)" \
  -e GITHUB_CLIENT_ID=x -e GITHUB_CLIENT_SECRET=x links:test
```
