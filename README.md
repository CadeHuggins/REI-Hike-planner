# REI Hike Planner

REI Hike Planner is an unofficial university software engineering project for planning hiking and camping trips. Signed-in users can keep trip details, gear checklists, and expense estimates together in one place. The project is independent of REI.

## Features

- Register and sign in to a private dashboard with upcoming trips, packing progress, planned budgets, and estimated expenses.
- Create, view, edit, and delete your own trips. The All Trips page also includes past trips.
- Add, rename, pack, unpack, and remove equipment. Trip cards and the dashboard reflect saved packing progress.
- Add, edit, and delete expenses across five categories. See the planned budget, estimated expenses, remaining balance, category breakdown, and over-budget warnings.
- Get rule-based gear suggestions for Day Hike, Backpacking, Camping, Mountaineering, and Other. Add individual suggestions or all missing suggestions to a trip checklist.
- Switch among the Overview, Gear Checklist, Budget, and Recommendations tabs without losing unsaved input.

## Team and responsibilities

This is an individual project. The sole team member (`CadeHuggins` on GitHub) is responsible for requirements, design, frontend and backend development, database design, testing, and submission materials.

## Technology stack

| Layer | Implementation |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript, and local JPEG assets |
| Backend | Node.js 24 and Express 5 |
| Database | SQLite through Node's built-in `node:sqlite` |
| Authentication | Salted scrypt password hashes, `express-session`, and a SQLite-backed session store |
| Testing | Node's built-in test runner and HTTP tests against isolated SQLite databases |
| Version control | Git and GitHub |

## Install and run locally

1. Install Node.js 24 with npm. Open a terminal in the repository.
2. Run `npm ci` to install the locked dependencies.
3. Generate a random session secret on your own machine.

   ```sh
   node -p "require('node:crypto').randomBytes(32).toString('hex')"
   ```

4. In the repository root, create an ignored `.env` file with `SESSION_SECRET=` followed by the generated value. You can also set the variable in your shell or service environment. Keep the same value across restarts to preserve sessions.
5. Run `npm start` and open [http://127.0.0.1:3000](http://127.0.0.1:3000). On Windows PowerShell, use `npm.cmd ci` and `npm.cmd start` if execution policy blocks the npm PowerShell script.

| Setting | Local default |
| --- | --- |
| `SESSION_SECRET` | Required. Use a securely generated value of at least 32 bytes. |
| `HOST` | `127.0.0.1` |
| `PORT` | `3000` |
| `DATABASE_PATH` | `data/planner.sqlite` |
| `NODE_ENV` | Unset for local HTTP. `production` enables Secure session cookies. |
| `TRUST_PROXY` | Ignored in local mode. Production defaults to `loopback`. |

The server creates the database schema on startup. `GET /health` reports that the HTTP process is responding. Keep the database, its SQLite sidecar files, and your `.env` out of Git.

## Production configuration

Run a single Node.js 24 service and a TLS reverse proxy on the same host. A small VM with a persistent disk fits the current SQLite design. Bind Node to loopback and expose only the proxy. Use a public hostname, a valid TLS certificate with renewal, and an HTTP-to-HTTPS redirect at the proxy.

1. Install locked dependencies with `npm ci --omit=dev`.
2. Use [`.env.production.example`](.env.production.example) as a reference for the service environment. Supply a unique `SESSION_SECRET` through your host's secret configuration. Keep it stable across restarts, and rotate it deliberately because rotation invalidates existing cookies.
3. Set `NODE_ENV=production`, `HOST=127.0.0.1`, and the upstream `PORT` (the example uses `3000`). Set `DATABASE_PATH` to an absolute SQLite filename on a persistent volume outside the public files and application release directory. Grant the service account access to the directory and SQLite sidecar files, and configure private backups with a tested restore.
4. Start `node src/server.js` under a service manager with the environment values injected. The production process speaks private HTTP to the proxy. `GET /health` is available to a local HTTP liveness check and returns only process status.
5. Configure the proxy to preserve the public `Host` and overwrite client-supplied `X-Forwarded-For`, `X-Forwarded-Proto`, and `X-Forwarded-Host`. The default `TRUST_PROXY=loopback` matches a same-host proxy. For a separate proxy on a private network, use a comma-separated list of its exact addresses or narrowly scoped CIDRs and firewall the upstream so clients cannot bypass the proxy.

For example, in an Nginx HTTPS virtual host bound to the application's hostname:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

Production web and API requests require HTTPS as recognized by Express. Session cookies use the `__Host-rei.sid` name with Secure, HttpOnly, SameSite=Strict, and `Path=/`. The app sends a same-origin content security policy, HSTS, and anti-framing headers. It checks browser origin information on API writes and returns generic internal error messages. [Express proxy guide](https://expressjs.com/en/guide/behind-proxies/) · [Helmet header reference](https://github.com/helmetjs/helmet#readme)

Login allows 10 attempts per client IP per 15 minutes. Registration allows 5 per hour. The counters are held in memory and reset on restart. Keep one application instance with this setup. If you scale beyond one instance, plan for a shared limiter and a data store appropriate for multiple application instances.

Before opening public access, verify registration, login persistence, logout, and protected routes at the actual HTTPS hostname. Confirm the Node port is private, proxy headers are overwritten, and the SQLite data survives a restart.

### Render Free classroom demonstration

Create a **Free Node Web Service** from `main`. Use build command `npm ci --omit=dev`, start command `node src/server.js`, and health check path `/health`. Use the assigned HTTPS `onrender.com` URL.

| Render environment variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `24.21.0` |
| `HOST` | `0.0.0.0` |
| `PORT` | `10000` (Render's default) |
| `TRUST_PROXY` | `render` |
| `DATABASE_PATH` | `/tmp/rei-hike-planner/planner.sqlite` |
| `SESSION_SECRET` | A unique random value generated as shown above |

Render supplies `RENDER`, `RENDER_SERVICE_TYPE`, and `RENDER_EXTERNAL_HOSTNAME`. Leave those values managed by Render. This mode is for **Free** web services, whose listener isn't directly reachable from the public internet and can't receive private-network traffic. It is limited to the assigned hostname. Review the ingress boundary before moving to a paid plan or using a custom domain. [Render web services](https://render.com/docs/web-services) · [Free service limits](https://render.com/docs/free) · [Render environment variables](https://render.com/docs/environment-variables)

Render redirects public HTTP, terminates TLS, and supplies `X-Forwarded-Proto`. The app requires the exact value `https` and one valid `CF-Connecting-IP`. Render documents that Cloudflare overwrites that client-IP header. The app discards the incoming forwarded IP chain and replaces it with that single address before Express trusts the immediate proxy. It discards forwarded host metadata and checks the request Host against the assigned hostname. Secure cookies, same-origin checks, and client IP rate limits still apply. [Render HTTPS forwarding](https://render.com/tutorials/web-service-vs-static-site/web-services) · [Render client IP header guidance](https://render.com/articles/host-pocketbase-on-render)

After publishing, check the assigned URL, test sign-in and a same-origin write, and verify that public HTTP redirects to HTTPS. A healthy `/health` response alone does not prove the browser routes are receiving valid proxy metadata. SQLite, sessions, and rate-limit counters reset when the Free instance loses its local state. Use synthetic demonstration data. [Render free storage behavior](https://render.com/docs/free)

## Testing

Run `npm test` or `npm.cmd test` on Windows PowerShell. No session secret or local user database is needed for the tests. The suite checks registration and sessions, trip ownership and CRUD, database cascading deletes, gear and packing progress, expense calculations, recommendations, protected navigation, and trip imagery.

For a browser smoke test, sign up with a test account and create a future trip. Add and pack a gear item, add a recommended item, record an expense, and verify the Overview and dashboard totals. Then edit the trip type, confirm the image and recommendations change, delete the test trip, and log out.

## Documentation

- [Requirements and acceptance criteria](docs/requirements.md)
- [Task status and repository review](docs/task-status.md)
- [System architecture, database ERD, use cases, navigation, and proposed deployment](docs/diagrams/README.md)

## Image attribution

All images are original AI-generated assets created with OpenAI ImageGen for this project and stored locally in [public/images](public/images). They depict illustrative settings. No third-party photo attribution is required.

| File | Use |
| --- | --- |
| `alpine-valley.jpg` | Landing and account imagery, Backpacking trips |
| `forest-trail.jpg` | Default forest backgrounds and Other trips |
| `mountain-trail.jpg` | Day Hike trips |
| `forest-camp.jpg` | Camping trips |
| `alpine-summits.jpg` | Mountaineering trips |
demonstration data may reset.

## Final Project Deliverables

- [Live REI Hike Planner Website](https://rei-hike-planner.onrender.com/)
- [Final PowerPoint Presentation](docs/REI_Hike_Planner_Final_Presentation.pptx)
- [Screen Recording Demonstration](docs/REI_Hike_Planner_Demo.mp4)
- [GitHub Repository](https://github.com/CadeHuggins/REI-Hike-planner)

The application is deployed using Render's free web hosting service for classroom demonstration purposes. The free hosting environment uses temporary SQLite storage, so demonstration data may reset.