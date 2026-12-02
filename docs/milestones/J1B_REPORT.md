# J1B — Toolchain preflight

**Status** · Preflight completed. Installation and qualification blocked on 2 December 2026.

## Verified

- The working directory and Git root matched the authorized workspace. Local Node and npm were 22.18.0 and 10.9.3.
- A sandboxed Node metadata request returned EACCES. A separately authorized read-only request to the npm registry verified all nine direct versions, the presence of integrity fields, declared licences and direct lifecycle-script metadata. Each declares MIT except TypeScript (Apache-2.0). None declares preinstall, install, postinstall or prepare. Direct React and React DOM peers match, and declared Node constraints cover the existing runtime. The transitive graph and delivered notices remain unqualified.
- Relevant transitive review covered the directly declared Vite and Vitest edges, including esbuild, Rollup, PostCSS, platform binaries and the vulnerable @vitest/mocker line. The final versions, licences, scripts and exact optional packages remain unresolved. Keep lifecycle scripts disabled until reviewed.
- `node --check` passed on the boundary checker and both configuration modules. A Python standard-library check passed for JSON, strict TypeScript configuration flags, exact direct count, and the manual workflow's SHA pins, read-only permissions, lockfile gate and absence of deployment. These were static checks, without a remote runner. `git diff --check` passed. `git ls-files` and `git check-ignore -v` confirmed private-source exclusions. No standalone linter or formatter is configured.

## Installation gate

| Finding | Decision |
|---|---|
| Vite 7.3.7 is in the affected dev-server code execution range | Qualify 7.3.8 or a newer compatible patched release. [Vite advisory](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) |
| Vitest and @vitest/mocker 4.1.0 are in the affected file-read range. Some other advisories require separate browser/UI components. | Qualify at least 4.1.12 in the 4.x line and keep the suite in Node mode. [Initial advisory](https://github.com/vitest-dev/vitest/security/advisories/GHSA-82fw-gwwq-j7x9) · [Windows follow-up](https://github.com/vitest-dev/vitest/security/advisories/GHSA-xp26-3454-mjgp) |
| Node 22.18.0 predates security updates in its LTS line | Verify a patched Node 22 version for local and CI use. The official 22.23.5 release is a candidate as of the audit date. Count any workspace-local runtime in the same disk budget and verify its bundled npm before selecting it. [Node security release](https://nodejs.org/en/blog/release/v22.23.5) |
| React advisory found for React Server Components | The direct manifest uses React and React DOM only. The reported react-server-dom packages are outside the approved direct scope. Confirm the lockfile has no such packages. [React advisory](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3) |

Free space on C: was 2,788,683,776 bytes at entry and 2,793,439,232 bytes at verification. The nine direct packages total 42,453,818 bytes of published unpacked size. That sum excludes transitive packages, native binaries, caches, temporary extraction and any replacement runtime. The earlier 110–250 MB estimate remains unverified and assumed the existing runtime. Actual installation, cache and build consumption was 0 bytes. The two disk limits were not qualified for a revised installation.

## Deferred and next gate

No lockfile, dependency installation or build was created. Typecheck, import checker execution, Vitest smoke, Vite build, actual artifact inspection, licence compliance of the resolved tree, dependency audit and static deployment run remain pending. Advisories above are upstream findings and do not constitute an npm audit. The current manifest and CI drafts retain the proposed pins pending review. No lifecycle scripts, deployment, commit, publication, voice or application work occurred. No project licence was changed.

**NO-GO for J2.** Resume J1B only after approval of the corrected baseline and its workspace-only footprint, then generate the genuine lockfile and qualify the toolchain.

## R1 — Remediation authorized, installation blocked by resolution and disk budget

The owners authorized compatible security-patched Vite 7.x, Vitest 4.x and Node 22.x. Official release and advisory review identified Vite 7.3.8, Vitest 4.1.12 and Node 22.23.5 as candidates. Vitest 4.1.12 also addresses the Windows advisory affecting 4.1.11. The upstream Vitest manifest accepts Vite 7 and Node 22. Exact package artifacts, resolved peer graph, transitive advisories, licence notices and lifecycle scripts remain unqualified. [Vite security](https://github.com/vitejs/vite/security/advisories) · [Vitest Windows fix](https://github.com/vitest-dev/vitest/security/advisories/GHSA-xp26-3454-mjgp) · [Node release](https://nodejs.org/en/blog/release/v22.23.5).

- Verified the authorized root, x64 Windows and 2,790,203,392 free bytes at entry. Ran the existing npm 10.9.3 for metadata-only resolution of amended pins under ignored .j1b/preflight with project-local cache, TEMP/TMP and empty npm configurations. The first invocation detected that the user and global config flags pointed to the same file. With distinct files, npm Arborist stopped on an internal edgesOut null read while resolving peers. The log shows optional mock/developer-tool peers in the resolution path. No lifecycle scripts ran. npm produced neither a working lockfile nor a graph to audit. No browser dependency or artifact was installed.
- An authorized HTTPS range request read the central directory of the official Windows x64 ZIP. The archive is 35,630,346 bytes; full extraction is 99,162,991 logical bytes, approximately 106,528,768 bytes with conservative 4 KiB allocation. Node plus bundled npm alone is 98,279,552 logical bytes. The release page publishes ZIP SHA-256 4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3. Only archive metadata was examined. A full ZIP comparison remains required before execution.
- The actual ignored scratch footprint is 166,751,950 bytes, including 165,287,530 bytes of registry cache and logs. C: had 2,618,392,576 bytes free at the last sample. Keeping the current scratch files, ZIP and full extraction together would require 301,545,287 logical bytes before project dependencies. Even selective Node/npm extraction alongside the ZIP would total 300,661,848 logical bytes.
- Rechecked Git ignore rules and the private index. No package-lock.json, node_modules or dist exists. No portable binary was installed or run. Runtime tests, audit, artifact inspection and CI execution remain pending. The workspace manifest and CI pins remain drafts. No licence policy changed.

Lighter retry: authorize disposal of the generated metadata cache after preserving its small diagnostic log, then cap registry cache and temporary use in a fresh preflight. Use the checksum-verified portable runtime and its bundled npm for resolution, with lifecycle scripts disabled and normal peer checks intact. Separate resolution, archive verification/extraction and package installation so unnecessary files need not coexist. Price the complete resolved graph, native Windows binaries, archive, runtime, cache, temporary files and build before installation. If the bundled resolver still fails or a measured stage cannot stay below both caps, stop. The projected benefit of the staged retry remains unverified.

**R1 decision · NO-GO for J2.** J1B remains incomplete. Restart requires authorization to clear the generated cache and a bounded retry plan. No J2 work has begun.

## R2 — Verified portable runtime, resolution stopped at disk guard

R2 re-used the same-day official advisories and selected the previously documented candidates for preflight only. No package or CI pins were promoted.

| Stage | Workspace increment and C: free space |
|---|---|
| R1 scratch cleanup | Verified targets stayed under .j1b with no reparse points. Removed 166,751,950 logical bytes; free space rose from 2,622,472,192 to 2,791,395,328 bytes, a 168,923,136-byte measured delta. |
| Runtime extraction | Downloaded the 35,630,346-byte official Windows x64 ZIP and matched its SHA-256 to the published checksum before execution. Archive and extracted runtime together reached 134,793,980 logical bytes, about 140,066,816 bytes with 4 KiB rounding per file. Free space was 2,654,593,024 bytes. |
| Runtime ready | Removed the verified redundant ZIP. Scratch held 99,163,634 logical bytes at this stage and C: had 2,690,224,128 bytes free. Explicit executable and CLI paths returned Node 22.23.5 and npm 10.9.9. |
| Lock resolution | Ran bundled npm with strict peer and engine checks, workspace-local cache/config/temp and lifecycle scripts disabled. The preemptive 245 MB guard terminated it. The last sampled peak was 255,721,472 estimated allocated bytes, including directory allowances, and minimum sampled free space was 2,540,175,360 bytes. The sampling estimate is not a filesystem quota or an exact between-sample peak. |
| Final scratch cleanup | Removed 148,288,832 logical bytes of generated metadata and temporary files. Free space rose by 148,611,072 bytes to 2,688,323,584. Retained 99,167,362 logical bytes, mostly the verified runtime. |

The retained R1 excerpt shows Arborist failing in loadPeerSet after optional peer manifest requests. The R2 attempt stopped while still resolving, with no exception captured. Neither run establishes what caused the R1 null reference. Sanitized excerpts are kept in .j1b/arborist-diagnostic.txt and .j1b/arborist-r2-diagnostic.txt. They omit local user paths, registry cache details and credentials.

Git exclusion and index checks passed. The root and scratch lockfiles, dependencies and build output are absent. No lifecycle scripts, transitive security/licence audit, TypeScript run, boundary test, Vitest run, Vite build, artifact inspection or remote CI run occurred during R2. The global installation and persistent configuration were left untouched.

**Lighter option for approval.** Keep verified portable Node, patched Vite, strict TypeScript, React and Zod. Replace Vitest with the built-in Node test runner and use the existing TypeScript toolchain to compile the JSX smoke fixture and future test fixtures. Preserve the same boundary, schema, security, reproducible-lock and CI gates. This removes Vitest's resolver and optional test/browser peer graph. Its disk impact and test parity still require verification. No alternate install was attempted.

**NO-GO for J2.** J1B remains incomplete. Wait for authorization of the lighter toolchain approach.

## R3 - Native test runner and toolchain qualified

Owner approval allowed replacing Vitest with `node:test`. [ADR-002](../adr/ADR-002-node-test.md) records test parity and isolation. The repository uses portable Node 22.23.5 and npm 10.9.9, Vite 7.3.8, TypeScript 5.9.3, React/React DOM 19.2.7 and Zod 4.6.7. The initial reduced graph audited with one high Zod finding. The targeted Zod update resolved [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Re-audit of the updated 74-package lock graph reported zero known findings at assessment time. npm generated the genuine version 3 lock with strict peer and engine checks. Lock SHA-256 is `47d0a4f0c1faef53d1a03497e2f7968def54f256718a64cd86603f70688750d2`.

Reviewed exact registry integrity and licence metadata for all 74 entries, and verified the SHA-512, manifest, lifecycle declarations and notice presence for the 24 Windows-applicable archives in memory. Declared licences are MIT, ISC, Apache-2.0 and BSD-3-Clause. The esbuild Windows x64 binary declares MIT and uses the matching parent MIT notice. Reviewed esbuild postinstall, Rollup source prepare and macOS-only fsevents install declarations. Windows installation used `npm ci --ignore-scripts` with strict checks and installed 24 packages. Native optional binaries allowed the build without installation scripts. Platform archives outside Windows received registry metadata review only.

| Gate | Actual outcome |
|---|---|
| Strict TypeScript and native tests | `npm run check` passed. One native test covered invalid Zod input and exact React JSX output. Outputs are compiled in a new scratch directory per run. |
| Boundaries | Checker passed on current sources. Isolated temporary fixtures confirmed an authorized import succeeds and a prohibited import fails. |
| Vite and static deployment | Default config bundling initially failed on restricted parent directory reads. Node's supported native config loader fixed it. Production build yielded only a 345-byte index.html. Allowlist and content checks passed. Served under a nested local URL, and four restricted paths returned HTTP 403 in the loopback Vite server. No browser binary was used. |
| Privacy and CI | Private paths remained excluded and absent from the Git index. Local checks verified workflow pins, manual dispatch, read-only permissions, install flags and matching runtime. Remote CI and publication were outside this run. No standalone lint or formatting command is configured. |

Resolution and audit peaked at 234,119,168 estimated allocated bytes, minimum 2,465,779,712 free. Removed 125,732,774 logical metadata cache bytes before install. Install projection was 234,764,903 bytes including runtime, cache, temp and reserve. Installation peaked at 192,188,416 estimated allocated bytes. Verification before cleanup held 179,826,776 logical bytes. After redundant cache/test output cleanup, runtime, dependencies, lock and build plus retained scratch accounted for 163,988,136 logical bytes with 2,521,915,392 free. The earlier R2 sample of 255,721,472 allocated bytes remains the highest sampled footprint across J1B. These are sampled measurements using conservative block rounding for process stages, with runtime included throughout and no reset of the budget baseline.

No global configuration changed and no private source, model or audio asset was distributed. Licence policy remains under owner review. J2 requires explicit approval. **GO for J2.**
