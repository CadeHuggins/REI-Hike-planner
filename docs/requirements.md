# Requirements

The project helps a signed-in user plan hiking and camping trips, prepare equipment, and estimate costs. The requirements below preserve the original story IDs and priorities and describe the implemented acceptance criteria.

| ID | Priority | Original user story | Acceptance criteria and implementation |
| --- | --- | --- | --- |
| US-01 | High | Register and log in to securely access saved trips. | A visitor can register with a unique email and sign in. Passwords are salted and hashed with scrypt. A server-side session persists across refresh and restart while valid. Logout invalidates the session. Protected pages and APIs reject guests, and one account cannot access another account's trips. |
| US-02 | High | Create hiking trips with a name, destination, start date, end date, trip type, and description. | The New Trip form saves those fields and a planned budget. Valid dates use `YYYY-MM-DD`, and the end date cannot precede the start date. Description and budget can be left blank. A successful save opens the trip details page. |
| US-03 | High | View saved trips on a dashboard. | The dashboard shows the signed-in user's upcoming and in-progress trips, packing and budget summaries, and a New Trip link. All Trips includes historical trips. An empty dashboard shows zero counts and budget totals. |
| US-04 | High | Create equipment checklists for individual trips. | The Gear Checklist tab lists gear for the selected trip. The owner can add, rename, and remove equipment. Changes persist in SQLite and stay scoped to the associated trip. |
| US-05 | Medium | Mark equipment as packed and display packing progress. | Checking or unchecking equipment updates its saved status and the checklist count, percentage, and progress bar. The Overview, trip cards, and dashboard use saved packing data. An empty checklist displays 0%. |
| US-06 | Medium | Calculate trip expenses and compare them against a planned budget. | The Budget tab supports adding, editing, and deleting expenses. It shows estimated expenses, category totals, remaining budget, usage, and an over-budget warning. Money persists as integer cents. A positive spend on a zero budget is over budget and has no percentage. |
| US-07 | Medium | Edit and delete existing trips. | The owner can edit trip fields in a prefilled form or delete the trip after confirmation. Deletion cascades to gear and expenses. Trips another user owns are unavailable through the API. |
| US-08 | Low | Receive equipment recommendations based on trip type. | Recommendations use the saved trip type and update after a type change. Users can add one suggestion or every missing suggestion. Adds are deduplicated case-insensitively, preserve existing packing status, and update the checklist and progress. |

The five expense categories are Gear and equipment, Food, Transportation, Camping and permits, and Other expenses. Recommendations are planning suggestions to adapt to weather, terrain, experience, and trip conditions.

## Cross-cutting requirements

- **Data and access.** SQLite persists account, trip, gear, expense, and session data. Prepared statements bind user-provided values, owner checks guard trip resources, and foreign keys enforce relationships and cascading deletes.
- **Authentication.** The app normalizes emails, validates new passwords, and sets signed, HTTP-only, SameSite=Strict session cookies. Production mode also sets the Secure flag.
- **Validation and feedback.** Server-side validation covers account, trip, gear, and expense writes. Trip forms and account forms use browser validation and surface API errors.
- **Usability.** The responsive app has a public landing page, account pages, and protected dashboard, trip list, trip forms, and tabbed details. Trip imagery is served locally. The site is identified as an unofficial student project.
- **Verification.** Automated tests cover the major flows and account boundaries. See [task status](task-status.md) for submission work and the deployment review.
