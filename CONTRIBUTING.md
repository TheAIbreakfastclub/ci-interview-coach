# Contributing

Start with the [architecture](docs/ARCHITECTURE.md) and [delivery rules](docs/DELIVERY.md). Keep private materials out of tracked files, fixtures and builds.

## Source boundaries

| Layer | Allowed internal imports | Responsibility |
|---|---|---|
| domain | none | Typed facts, state, events and validation |
| harness | domain | Reducer and conversation policy, provider ports |
| providers | domain, harness | Adapters implementing harness ports |
| assessment | domain | Evidence assessment and remediation |
| session | domain, harness, assessment | Session lifecycle, cancellation and view contracts |
| ui | session | Accessible interaction through session view contracts |
| app | all layers | Composition and dependency injection |

Use relative imports and type-only imports when appropriate. Keep the domain, harness and assessment free of platform I/O. Review that rule even when the import checker passes. See [architecture](docs/ARCHITECTURE.md) for runtime behavior. Approved educational resources will live in `resources/`. Versioned evaluation protocols and fixtures will live in `evals/` and `tests/`.

## Verification

Use Node 22.23.5 and npm 10.9.9. On the qualified Windows host, use the SHA-256-verified portable runtime under `.j1b/` with explicit binary paths and workspace-local npm cache and temporary directories. Run `npm ci --no-audit --no-fund --ignore-scripts` against the reviewed lockfile, then `npm run check` with that runtime selected for subprocesses. The check runs the import boundary check, strict TypeScript typecheck, isolated native Node tests and Vite build. The native test compiles JSX into a fresh ignored directory and exercises JSX rendering and Zod validation. Add scenario, evidence and provider failure tests in the relevant milestones. Use original fictional fixtures. See [ADR-002](docs/adr/ADR-002-node-test.md).

## Release policy

Require separate approval, a clean reproducible build from the reviewed lockfile, release artifact and private-data checks, licence/notice verification, security and accessibility evidence, and review of citation metadata and changelog. CI verifies pushes, pull requests and manual runs. The separate Pages workflow is manually dispatched from main and deploys only the audited static site. Publication requires independent review at J12.
