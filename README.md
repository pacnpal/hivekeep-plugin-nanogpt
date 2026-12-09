# NanoGPT for Hivekeep

A complete documented-API integration for Docker-based Hivekeep: six native providers, 277 source-linked HTTP operations, 279 selectable agent tools, an authenticated streaming API bridge, and a reusable TypeScript client.

Version **1.0.0**, API inventory checked **2026-12-09**. Targets **Hivekeep 1.10.x / SDK 0.13.x**. The manifest permits compatible Hivekeep 1.x hosts from 1.10.0 onward; later versions still require compatibility verification. This is an independent integration, not an official NanoGPT or Hivekeep release.

## What is included

| Surface | Implemented behavior |
| --- | --- |
| Native chat provider | Dynamic model discovery, pricing and capabilities, streaming text/reasoning, multimodal image input, parallel tool calls, cache hints, token usage, aborts, and native Hivekeep errors |
| Native embeddings | Live model discovery, embeddings, dimension controls, usage and vector validation |
| Native images | Generation and reference-image editing, model parameter discovery, returned binary image data |
| Native speech synthesis | Model-bound voice discovery, speech controls, cloned-voice parameters, completed audio bytes |
| Native transcription | Multipart audio upload, language/prompt controls, timestamps/diarization where supported, asynchronous job polling |
| Native web search | NanoGPT direct search with provider, domain and date options |
| Full API tools | Every catalogued operation, including Responses, Messages, reranking, video, music, cloning, moderation, decisions, memory, search/data, files, batches, evaluations, teams, billing, keys and presets |
| API bridge | JSON, raw/compressed bodies, multipart, binary media, unchanged SSE bytes, vendor headers, status codes and unknown fields |
| SDK | `NanoGPTAPI.call()`, `.raw()`, `.stream()`, `.poll()` and the lower-level `NanoGPTClient` |

Detailed coverage, model-specific restrictions and source links are in [API coverage](docs/API_COVERAGE.md). The complete method/path/auth/tool mapping is in [Endpoint index](docs/ENDPOINTS.md); machine-readable metadata is in `src/endpoints.json`.

“Complete” refers to the documented HTTP operations in the included inventory. It includes aliases and dynamic data-route templates. It does not mean that every model accepts every parameter combination, that an API key grants every account permission, or that undisclosed website internals are implemented.

## Install into an existing Docker deployment

Use the **runtime `.tgz`** for installation and the **source `.zip`** for development. Neither requires publishing this package to npm.

From the directory containing your existing Hivekeep Compose file:

```bash
mkdir -p plugins/nanogpt
tar -xzf /path/to/hivekeep-plugin-nanogpt-1.0.0.tgz \
  -C plugins/nanogpt --strip-components=1
```

Add this volume to your existing `hivekeep` service:

```yaml
services:
  hivekeep:
    volumes:
      - ./plugins/nanogpt:/app/plugins/nanogpt:ro
```

Keep the existing `/app/data` volume, encryption key, port mappings and other settings. Recreate the service using your existing Compose files:

```bash
docker compose up -d --force-recreate hivekeep
```

Hivekeep scans `/app/plugins`; `/app/data/plugins` is not the plugin directory. Do not put development `node_modules` into the mounted runtime folder, because the plugin must import the host's SDK instance. A read-only mount supports activation but prevents Hivekeep's in-place plugin updater; update the extracted files and recreate the service instead.

For a mount-only override, custom images, upgrades and troubleshooting, see [Docker installation](docs/DOCKER.md).

## Start a new Docker installation

Extract the source archive, enter its top-level folder, and run:

```bash
cp .env.example .env
# Set NANOGPT_API_KEY in .env, or enter the key in Hivekeep after startup.
docker compose --env-file .env -f docker/compose.yaml up -d --build
```

The example binds Hivekeep to `127.0.0.1:3000` and uses a persistent named data volume. Open <http://localhost:3000>. If you are deploying on another machine, use your existing reverse proxy or deliberately change the port binding for your environment.

The Dockerfile inherits the official Hivekeep 1.10.0 image and copies the runtime plugin into `/app/plugins/nanogpt`. It preserves Hivekeep's entrypoint, data volume, SDK, health check and runtime user handling. Set `HIVEKEEP_IMAGE` to select another compatible image or digest.

## Enable and configure

1. In **Settings → Plugins**, enable **NanoGPT — Complete API**.
2. Configure an inference API key in the plugin, in the individual NanoGPT provider, or through `NANOGPT_API_KEY`.
3. In provider settings, add **NanoGPT**, refresh its models, and select the chat/embedding/image/speech/search capabilities you need. The internal shared provider type is `plugin:nanogpt:nanogpt`.
4. On each Agent's Tools page, enable the NanoGPT tools that agent should use. Hivekeep makes plugin tools opt-in; merely enabling the plugin does not grant every tool to every agent.

For full API access with a small tool set, enable **`plugin_nanogpt_catalog`** and **`plugin_nanogpt_request`**. The catalog returns exact endpoint IDs, credential requirements, path parameters and documentation links. The request tool can call every catalogued operation. Named per-endpoint tools are also available; enable only the ones an agent needs, especially when its model limits the number of tool declarations.

`toolsMode` controls which definitions are registered:

| Mode | Registered tools |
| --- | --- |
| `all` (default) | 277 individual endpoint tools plus `catalog` and `request` |
| `catalog` | Only `catalog` and `request`, retaining full API reach |
| `off` | Native providers and the optional bridge remain available; no agent tools |

### Credentials and account features

| Setting | Environment fallback | Purpose |
| --- | --- | --- |
| `apiKey` | `NANOGPT_API_KEY` | Inference, files, batches and API-key-supported endpoints |
| `managementToken` | `NANOGPT_MANAGEMENT_TOKEN` | Scoped management API for keys, presets and subscription usage |
| `sessionToken` | `NANOGPT_SESSION_TOKEN` | Complete Cookie header for documented NanoGPT session-only account routes |
| `bridgeToken` | `NANOGPT_BRIDGE_TOKEN` | Independent credential protecting this plugin's API bridge |

Secret settings are marked for Hivekeep's encrypted secret handling. Provider-specific keys override the plugin key for that provider; agent tools and the bridge use the plugin-level credentials. Session and management credentials are never silently replaced with the inference key. See [Authentication](docs/AUTHENTICATION.md) for scopes, owner-authentication requirements and OAuth details.

`allowAccountWrites` defaults to `false`. Enable it in plugin settings when you intend to use account-mutating operations such as managed key creation/deletion, preset changes, team membership, saved routing/BYOK settings, deposits or webhook configuration. It does not unlock upstream scopes or bypass NanoGPT owner checks. Regular generation, files, batches, feedback and evaluation workflows remain available without this account-management switch; those operations can still spend balance or modify their own resources.

Management key creation requires a caller-provided `Idempotency-Key`. The plugin does not generate one silently or replay mutations automatically.

### Advanced model controls

Native providers expose additional JSON settings:

- `chatDefaultsJSON`: provider routing, reasoning, caching, structured output, web search, memory, sampling and compatible NanoGPT extensions. Plugin-wide values are merged with provider-specific values.
- `embeddingDefaultsJSON`: dimensions and embedding-specific options.
- `imageDefaultsJSON`: model-specific image controls.
- `speechDefaultsJSON`: voice/style/instructions and speech controls.
- `transcriptionDefaultsJSON`: vocabulary, transcription and diarization controls.
- `searchDefaultsJSON`: search provider and search options.

For example, a chat configuration might include:

```json
{
  "reasoning_effort": "high",
  "provider": { "order": ["YOUR_SUPPORTED_PROVIDER"] },
  "response_format": { "type": "json_object" }
}
```

Use controls supported by your chosen model and route. Hivekeep owns the native model, message, tool and streaming fields, so those are applied after defaults. For a request requiring the exact complete NanoGPT body, use the endpoint tool, SDK or bridge.

## Call the full API from an agent

Use `plugin_nanogpt_catalog` with, for example:

```json
{ "search": "rerank" }
```

Then call `plugin_nanogpt_request` with:

```json
{
  "endpoint": "post_v1_rerank",
  "body": {
    "model": "MODEL_ID_FROM_RERANK_CATALOG",
    "query": "Which document describes deployment?",
    "documents": ["The deployment guide", "A recipe collection"],
    "top_n": 1
  }
}
```

Common operation IDs:

| Task | Endpoint ID |
| --- | --- |
| Discover text models | `get_v1_models` |
| Chat Completions | `post_v1_chat_completions` |
| Responses | `post_v1_responses` |
| Anthropic Messages | `post_v1_messages` |
| Embeddings / reranking | `post_v1_embeddings` / `post_v1_rerank` |
| Images / video | `post_v1_images_generations` / `post_generate_video` |
| Speech / transcription | `post_v1_audio_speech` / `post_v1_audio_transcriptions` |
| Upload batch input / create batch | `post_v1_files` / `post_v1_batches` |
| Read balance | `post_check_balance` |
| Scoped subscription usage | `get_management_v1_subscription_usage` |

All JSON fields are forwarded. `path` supplies unencoded path parameters; `query` accepts scalar values or arrays for repeated keys. `headers` preserves vendor headers while protecting configured credentials. `files` accepts `field`, `name`, `mimeType`, and exactly one of `dataBase64` or `text`. `rawText` and `rawBase64` support exact form, binary or compressed request bodies.

Successful tool results preserve vendor data under `data`, or return base64 for binary content. `resultMode: "events"` collects SSE events; otherwise content type selects the decoder. Set `body.stream: true` where required by the upstream API. Streaming speech remains binary, rather than being parsed as SSE. Errors include status, code and request ID when available.

Tool output is bounded by `maxToolResultBytes` (4 MiB by default) and `maxStreamEvents` (10,000 by default). Exceeding an event limit returns an explicit `truncated` result and cancels upstream; exceeding a non-streaming size limit returns `TOOL_OUTPUT_TOO_LARGE`. Use the bridge or SDK for large media, large batch output and incremental streams.

## Use the authenticated API bridge

The bridge is disabled until you configure a separate random `bridgeToken` with at least 32 characters. One way to generate it is:

```bash
openssl rand -hex 32
```

Hivekeep's plugin hook routes bypass its usual session middleware. This plugin checks the bridge bearer token on **every** route, including the catalog. Do not use the NanoGPT inference key as the bridge credential. Treat access to the bridge as access to the upstream capabilities and credentials enabled in plugin settings.

Set your OpenAI-compatible client's base URL to:

```text
http://localhost:3000/api/plugin-hooks/nanogpt/api/v1
```

Set the client's API key to your **bridge token**. For an Anthropic SDK that adds `/v1/messages`, use:

```text
http://localhost:3000/api/plugin-hooks/nanogpt/api
```

Example catalog read:

```bash
curl --fail-with-body \
  http://localhost:3000/api/plugin-hooks/nanogpt/api/v1/models?detailed=true \
  -H "Authorization: Bearer $NANOGPT_BRIDGE_TOKEN"
```

The complete registry is at `/api/plugin-hooks/nanogpt/catalog`. Native endpoints such as `/api/generate-video` retain their full path after `/api/plugin-hooks/nanogpt`.

The bridge preserves raw request bytes and streams successful upstream responses directly. Incoming client credentials/cookies are replaced with the endpoint's configured credential; hop-by-hop headers and upstream cookies are stripped. Errors retain upstream HTTP status and useful metadata with credential redaction. Redirects return an explicit error rather than forwarding credentials or navigating an interactive sign-in flow.

**Path parameters containing slashes:** Hivekeep supports single-segment route parameters, not wildcards. Percent-encode the whole value in the bridge URL, for example `/api/models/openai%2Fexample-model/providers`. The plugin expands it into the documented upstream route. The same applies to nested X/Hunter data paths. SDK/tool callers simply pass the unencoded value in `path`.

## Use the TypeScript client

From the source distribution, install development dependencies with `npm ci`, then run examples using `node --import tsx` or Bun. The client itself has no runtime npm dependency.

```ts
import { NanoGPTAPI } from './src/api.ts'

const api = new NanoGPTAPI({ apiKey: process.env.NANOGPT_API_KEY })
const models = await api.call('get_v1_models', { query: { detailed: true } })

for await (const event of api.stream('post_v1_chat_completions', {
  body: {
    model: 'MODEL_ID_FROM_CATALOG',
    messages: [{ role: 'user', content: 'Hello' }],
    stream: true,
    stream_options: { include_usage: true }
  }
})) {
  console.log(event)
}
```

`.call()` decodes by actual content type, so a native TTS JSON job ticket is not mistaken for audio bytes. `.raw()` returns a `Response`, including non-success HTTP status, for exact byte handling. `.stream()` parses SSE; `.poll()` accepts read endpoints or documented POST status routes, with a total deadline and cancellation. Always consume or cancel bodies returned by `.raw()`.

Examples for chat, audio, video and files/batches are in `examples/`. Generation examples are billable when explicitly run; the verification suite never runs them. Preserve async job identifiers and resume their status route after a timeout instead of submitting generation again.

## Scope and deployment limits

- NanoGPT capabilities and prices are discovered live. Unavailable models are omitted from native pickers. Future undocumented routes are not automatically added to the registered tools/bridge; the low-level client can make explicitly configured same-origin requests while you update the catalog.
- Native Hivekeep chat cannot represent every NanoGPT input/output shape. PDFs, video/audio chat input, multiple image outputs, some image streaming and complete provider metadata use the API surfaces. Native speech returns a buffered result; progressive audio uses the bridge/SDK.
- Browser-session-only features require the supplied session and may require fresh owner sign-in. OAuth consent happens on NanoGPT's own site. The backend does not grant consent or circumvent authentication.
- Private Mode needs NanoGPT's separate attestation/encryption proxy. This standard HTTPS integration does not provide that cryptography. See [Private Mode setup](examples/private-mode.md) and the official reference linked there. Standard TEE attestation/signature HTTP endpoints are included in the API catalog.
- Tor is a separately configured transport and supports only NanoGPT's published onion-route subset. The plugin does not silently switch to Tor or weaken origin checks.
- Requests use a configurable total deadline, including streaming consumption. Only GET/HEAD requests retry selected transient failures. All generation and mutation POST/PUT/PATCH/DELETE requests are sent once, even when a retry might appear convenient; a timed-out request may already have been accepted or billed.
- The subscription chat alias does not force subscription-only spending. NanoGPT's API-key billing policy controls that behavior.

## Development and verification

```bash
npm ci
npm run check
# Optional read-only public catalog checks; no generation or account changes:
npm run smoke
```

`npm run check` performs strict TypeScript checking, isolated mock tests, official manifest-schema validation, SDK activation, all tool schema conversions, route uniqueness checks and model tool-name-length checks. The API contract test exercises all 277 operations against a mock upstream, verifying paths, origins and credential classes. `npm run smoke` reads public model catalogs; with an explicitly configured inference key it additionally checks balance without printing the balance.

The source includes the upstream MIT-licensed SDK 0.13.0 as a **development fixture** under `vendor/`, because the public npm SDK was still 0.10.0 when this was built. The runtime package does not bundle that fixture or install a private SDK copy. See `vendor/README.md` for its exact upstream commit and license. Package peers are optional for npm resolution, but the Hivekeep host must supply the required SDK at runtime.

Actual Docker-engine startup and paid/account-specific end-to-end requests require a Docker host and your credentials. They are not claimed by the offline contract tests. See [Verification record](docs/VERIFICATION.md) for the checks performed on this release.

## Primary references

- [Hivekeep plugin development](https://hivekeep.app/docs/plugins/developing/)
- [Hivekeep plugin API](https://hivekeep.app/docs/plugins/api/)
- [Hivekeep v1.10.0 SDK source](https://github.com/MarlBurroW/hivekeep/tree/v1.10.0/packages/sdk)
- [NanoGPT API documentation index](https://docs.nano-gpt.com/llms.txt)
- [NanoGPT API host selection](https://docs.nano-gpt.com/api-reference/miscellaneous/api-hosts)
- [NanoGPT management API](https://docs.nano-gpt.com/api-reference/management-api)

Each operation in the endpoint index also links to its own source reference. MIT license; the SDK fixture retains upstream attribution.
