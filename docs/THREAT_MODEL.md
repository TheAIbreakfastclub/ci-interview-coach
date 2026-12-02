# Threat model

Scope covers the browser build, its locally served equivalent, developer and CI artifact paths, optional local inference and later voice adapters. Threat actors include malicious imported data, compromised dependencies/assets, unintended data recipients and anyone with access to a shared workstation. A client on a shared device can inspect cached assets and developer tools.

| Boundary | Assets and threats | Proposed control and verification |
|---|---|---|
| Teacher files → Git/build | Confidential PDFs, corpus, strategies, contact details | Work from explicit build inputs, ignore private files, examine Git index/history and release artifacts. Never send private material to external inference. |
| User/browser → session | Student identifiers, transcripts, untrusted text, persistence | Avoid personal details, no analytics or raw audio retention, memory default, explicit export and reset. Render as text. Bound inputs and imports. Test refresh/reset, storage quota and export behavior. |
| Provider → harness | Injection, fabricated facts, role override, abuse, exhaustion | No provider tools, capability metadata, bounded context/output/time and cancellation. Validate schema and authorized facts, preserve reducer authority, reject stale turns and sanitize output. Test adversarial text and provider failure. |
| App origin → optional localhost | Cross-origin calls, loopback impersonation or exposure | Bind loopback, restrict origins, verify authentication/handshake design before enabling, no arbitrary URLs or external fallback. Test reject paths. |
| Public origin/cache → device | Tampered scripts or models, stale packs, tracking | Lock and verify versions and hashes, scoped cache, resource allowlist and restrictive CSP where supported. Audit network after preload. Static hosting reveals normal access metadata. |
| Future audio pipeline | Persistent mic, feedback loop, transcript uncertainty, ASR exfiltration | User gesture and visible mic state, stop tracks and drain buffers on exit, half-duplex default, prevent implicit cloud processing, exercise cancellation and offline behavior. |
| Git/CI → release | Token compromise, secret leaks, paid runner abuse | Minimal workflow permissions, pinned Actions, no production secrets, review third-party notices and public allowlist. Keep publication separately authorized. |

Residual risks include a compromised OS, shared-device forensic access, unverifiable browser vendor processing, semantic errors in generated wording and exposure via voluntary export. Review threat model and privacy retention before any student pilot. Security policy and reporting contact are J1 work.
