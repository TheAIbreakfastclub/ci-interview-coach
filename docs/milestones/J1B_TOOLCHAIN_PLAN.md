# J1B — Proposed toolchain qualification

This document records the original J1B proposal. See [ADR-002](../adr/ADR-002-node-test.md) and the [J1B report](J1B_REPORT.md) for the approved test runner and actual qualification results.

| Candidate | Pin | Upstream licence | Expected compatibility |
|---|---|---|---|
| Node.js / npm | 22.18.0 / 10.9.3 | MIT / Artistic-2.0, bundled notices apply | Existing Windows binaries. CI selects the same Node release, which upstream ships with npm 10.9.3. |
| React / React DOM | 19.2.7 / 19.2.7 | MIT | Matched React 19 pair, automatic JSX runtime. |
| TypeScript | 5.9.3 | Apache-2.0 | Strict ES2022 types and AST boundary check on Node 22. |
| Vite | 7.3.7 | MIT | Vite 7 Node floor is 20.19+ or 22.12+. Uses esbuild and Rollup platform binaries. |
| Vitest | 4.1.0 | MIT | Expected to support Vite 7 and Node 22. Confirm peer resolution and smoke fixture. |
| Zod | 4.3.6 | MIT | Zod 4 with strict TypeScript 5.9. |
| React, React DOM and Node type definitions | 19.2.14 / 19.2.3 / 22.19.20 | MIT at DefinitelyTyped level | Match runtime majors. Verify availability, exact notices and transitive peers. |
| GitHub Actions checkout / setup-node | 4.2.2 / 4.4.0 | MIT | Full commit pins in manual workflow. Standard runner only. |

Use the [IP register](../INTELLECTUAL_PROPERTY_REGISTER.md) for source links and attribution. Public release pages were available for React, TypeScript, Vite, Vitest and Zod. Exact npm package metadata was unavailable through the web lookup. At J1B, verify registry availability, engines, peer ranges and dist integrity. Review current advisories and maintenance status for all selected pins, including existing Node and the Actions runtime. Replace an unsuitable pin only after review. Verify each resolved software licence, commercial/non-commercial rights, redistribution, required notices, transitive licences, provenance and supply-chain scripts. No models or data are required. The baseline uses no service account or inference. Registry use during setup sends normal download metadata. The development server remains loopback-only.

## Disk gate

Use decimal MB/GB for this budget. Free space observed at J1A entry was 2,788,671,488 bytes. Before each approved installation stage confirm at least 2,300,000,000 bytes free and re-evaluate the residual budget. Never exceed **300 MB incremental footprint**, including cache and temporary files, or run below **2 GB free on C:**. These planning bands are estimates for one Windows installation using the existing Node release.

| Component | Estimated incremental footprint |
|---|---|
| Installed JS dependencies and Windows optional binaries | 65–130 MB |
| Fresh npm cache and logs | 25–70 MB |
| Temporary files, lockfile and initial output | 20–50 MB |
| Estimated peak and margin | 110–250 MB total, up to 50 MB reserve at the high estimate |

After approval, resolve metadata first with workspace-local cache and temporary paths. Preflight published compressed/unpacked sizes for the resolved tree, applicable optional packages, logs, peak extraction and working margin before materializing it. If metadata is insufficient to bound the peak under both limits, stop before installation. Use one workspace-local cache and temporary directory, including process-local npm cache, TEMP and TMP settings. Verify the effective paths before execution. Use no global install, external cache, second install tree, browser binary, or model. Monitor both measured recursive workspace delta and C: free space between and during stages. Abort before the limit if the forecast or measured trend no longer fits. Clean up only with applicable authorization.

## Qualification sequence after authorization

1. Confirm toolchain availability, approval and budget. Generate and review an exact lockfile with scripts disabled, plus inventory of licenses and platform-specific optional dependencies.
2. Run `npm ci --no-audit --no-fund --ignore-scripts` from the reviewed lockfile in the workspace. Proceed with scripts disabled unless a specific required script and its effects are separately authorized.
3. Run `npm run check`. Verify permitted/forbidden layer imports with original temporary fixtures, TypeScript, the JSX/Zod Vitest smoke fixture and Vite build. Inspect artifact content. Exercise local dev-server denial of the private paths with synthetic canaries before using the server with sensitive material. Record results and failures.
4. Record app/tooling bytes, cache, temporary peak and final free space. Review the manual CI configuration and verify parity when a runner is separately authorized. Keep deployment and publication outside J1B.
