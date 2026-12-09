# Deploying the web calculators

Target host: `elitedesk800g2` (10.0.30.17), over SSH. Nothing has been deployed there yet; these are the steps to run.

## On elitedesk800g2 (first deploy)

```bash
git clone <repo-url> calculators && cd calculators && git switch web   # or copy the repo over
PORT=8080 docker compose -f web/compose.yaml up -d --build
curl -I http://10.0.30.17:8080/sw.js    # expect Cache-Control: no-cache
```

Then open `http://10.0.30.17:8080/` from the LAN. Pick any free port with `PORT`. Over plain HTTP on a LAN address the
calculators work, but offline mode and install-as-app need HTTPS (see below). Reverse proxy and domain are not chosen yet:
once they are, point the proxy at `10.0.30.17:<PORT>` and add the hostname below.

The site is fully static (`web/dist`). Nothing runs server-side and nothing is sent anywhere.

## Docker (recommended)

From the repository root:

```bash
docker compose -f web/compose.yaml up -d --build
```

Then open `http://<host>:8080/`. To use another port: `PORT=9000 docker compose -f web/compose.yaml up -d --build`.
The image build runs `npm test` (including the firmware fixtures) before building, so a broken engine never ships.
Update later with `git pull` and the same command.

## Without Docker

```bash
cd web && npm ci && npm test && npm run build
```

Copy `web/dist/` to any static host. Keep `web/nginx.conf`'s cache rules in mind: `sw.js` and the HTML pages must not be cached
(`Cache-Control: no-cache`), while `/assets/*` is content-hashed and can be cached for a year.

## Reverse proxy and HTTPS

Service workers (offline mode, "install as app") only work on `https://` or `http://localhost`. On a LAN host over plain HTTP
the calculators still work, but without offline support. Put the container behind your proxy (Caddy, Traefik, nginx Proxy Manager)
with a certificate, e.g. Caddy:

```
calc.example.lan {
  reverse_proxy 127.0.0.1:8080
}
```

The site uses only relative URLs, so it can also live under a sub-path (`https://host/calc/`).

## Checks

- `curl -I http://host:8080/sw.js` shows `Cache-Control: no-cache`.
- Open `/16c/`, press `B E E F C A F E` after setting a 32-bit word (`2 0 f STO`) and see `bEEFCAFE h`.
- In browser dev tools, Application → Service Workers shows an active worker (HTTPS/localhost only).
