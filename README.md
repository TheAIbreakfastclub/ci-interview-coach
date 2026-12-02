# CI Interview Coach

[Français](README.fr.md) · [Architecture](docs/ARCHITECTURE.md) · [Delivery and Pages review](docs/DELIVERY.md)

CI Interview Coach helps first-year BTS Commerce International students rehearse two professional English calls before an internship abroad. The private prototype supports an initial call to identify the recruitment contact and a follow-up that can transfer to a manager for a brief interview.

Both scenarios have been exercised through the deterministic text workflow. Native local speech support depends on browser and device capabilities. Physical voice acceptance and real LLM integration remain experimental. The private teaching corpus and local runtime are stored separately. Publishing the source does not grant a software reuse licence.

## Run the checks

Use Node 22.23.5 and npm 10.9.9.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
node scripts/check-release.mjs
```

Preview the bilingual site with `python -B -m http.server 4180 --bind 127.0.0.1 --directory public-site` and open `http://127.0.0.1:4180/`. The standalone site contains no private simulator or model files.

See [contributing](CONTRIBUTING.md), [security](SECURITY.md), [privacy](PRIVACY.md) and [third-party notices](THIRD_PARTY_NOTICES.md). The software licence awaits owner approval. CC BY 4.0 is intended only for eligible original pedagogical content.
