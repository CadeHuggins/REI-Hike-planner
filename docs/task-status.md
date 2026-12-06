# Task status and repository review

Individual university project due Monday, December 7, 2026. The sole team member (`CadeHuggins` on GitHub) owns all submission tasks.

## Completed

| Task | Result |
| --- | --- |
| Phase 1 · Project setup | Node.js 24, Express, npm lockfile, repository ignore rules, and health route. |
| Phase 2 · Data and sign-in | SQLite schema, password hashing, persistent sessions, protected routes, and account API. |
| Phase 3 · Frontend | Responsive landing and account pages, an authenticated dashboard, and local image assets. |
| Phase 4 · Trip management | Owner-scoped trip CRUD, form validation, views, and deletion confirmation. |
| Phase 5 · Gear checklist | Add, rename, pack, unpack, and remove equipment. Update packing progress in the trip and dashboard. |
| Phase 6 · Budget and expenses | Store expense amounts in cents, calculate category and budget totals, and handle overspending and zero budgets. |
| Phase 7 · Gear recommendations | Five rule-based profiles, single and bulk adds, and case-insensitive duplicate prevention. |
| UI refinement | Shared authenticated header, outdoor backgrounds and glass panels, accessible tabs, and synchronized trip summaries. |
| Trip imagery fix | Centralized mapping selects one distinct local image per trip type across cards and trip pages. |
| Repository documentation | README, eight-story requirements traceability, task status, five Mermaid diagrams, and local image attribution. |
| Production preparation | HTTPS enforcement and explicit trusted proxies, hardened cookies and browser headers, auth rate limits, private persistence configuration, and sanitized errors. |
| Automated verification | 32 tests passed using Node.js 24, including seven production and security tests. |

## Pending

| Task | Status |
| --- | --- |
| PowerPoint presentation | Pending. Cover requirements, design, implementation, verification, and proposed deployment. |
| Screen recording | Pending. Demonstrate sign-in, creating and viewing a trip, packing, expenses, recommendations, and editing or deleting a trip. |
| Git commit and GitHub push | Pending. Review the first commit's staged file list and include the required submission artifacts when ready. |
| Deployment | Pending authorization and hosting setup. Provision TLS, the private upstream, runtime secrets, and persistent storage, then verify at the public hostname. |

## Repository review

| Check | Result |
| --- | --- |
| Credentials | Reviewed source and configuration and scanned repository files for common token, private-key, and credential URL patterns. No exposed credentials were found in the reviewed files. The server reads `SESSION_SECRET` from the environment or the ignored `.env`; the test suite uses synthetic credentials and generated secrets. |
| Database and session files | A local `data/planner.sqlite` exists and Git ignores it. The ignore rules also cover common SQLite extensions and sidecars, `sessions/`, and `.env` files. The Git index has no tracked files and the local repository has no commits to audit. |
| Dependencies | `npm ls --all --omit=dev` resolved the installed production dependency tree. `npm audit --omit=dev` reported zero known vulnerabilities in the locked application dependencies. |
| Controls in source | Salted scrypt hashes, signed HTTP-only SameSite=Strict cookies, session invalidation and expiration, owner-scoped SQL, prepared statements, escaped server-rendered user content, and generic error responses. |
| HTTPS and proxy configuration | Production requires HTTPS for application traffic and sets Secure, host-only session cookies. Node listens on private HTTP and trusts only the configured proxy addresses. A local TLS-proxy smoke test in Edge verified application flows at mobile and desktop widths. The public hostname and deployed proxy setup are still pending. |
| Abuse protection | Login allows 10 attempts per client IP per 15 minutes. Registration allows 5 per hour. Counters reset on process restart. The existing duplicate-email response can reveal whether an address is registered. |
| Browser and storage hardening | The app sets CSP and anti-framing headers, checks browser origin information on API writes, and enables HSTS in production. Production requires an absolute SQLite path outside public assets. Provision filesystem permissions and configure and test backups on the host. |

The review covers the local working tree and installed dependencies. No GitHub push or deployment was performed.
