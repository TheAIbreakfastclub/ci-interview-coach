# Private text simulation

J5 adds a terminal interface for local functional testing. The web build continues to serve the static public placeholder. It does not import the private simulator, CasePacks or corpus.

## Launch and verify

Run from the root of the authorized CI Interview Coach repository in PowerShell, with the verified J1B toolchain already present.

```powershell
$node = (Resolve-Path .j1b/node-v22.23.5-win-x64/node.exe).Path
& $node scripts/start-simulator.mjs --private
```

Choose scenario 1 or 2, a case ordinal and a seed. Write each message in English. A recognized interpretation must be confirmed separately from the roleplay before the harness can act on it. If the classifier cannot decide, rephrase without a model answer. In an interview an unknown message can be explicitly marked as a response to the current question. This marks participation only. Use `/end` for reflection and an observation summary, `/restart` for a new attempt or `/quit` to exit. There is no transcript persistence in the application.

Run the exact local regression command below. Private checks fail if the required material is missing.

```powershell
$runtime = (Resolve-Path .j1b/node-v22.23.5-win-x64).Path
$node = Join-Path $runtime 'node.exe'
$env:PATH = "$runtime;$env:PATH"
$env:TEMP = (Resolve-Path .j1b/r3-tmp).Path
$env:TMP = $env:TEMP
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$env:npm_config_update_notifier = 'false'
$env:npm_config_cache = Join-Path (Resolve-Path .j1b).Path 'j2-cache'
$env:npm_config_userconfig = (Resolve-Path .j1b/empty.npmrc).Path
$env:npm_config_globalconfig = (Resolve-Path .j1b/global.npmrc).Path
$env:CI_COACH_REQUIRE_PRIVATE_CORPUS = '1'
$env:CI_COACH_REQUIRE_PRIVATE_CASEPACKS = '1'
& $node (Join-Path $runtime 'node_modules/npm/bin/npm-cli.js') run check
```

## Contracts and trust

`src/domain/harness/simulation.ts` defines the modality-neutral turn view, reading, confirmation choice, proposal context and replaceable provider port. The port allows asynchronous implementations. The J5 provider is local and synchronous. It recognizes bounded grammar and picks an eligible controlled action, keeping the turn identifier stable. The session, not the provider, obtains independent explicit confirmation. The harness independently validates any action proposal with the active role, facts and stage. It selects and emits authorized fictional replies, never suggested learner answers.

J5 adds a read-only eligible-action query scoped to a pending turn and confirmed intent. No future prompt text or ID is returned. The UI never exposes that query or optional branch state. Same-kind competing requests may be tagged ambiguous with only one candidate kind. An explicitly marked answer is allowed only for an unknown reading in INTERVIEW. Its interpretation remains recorded as unknown. These narrow J4 extensions preserve authority. If a call ends or restarts while processing, pending replies are discarded. Evidence stays in the harness in memory. Reflection text is not retained. The summary distinguishes inferred, uncertain and confirmed events and reports only observed outcomes and counts for unobserved evidence. No linguistic grading, oral-proficiency claim or remediation is implemented.

The terminal launcher requires `--private`, uses only the known local source files and compiles into an ignored temporary directory. The Vite build excludes those files and produces no private assets. Public testing uses independently authored synthetic engineering inputs. See [recognition limits](INTENT_RECOGNITION_LIMITATIONS.md) and [J5 report](milestones/J5_REPORT.md).
