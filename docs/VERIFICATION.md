# Release verification

Release: **1.0.0**. Checked **2026-12-09**.

## Results actually observed

| Check | Result |
| --- | --- |
| Strict TypeScript compilation (`npm run typecheck`) | Passed |
| Offline tests on Node.js 24.22.3 (`npm test`) | **106 passed, 0 failed** across five test files |
| The same offline tests on Bun 1.3.13 (`bun test tests`) | **106 passed, 0 failed** |
| Official SDK 0.13.0 manifest schema | Passed |
| Plugin initialization against the real SDK and an isolated mock host context | Passed on Node and Bun |
| Native provider contracts | Six families registered; authentication and representative behavior covered by tests |
| Agent tool schemas | 279 definitions converted successfully with the host SDK; all host-prefixed names fit 64 characters |
| Authenticated bridge routes | 278 unique routes, including the catalog; token checks, binary/multipart/SSE and cancellation verified with mocked upstream responses |
| Endpoint inventory | 277 unique method/path operations; all exercised against a mock upstream for exact route, origin, method and credential selection |
| Compose files | Both YAML files parsed successfully |
| Base image availability | GHCR returned HTTP 200 for Hivekeep 1.10.0 with Linux amd64 and arm64 manifests |
| Live public text-model catalog | Successful response; 620 entries at check time |
| Live public image-model catalog | Successful response; 273 entries at check time |
| Live public audio-model catalog | Successful response; 126 entries at check time |
| Live public embedding-model catalog | Successful response; 21 entries at check time |

Model counts are observations, not hardcoded lists or future guarantees. Native providers discover models at runtime and filter entries explicitly marked unavailable.

## Test composition

| Test file | Tests | Main risks checked |
| --- | ---: | --- |
| `tests/client.test.ts` | 31 | Credential separation/redaction, byte-preserving multipart/binary transport, safe GET retries, no billed-request replay, redirects/path controls, split UTF-8 SSE, cancellation and full-body deadlines |
| `tests/api.test.ts` | 26 | Every catalogued operation, all auth classes, unknown JSON fields, dual JSON/multipart formats, uploads, response-type selection, path encoding, write gates and polling lifecycle |
| `tests/bridge.test.ts` | 13 | Bridge token authentication, client/upstream credential separation, multipart/SSE/binary forwarding, management headers, errors, redirects and slash-containing parameters |
| `tests/provider.test.ts` | 21 | Native chat/tool/reasoning mapping, live-catalog shape conversion, embeddings, images, TTS, STT/status polling, search and native Hivekeep error identities |
| `tests/tools.test.ts` | 15 | Full/compact/off registrations, schema conversion, catalog/dispatch, file/raw uploads, output limits, error metadata, account-write gates and abort forwarding |

The API coverage loop is one test containing assertions for all 277 operations. This is **not** 277 live remote API tests. Fake responses verify the adapter and its request construction; they do not prove account-specific permissions or vendor model behavior.

## Compatibility basis

The implementation was checked against Hivekeep **v1.10.0**, release commit `89ba936162f8ed7cff23b4551341fe4ca078435e`, and SDK **0.13.0**. The development fixture is copied from upstream commit `e6bf9aea4159312730a690b94697084616b44556`; its relevant provider/route contracts match that release. The runtime plugin imports the host's SDK rather than a bundled private copy.

Official references:

- [Hivekeep SDK v1.10.0](https://github.com/MarlBurroW/hivekeep/tree/v1.10.0/packages/sdk)
- [Hivekeep Docker source](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/Dockerfile)
- [NanoGPT documentation index](https://docs.nano-gpt.com/llms.txt)
- Per-operation official sources in `src/endpoints.json` and the endpoint documentation.

## Not executed

No Docker engine was available in the build workspace, so the custom image was **not built** and an actual Hivekeep container was **not started**. The SDK initialization check uses a mock host context; it is not a running Hivekeep server test.

No user API key, management token or session cookie was supplied. Live inference, image/video/audio generation, account administration, uploads, payments, OAuth consent, webhook delivery, and account-specific subscription/billing behavior were **not exercised**. No generation charges or account changes were made.

The optional Private Mode companion example was not deployed and no attestation/encrypted inference was performed. Its cryptography belongs to NanoGPT's official proxy, not to this plugin.

## Reproduce

Use the source distribution:

```bash
npm ci
npm run check
bun test tests
bun scripts/validate.ts
```

For read-only live discovery:

```bash
npm run smoke
```

The smoke script does not perform generation. If `NANOGPT_API_KEY` is explicitly configured, it additionally probes account balance and omits the returned balance from output. The release's smoke run had no key, so credential validation was skipped.
