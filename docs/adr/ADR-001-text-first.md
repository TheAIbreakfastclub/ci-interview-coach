# ADR-001 — Text-first pedagogical core and deferred voice integration

Status: accepted direction by the project owners on 2 December 2026. Runtime and dependency decisions remain open.

[ADR-004](ADR-004-local-voice-mvp.md) authorizes scoped private MVP voice qualification ahead of J10. The modality-independent core and text fallback remain in force.

The earlier specification and kickoff proposed a voice spike first. The revised sequence delivers complete deterministic text practice and qualifies assessment, accessibility and security before voice. Text and future voice use the same session state machine, harness, case packs, objections, skills, facts, provider contracts, evidence, assessment and remediation. The proposed speech interfaces are modality adapters with no authority over the domain.

The text baseline works without microphone, account, inference service or weights. A deterministic provider supports reproducible training with bounded interpretations and scripted dialogue variants. Free local LLM qualification is optional at J6. Audio dependencies, speech models and streaming work wait until J10. Voice integration requires separate J11 approval after J10 evidence.

A voice-first spike could expose oral usability issues early, while delaying the testable pedagogical baseline. A monolithic speech-to-speech architecture would add inference, device and state-control risks. The chosen order leaves acoustic and device feasibility unresolved until J10. Track these risks and retain the voice test protocol. Owner approval is required before starting each milestone.
