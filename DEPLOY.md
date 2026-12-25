# Deploying to the home server (k3s)

Target: `https://links.dayshmookh.work`, namespace `links`, one container that serves the
API and the built SPA, data in the cluster's shared MongoDB (database
`interesting-links`). The old Vercel copy is gone, and so is its database: this
deployment starts empty.

```
Dockerfile               multi-stage build: frontend (quasar) + backend (tsc) -> node:22-alpine
k8s/                     namespace, deployment + service, ingress (traefik), kustomization
scripts/bootstrap-db.sh  first time only: MongoDB user + secrets/links.env
scripts/deploy.sh        build, push to localhost:30500, create Secret, apply, wait for rollout
secrets/links.env        real secrets, gitignored
```

## First time

```sh
scripts/bootstrap-db.sh
DOCKER_BUILD_ARGS=--network=host scripts/deploy.sh
```

`bootstrap-db.sh` creates the MongoDB user `links` (role `readWrite` on
`interesting-links` only, stored in `admin`, hence `authSource=admin`) by running
`mongosh` inside the MongoDB pod, and writes `secrets/links.env`. It does nothing if that
file already exists. On first start the app creates its indexes and seeds five topics.

## Later deploys

```sh
DOCKER_BUILD_ARGS=--network=host scripts/deploy.sh
```

(`--network=host` because plain `docker build` cannot resolve DNS on this host.) The
script builds the image, pushes it to `localhost:30500/links:<git sha>`, creates/updates
the Secret `links/links-env` from `secrets/links.env`, applies `k8s/` and waits for the
rollout.

```sh
curl -s https://links.dayshmookh.work/api/health     # {"status":"ok"}; 503 if MongoDB is unreachable
kubectl -n links logs deploy/links
```

## secrets/links.env

All three keys are required; `scripts/deploy.sh` refuses to run if one is missing or
still a placeholder.

| Key | Value |
| --- | --- |
| `MONGODB_URI` | `mongodb://links:<password>@mongodb.default.svc.cluster.local:27017/interesting-links?authSource=admin` |
| `LINKS_PASSWORD` | the one password that signs the owner in (8+ characters) |
| `JWT_SECRET` | signs the login cookie: `openssl rand -hex 32`. Changing it signs everyone out. |

Non-secret settings are in `k8s/app.yaml`: `NODE_ENV=production`, `PORT`, `HOST`,
`MONGODB_DB_NAME`, `FRONTEND_ORIGIN`, `OWNER_NAME`. With `NODE_ENV=production` the server
refuses to start without `LINKS_PASSWORD` and a real `JWT_SECRET`.

## Signing in

Everyone can read the list. "Sign in" (top right) asks for `LINKS_PASSWORD`:

```sh
grep LINKS_PASSWORD secrets/links.env
```

To change it, edit `secrets/links.env` and run `scripts/deploy.sh` again. Sessions last
30 days (httpOnly, Secure, SameSite=Lax cookie). Five wrong passwords from one address
(or 100 in total) lock sign-in for up to 15 minutes; the counters are in memory and reset
when the pod restarts.

The whole "is this request signed in" decision is `getSessionUser()` in
`backend/src/session.ts`. To move to another login system (OIDC), replace that function
and the `/api/auth/login` route; nothing else checks sessions.

## What the owner can do

- Add a link: paste the address, the server reads the page title (4 s timeout, 256 KB
  cap, public addresses only) and fills it in. Add a note and topics if wanted.
- Edit or delete any link (pencil and bin icons on each row).
- On Android, "Add to Home screen" makes the site a share target: share a page from any
  app to "Links" and the add form opens with the address filled in.

## API

| | |
| --- | --- |
| `GET /api/links?topic=&q=` | public list, newest first |
| `GET /api/topics` | public |
| `POST /api/auth/login` `{password}`, `GET /api/auth/me`, `POST /api/auth/logout` | session |
| `POST /api/links`, `PUT /api/links/:id`, `DELETE /api/links/:id` | owner only |
| `GET /api/links/preview?url=` | owner only: page title |
| `GET /api/health` | pings MongoDB |

## Local image test

```sh
docker build --network=host -t test-links-img .
docker network create test-links-net
docker run -d --name test-links-mongo --network test-links-net mongo:7
docker run --rm --name test-links-app --network test-links-net --read-only --user 1000 --cap-drop ALL \
  -p 127.0.0.1:18096:4000 -e MONGODB_URI=mongodb://test-links-mongo:27017 \
  -e JWT_SECRET="$(openssl rand -hex 32)" -e LINKS_PASSWORD=local-test-password test-links-img
```

The login cookie is `Secure` in production mode, so for a browser test over plain http
add `-e NODE_ENV=development`.
