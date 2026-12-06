# Diagrams

The first four diagrams describe the implemented application. The deployment diagram is a proposal for a future single-host release. See [task status](../task-status.md) for deployment prerequisites.

| Diagram | Mermaid source | Rendered diagram |
| --- | --- | --- |
| System architecture | [Source](system-architecture.mmd) | [SVG](system-architecture.svg) |
| Database entity-relationship diagram | [Source](database-erd.mmd) | [SVG](database-erd.svg) |
| Use cases | [Source](use-cases.mmd) | [SVG](use-cases.svg) |
| Application navigation flow | [Source](navigation-flow.mmd) | [SVG](navigation-flow.svg) |
| Proposed deployment architecture | [Source](proposed-deployment.mmd) | [SVG](proposed-deployment.svg) |

The ER diagram lists the five SQLite tables. Every shown foreign key cascades on deletion. Gear recommendations are defined in code. Only gear added to a checklist is stored.

Regenerate a diagram with Mermaid CLI by passing its `.mmd` source as `-i` and the matching `.svg` output path as `-o`. The Mermaid CLI is a documentation tool and is separate from the app's runtime dependencies.
