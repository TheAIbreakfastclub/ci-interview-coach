# ADR-002 — Native Node test runner

Status: accepted during J1B after owner approval.

Use the built-in Node 22 test runner with strict TypeScript compilation of test sources and automatic React JSX transformation. Keep the existing JSX rendering and Zod rejection assertions. The runner executes compiled test files with the default process isolation and no browser or model dependencies.

Vitest resolution introduced optional peer metadata that exceeded the preflight budget margin. The native runner removes that graph while keeping React, Vite, strict TypeScript and Zod. CI and local use share the same lockfile, compiler options and test commands. Compile tests into the ignored workspace scratch directory and run them independently of the production Vite build.

J1B still requires locked dependency provenance and licences, an audit before installation, the boundary checker, strict typecheck, native tests, build inspection and the cumulative disk budget. Future browser and accessibility testing remain separate roadmap work.
