# Private browser Voice Essential MVP

## Launch

Run from the root of CI Interview Coach in PowerShell with the previously qualified portable runtime and dependencies present.

```powershell
& .\.j1b\node-v22.23.5-win-x64\node.exe scripts/start-simulator.mjs --private --browser
```

Open [the private loopback application](http://127.0.0.1:4175/). The host uses the existing development runtime. The client needs a browser and no application installation, account, API key, dedicated GPU or LLM download. This is a private loopback prototype rather than a deployed student service. Use the same terminal to stop the server. No service is installed.

## Delivered

- Scenario selection, public briefing, typed conversation, separate intent confirmation, receptionist/manager identification, end call, restart, reflection and observable summary. The deterministic provider and J4 harness own the scenario and evidence. No LLM is used.
- A secure-context and microphone API check, permission-state check when available, and English recognition availability probe explicitly requesting on-device operation. Push-to-talk runs only when a local pack is available and the recognizer accepts `processLocally = true`. Transcripts remain editable until the learner sends text. No language pack installation, audio upload or cloud recognition fallback occurs.
- Explicit playback of each latest reply and a stop control. Only English voices with `localService === true` are eligible. Text remains visible. Pressing the microphone control cancels playback, and restart or call end cancels media. Both controls use the same local resource boundaries as the text path. [On-device availability](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static) · [Local recognition flag](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally) · [Local synthesis flag](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService).
- Validated immutable corpus and CasePacks are held in server process memory. Only allowlisted UI assets and authorized response projections are served. Per-tab opaque session identifiers and no-store responses isolate sessions and keep conversation data out of shared caches or persistent storage. The server rejects cross-origin requests and binds only to 127.0.0.1. Restart/discard and idle expiry dispose of sessions. The public Vite build excludes the private UI and data.

## Validation

- The exact launcher announced the local URL. HTTP checks returned 200 for the page and the two UI modules, 404 for the private corpus URL, and `Cache-Control: no-store` throughout.
- `npm run check` passed strict typecheck, import boundaries, **34 native tests** and the Vite build. The loopback HTTP test completed S1 contact verification and S2 manager transfer/follow-up, exercised separate session tokens and rejected cross-origin traffic. Mock tests covered missing APIs, uninstalled pack, denied permissions, recorded local-only recognition configuration, push-to-talk release, stale transcript rejection and selection/cancellation of a local English voice.
- An actual Windows Chrome 158 headless run completed S1 and S2 through the browser interface, verified receptionist/manager role and restarted a clean session between them. The real browser reported no available local English recognition pack or local English synthesis voice in that run, and the text route remained functional. No actual microphone capture, audible output or physical playback cancellation was exercised. The smoke profile peaked at approximately 7.12 MB allocated by the sampler. It was temporary and not used as a personal browser profile.
- The production artifact remained only the static page and the locked dependencies were unchanged. No added dependency, model, language pack, charge, commit or publication.

## Device qualification remaining

| Target | Current evidence |
|---|---|
| Windows x64, Chrome | Headless text/role/summary and actual API capability status on this host. Physical audio and 4 GB hardware remain untested. |
| Windows Edge and Firefox | Unverified. Test native pack detection and local voices independently. |
| macOS Safari and Chrome | Unverified. Test permissions, installed English voice and text fallback. |
| Linux Chrome and Firefox | Unverified. Test with and without available OS voices. |
| ChromeOS on 4 GB, no dedicated GPU | Unverified. Test managed permission policy, memory, English pack availability and complete text path. |

A full voice claim requires real-device runs with available local English components, permission grant/denial, short and interrupted turns, audible playback and cancellation, and offline verification. Real LLM execution remains suspended. This prototype does not independently establish browser/OS privacy guarantees beyond the fail-closed API checks.
