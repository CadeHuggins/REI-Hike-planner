# REI Hike Planner

Individual university software engineering project due Monday, December 7, 2026. The student is the only team member and is responsible for all project work.

## Objective and stack

Build an all-in-one outdoor adventure planning platform for planning hiking and camping trips, managing equipment, and preparing for upcoming adventures. Keep the architecture simple, maintainable, and appropriate for a university project.

- Frontend: HTML, CSS, and vanilla JavaScript.
- Backend: Node.js 24 and Express, with compatible dependencies.
- Database: SQLite.
- Authentication: secure password hashing and session-based authentication.
- Version control: Git and GitHub.

## User stories

| ID | Priority | Requirement |
| --- | --- | --- |
| US-01 | High | Register and log in to securely access saved trips. |
| US-02 | High | Create hiking trips with a name, destination, start date, end date, trip type, and description. |
| US-03 | High | View saved trips on a dashboard. |
| US-04 | High | Create equipment checklists for individual trips. |
| US-05 | Medium | Mark equipment as packed and display packing progress. |
| US-06 | Medium | Calculate trip expenses and compare them against a planned budget. |
| US-07 | Medium | Edit and delete existing trips. |
| US-08 | Low | Receive equipment recommendations based on trip type. |

## Website design

Create a polished, professional outdoor website inspired by REI. Use forest green, cream, charcoal, and earthy colors, modern typography, clean navigation, outdoor and mountain-inspired visuals, and responsive layouts. Identify the application as an unofficial student project.

## Required screens

1. Landing page with the hero title “Plan Your Next Adventure.”, login and registration buttons, and feature descriptions for trip planning, gear checklists, and budgeting.
2. Dashboard with upcoming trips, packing progress, total planned expenses, trip cards, and a button to create a trip.
3. Trip creation form with a trip name, destination, start and end dates, trip type, description, and planned budget.
4. Trip details with trip information, an editable gear checklist, a packing progress bar, an expense calculator, gear recommendations, and edit and delete options.

## Budget categories

- Gear and equipment
- Food
- Transportation
- Camping and permits
- Other expenses

## Development requirements

- Persist user and trip data in SQLite.
- Ensure users can only access their own trips.
- Hash passwords securely.
- Validate user input and use parameterized SQL queries.
- Never commit passwords, secrets, session data, or database files containing user information.
- Include useful error messages.
- Keep frontend and backend code organized.
- Include automated tests for important functionality.
- Keep the unrelated PowerShell cache out of Git.

## Final university submission

The GitHub repository must eventually contain complete source code, project diagrams, a README describing the project and the sole team member’s responsibilities and how to run the application, a PowerPoint presentation covering requirements through deployment, and a screen recording demonstrating the application.

## Implementation progress

- Phase 1 complete. The Node.js 24 and Express project includes static asset serving, a root route, a health route, and automated server tests.
- Phase 2 complete. SQLite initializes at startup and stores users, trips, gear items, expenses, and sessions. The registration, login, logout, and current-user API endpoints are implemented and tested. Reusable authentication middleware is available for future protected routes.
- Phase 3 complete. The landing page, login and registration forms, and protected dashboard use HTML, shared CSS, and vanilla JavaScript. Sign-in persists on refresh and logout ends the session.
- Phase 4 complete. Signed-in users can create, list, view, edit, and delete their trips. Trip details and forms are linked from the dashboard, and the All Trips page includes past trips.
- Phase 5 complete. Trip details include an editable gear checklist with an empty state, counts, and a progress bar. Packing changes update the checklist immediately and persist in SQLite. The dashboard and its trip cards summarize saved gear.
- Phase 6 complete. Trip details include an expense list, category breakdown, planned and remaining budgets, usage, and an over-budget warning. Expense changes update the trip totals immediately after saving and appear on the dashboard.
- Phase 7 complete. Trip details show rule-based equipment recommendations for the saved trip type. Users can add a single suggestion or all missing suggestions. The checklist and packing totals update after saving.
- UI refinement complete. Authenticated pages share a server-rendered account header with active navigation and logout. Trip details organize Overview, Gear Checklist, Budget, and Recommendations into keyboard-accessible tabs that preserve drafts. Overview totals update from checklist and expense changes.
- Final repository documentation complete. See [README.md](README.md), [requirements](docs/requirements.md), [task status and security review](docs/task-status.md), and [diagrams](docs/diagrams/README.md).
- Production preparation complete. The documented target is one Node.js process behind a TLS reverse proxy, with a private persistent SQLite volume. The application restricts proxy trust, enforces HTTPS in production, hardens session cookies and browser headers, applies authentication rate limits, and sanitizes error responses.
- The PowerPoint presentation, screen recording, GitHub submission, and deployment are pending. The deployment diagram is a proposal, with public-release prerequisites recorded in task status.

## Frontend decisions

- Store public assets in `public/` and serve account views from `src/views/` through Express. The server redirects guests away from the dashboard and signed-in users away from login and registration. Frontend code uses the existing same-origin authentication API.
- The dashboard uses a locally stored, original AI-generated forest-trail image and renders trip, packing, budget, and expense summaries for the signed-in user. It includes active and upcoming trips based on the server's local date. Trip images illustrate the trip type. The New Trip button opens the creation form, and dashboard cards link to individual trip details.
- The dashboard is rendered by Express from SQLite when requested. Its empty state shows zero trips, 0% packed, and $0.00 in budgets. Restart the Node.js process after changes to the server renderer or its dashboard template.
- The local mountain image in `public/images/alpine-valley.jpg` is original AI-generated artwork created for this project. The site identifies itself as an unofficial student project independent of REI.
- The dashboard, All Trips, and trip creation share the forest scene and glass-panel styles. Dashboard and All Trips cards, trip details, and editing share the saved trip-type image mapping in `public/js/trip-images.mjs`. Image assets were generated with OpenAI ImageGen for this project and are stored in `public/images/`. Day Hike uses `mountain-trail.jpg`, Backpacking uses `alpine-valley.jpg`, Camping uses `forest-camp.jpg`, Mountaineering uses `alpine-summits.jpg`, and Other or unmatched types use `forest-trail.jpg`.
- Recommendation profiles are Day hike, Backpacking, Camping, Mountaineering, and Other. Existing custom types use Other, with aliases for Hiking, Day hiking, and Hiking and camping. The trip detail page reloads the recommendations after a saved trip type changes. Recommendation copy is original, informed by the [National Park Service Ten Essentials](https://www.nps.gov/articles/10essentials.htm) and [UIAA mountaineering equipment guidance](https://www.theuiaa.org/mountain-skills-equipment-for-an-ice-snow-rock-or-mixed-route/).

## Database and authentication decisions

- Use Node.js 24's built-in `node:sqlite` and prepared statements. SQLite enforces foreign keys, unique email addresses, and cascading deletion from users to trips and from trips to gear items and expenses.
- Store budgets and expenses as integer cents and trip dates as `YYYY-MM-DD`. Future trip routes must scope all queries to the authenticated owner, including access through gear items and expenses.
- Normalize email addresses and use Node's asynchronous scrypt with a unique random salt per password. Require 15 to 128 characters for new passwords. Registration signs the user in. Account responses expose only the signed-in user's ID, name, and email.
- Use `express-session` with a SQLite-backed store. Sessions expire seven days after sign-in, regenerate on registration or login, and are deleted at logout. Cookies are HTTP-only and SameSite=Strict. Production cookies require HTTPS.
- `POST /api/auth/register` accepts JSON with `name`, `email`, and `password`. `POST /api/auth/login` accepts JSON with `email` and `password`. `POST /api/auth/logout` clears the session. `GET /api/auth/me` requires a valid session.
- `GET /api/trips` lists the signed-in user's trips. `POST /api/trips` creates a trip. `GET`, `PUT`, and `DELETE /api/trips/:id` operate only on the signed-in user's trip. Creation and editing use `name`, `destination`, `startDate`, `endDate`, `tripType`, `description`, and integer `budgetCents`. The trip form accepts USD and converts to cents. Trip deletion cascades to attached gear and expenses.
- `GET /api/trips/:id/gear` lists equipment. `POST /api/trips/:id/gear` adds an unpacked item with a name. `PATCH /api/trips/:id/gear/:itemId` accepts a name, a Boolean packed status, or both. `DELETE /api/trips/:id/gear/:itemId` removes the item. All gear queries are scoped to the signed-in user's trip. Packing percentage is rounded to a whole number and defaults to 0% for an empty checklist.
- `GET /api/trips/:id/gear/recommendations` returns the saved trip's profile and which recommendations are already in its checklist. `POST` to the same route with `{ "id": "recommendationId" }` or `{ "all": true }` adds missing recommendations as unpacked items. The server checks ownership and compares trimmed names case-insensitively in a SQLite write transaction. Existing checklist items keep their packing status.
- `GET /api/trips/:id/expenses` returns the expense list and summary. `GET /api/trips/:id/expenses/summary` returns the summary alone. Use `POST /api/trips/:id/expenses` to add an expense and `PUT` or `DELETE /api/trips/:id/expenses/:expenseId` to edit or delete it. All operations are scoped to the trip owner. Writes return updated totals.
- Expense writes accept a category, a description, and either integer `amountCents` or a USD decimal string `amount` with up to six fractional digits. Decimal strings round to the nearest cent with half a cent rounded up. Remaining budget may be negative. On a zero planned budget, usage is 0% with no expenses and unavailable with positive expenses, which are flagged as over budget.

## Local development

Run `npm ci` to install the locked dependencies. Set `SESSION_SECRET` in the environment or in the ignored root `.env` file before running `npm start`. Generate a random value with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and reuse the same secret across restarts to preserve sessions.

The server defaults to `http://127.0.0.1:3000` and stores data in the ignored `data/planner.sqlite` file. `HOST`, `PORT`, and `DATABASE_PATH` override those defaults. Run `npm test` for the isolated database and API tests.

For production, use [.env.production.example](.env.production.example) and the [README production instructions](README.md#production-configuration). Inject the session secret in the service environment. Production requires an absolute database file path on persistent storage and uses loopback proxy trust by default. Keep the Node listener private and configure the proxy to overwrite forwarded headers. Only the liveness route accepts direct HTTP.
