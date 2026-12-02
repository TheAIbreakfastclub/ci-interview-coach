# Source and Pages delivery

| Path | Responsibility |
| --- | --- |
| src/domain, src/harness | Typed corpus, cases, evidence and deterministic conversation policy |
| src/providers | Deterministic and mock adaptive providers behind explicit contracts |
| src/assessment, src/session | Assessment extension point and local session orchestration |
| src/ui, scripts/browser | Private student interface and local browser speech adapter |
| scripts/private-server.ts | Loopback assets and session API |
| resources, tests, evals | Public-safe resource manifest, original fixtures and automated verification |
| public-site | Independent Pages candidate with two static localizations |
| release/private-allowlist.txt | Exact Git projection reviewed before the visibility change |

## Publication review

- Review only the four files in public-site, including the original wordmark and SVG. Confirm the owner permits their publication and review the English and French wording.
- Run the manually triggered Pages workflow from main after approval. It uploads only public-site/. The public site does not contain application code or the repository history.
- Recheck keyboard navigation, contrast, language switching, reduced motion and project-subpath URLs. Confirm the deployed page makes no outgoing requests and the simulator section does not link to private endpoints.
- Review changes to the site before dispatching a new deployment.

Preview from the project root using `python -B -m http.server 4180 --bind 127.0.0.1 --directory public-site` and open `http://127.0.0.1:4180/`. The silent hero uses a single 14-second CSS animation on an original SVG, with the same artwork as its static reduced-motion presentation. No video encoder or multimedia dependency was added.
