# NanoGPT API coverage

This package provides **277 documented HTTP operations** from NanoGPT's official API reference, checked on **2026-12-09**, along with six native Hivekeep provider implementations. The catalog includes distinct HTTP methods, compatibility aliases and documented dynamic data routes. It does not count every model as a separate operation.

Every operation has a stable SDK identifier, HTTP method, upstream path, host, credential class, documentation source and relevant content-type or parameter metadata in [`src/endpoints.json`](../src/endpoints.json). `getEndpoint(id)` and `NanoGPTAPI.catalog()` expose this same catalog at runtime. The catalog is also available through the plugin's `catalog` tool and authenticated bridge `/catalog` route.

This is API coverage. The plugin cannot make an upstream model support a capability, grant missing account permissions, or make incompatible NanoGPT features work together. Live model discovery and upstream validation remain authoritative. See [NanoGPT's documentation index](https://docs.nano-gpt.com/llms.txt) and [model discovery reference](https://docs.nano-gpt.com/api-reference/endpoint/models).

## Three ways to use the integration

| Access surface | What it provides | Where it fits |
| --- | --- | --- |
| Native Hivekeep providers | Chat, embeddings, images, search, speech synthesis and transcription | Hivekeep's normal provider/model controls and agent workflows |
| Agent tools | `catalog`, `request`, and a named tool for each catalog operation | Explicit API work, native NanoGPT extensions and account administration |
| SDK and authenticated HTTP bridge | Exact payloads, multipart uploads, binary media, original headers and streaming bodies | Applications, large files, streaming clients and features outside native Hivekeep interfaces |

`toolsMode: "all"` registers the two discovery/request tools plus all 277 operation tools. `"catalog"` registers only `catalog` and `request`; `request` still reaches every catalog operation. `"off"` removes the agent tools. Registered tools are disabled by default in Hivekeep: enable the ones an agent needs through the host's tool controls. Using the two catalog/request tools can avoid exceeding a model's tool-count limit.

Account-changing calls additionally require `allowAccountWrites: true`. This setting covers the catalog's account, management, payments, teams, webhooks and authentication groups for non-GET/HEAD methods. It is **not** a spending limit: enabled generation, search, data, batch and eval operations can use the configured NanoGPT account's balance. Inference-key limits remain enforced by NanoGPT. [Authentication details](AUTHENTICATION.md) explain the separate credentials.

## Native Hivekeep behavior

The native providers implement the Hivekeep 0.13 provider interfaces. They translate between Hivekeep's native request/result types and NanoGPT's API formats.

| Provider | Included behavior | Use an API tool, SDK or bridge for |
| --- | --- | --- |
| LLM | Live model listing, streamed text/reasoning, function-tool deltas, tool results, vision images, usage/cache/reasoning counts, supported reasoning effort and native error classification | Raw Responses or Anthropic Messages contracts, native hosted tools, provider-specific content blocks, standalone decisions and combinations outside Hivekeep's chat request shape |
| Embeddings | Live embedding discovery, batched inputs, dimensional controls and ordered float vectors | Base64 embedding output, alternative request/response formats and full metadata |
| Images | Model discovery, text-to-image, image editing, model-specific settings and one native binary image result | Multiple images, complete per-image metadata, normalized `/api/v1/images`, signed-URL output and other specialized workflows |
| TTS | Live model/voice listing and a completed audio file, with supported format/voice controls | Progressive binary audio streaming, music-specific workflows and native asynchronous TTS tickets |
| STT | Audio-file upload, language and vocabulary hints, timestamps, diarization controls, native transcription results and supported asynchronous polling | Complete provider-specific transcript fields, cloning workflows and manual job management |
| Search | Direct web search mapped to Hivekeep results, supported date/domain filters and Linkup sourced answers | Provider-specific research/fetch/extract operations, raw citations, Hunter/X data, scraping and Firecrawl |

Provider settings expose JSON defaults for chat, embeddings, images, speech, transcription and search. Those JSON objects preserve additional NanoGPT fields, while the provider owns fields that must match the active Hivekeep request, such as model, messages, supplied file bytes and stream mode. For exact control over every field, call the corresponding API operation directly.

Some Hivekeep result types have less information than NanoGPT's raw response. For example, the native image result contains one image and the native TTS result contains a completed audio file. Returning all images or real-time audio requires an API tool, SDK or bridge. The raw API surface retains the additional information.

## SDK contract

The package exports the catalog, `NanoGPTAPI` and the lower-level `NanoGPTClient`. Run TypeScript examples with Bun or a TypeScript-aware Node runtime, such as `node --import tsx`, after installing development dependencies.

```ts
import { NanoGPTAPI } from './src/api.ts'

const api = new NanoGPTAPI({
  apiKey: process.env.NANOGPT_API_KEY,
  managementToken: process.env.NANOGPT_MANAGEMENT_TOKEN,
  sessionToken: process.env.NANOGPT_SESSION_TOKEN,
})

const models = await api.call('get_v1_models', {
  query: { detailed: true },
})

const response = await api.call('post_v1_chat_completions', {
  body: {
    model: 'YOUR_MODEL_ID_FROM_DISCOVERY',
    messages: [{ role: 'user', content: 'Explain this design.' }],
    stream: false,
    reasoning: { effort: 'medium' },
    // Additional model/NanoGPT fields are forwarded intact.
  },
})
```

The common call shape is:

```ts
api.call(endpointId, {
  path: { /* named placeholders, without pre-encoding */ },
  query: { /* strings, numbers, booleans, repeated arrays */ },
  body: { /* exact JSON, including unknown/nested fields */ },
  files: [/* optional multipart files */],
  rawBody: undefined, // alternate exact BodyInit; mutually exclusive with body/files
  headers: { /* vendor headers, never credentials */ },
  responseType: 'json', // optional; otherwise decode from response content type
  signal: abortController.signal,
})
```

`call()` returns parsed JSON, text or a `Uint8Array` according to the response content type. Explicit `responseType: "json"`, `"text"` or `"binary"` overrides are available. This handles native TTS responses that return either audio or a JSON job ticket. HTTP 204/205 and empty successful responses return `undefined`.

`raw()` returns the original HTTP status, headers and streaming `Response` body, including non-success statuses. Consume or cancel that body so the request can release its resources. Use it to capture `X-Request-ID` or TEE receipt headers before consuming output, stream audio/video, or process an unusual response type.

`stream()` parses text Server-Sent Events and preserves event names, IDs and JSON data, including final usage metadata. Set `body.stream: true` when the endpoint requires it. Binary speech streams use `raw()`, not the SSE parser. Byte-for-byte TEE receipts also require `raw()` or the HTTP bridge; parsing and reserializing SSE changes the signed byte sequence. See [NanoGPT streaming](https://docs.nano-gpt.com/api-reference/miscellaneous/streaming-protocol) and [TEE verification](https://docs.nano-gpt.com/api-reference/tee-verification).

### Multipart and raw requests

When `files` is supplied, `body` becomes multipart fields. Array values become repeated form fields; object values are serialized as JSON. Use the exact field name required by the endpoint, such as `file`, `image[]` or `timestamp_granularities[]`. Do not set a multipart boundary manually.

```ts
await api.call('post_v1_audio_transcriptions', {
  body: { model: 'YOUR_STT_MODEL', language: 'en' },
  files: [{
    field: 'file',
    name: 'speech.wav',
    data: new Blob([wavBytes], { type: 'audio/wav' }),
  }],
})

await api.call('post_v1_files', {
  body: { purpose: 'batch' },
  files: [{
    field: 'file',
    name: 'input.jsonl',
    mimeType: 'application/jsonl',
    text: jsonl,
  }],
})
```

Each uploaded file supplies exactly one of `data: Blob`, `dataBase64`, or `text`. Base64 must contain encoded bytes rather than a `data:` URL. Agent tools expose `dataBase64` and `text`; programmatic callers can use `Blob`. Routes supporting both JSON and multipart preserve a JSON body when no files are attached. See [transcription formats](https://docs.nano-gpt.com/api-reference/endpoint/audio-transcriptions) and [image editing](https://docs.nano-gpt.com/api-reference/endpoint/image-edits).

For compressed JSON, URL-encoded OAuth forms or already constructed multipart data, use `rawBody` with the appropriate content-type/content-encoding headers. The bridge forwards original request bytes, including compression and multipart boundaries. Credentials, host and hop-by-hop headers are managed separately. Compression availability and upstream body limits are defined by [NanoGPT's compression reference](https://docs.nano-gpt.com/api-reference/miscellaneous/request-compression).

### Job polling

`poll()` accepts read endpoints and documented POST status endpoints. It will not repeatedly submit generation jobs. Supply a completion predicate and a failure predicate appropriate to the selected API; video, TTS, STT and batch statuses are different.

```ts
const final = await api.poll('get_tts_status', {
  query: {
    runId: ticket.runId,
    model: ticket.model,
    cost: ticket.cost,
    paymentSource: ticket.paymentSource,
    isApiRequest: true,
  },
}, {
  isDone: value => value.status === 'completed',
  isFailed: value => ['error', 'failed', 'cancelled'].includes(value.status),
  intervalMs: 3_000,
  timeoutMs: 600_000,
  signal: abortController.signal,
})
```

Ticket fields are retained rather than reconstructed from a job ID alone. Video can require both `runId` and `modelSlug`; TTS uses `runId` and `model`, and cost/payment fields can affect refund handling. The v1 STT compatibility endpoint's asynchronous ticket must be translated to the native transcription-status request as described in [its reference](https://docs.nano-gpt.com/api-reference/endpoint/audio-transcriptions).

The polling default interval is 2 seconds and its default total timeout is 10 minutes. Supported interval bounds are 50–60,000 ms; the total timeout must be positive and at most 3,600,000 ms. Cancellation stops waiting and prevents further polls. A total polling deadline is separate from the client request timeout.

## Agent-tool results and HTTP bridge

The `request` tool takes an `endpoint` ID and the same `path`, `query`, `body`, `files` and vendor `headers`. Its `rawText` and `rawBase64` fields provide exact text or binary/compressed bodies. Its `resultMode` can be `auto`, `json`, `text`, `binary` or `events`.

Tools wrap the result with endpoint/status/content-type/request-ID information. Binary results use base64; SSE results are collected into an event array. The default tool result limit is **4 MiB**, and the default event limit is **10,000**. A byte-limit error or a stream result with `truncated: true` is explicit; truncated SSE output cancels the upstream stream. Use the SDK or bridge for large results and real-time streaming. These are plugin output limits, not NanoGPT's input or generation limits.

Configure a separate `bridgeToken` to expose authenticated routes under:

```text
/api/plugin-hooks/<manifest-name><upstream-path>
```

For example, with manifest name `nanogpt`, the OpenAI base URL is:

```text
http://localhost:3000/api/plugin-hooks/nanogpt/api/v1
```

The client sends the **bridge token** as its bearer credential. The server selects the separate NanoGPT credential from the operation catalog. Hivekeep's public plugin-hook mechanism does not supply authentication for these routes; this plugin validates its token before forwarding. The token must be at least 32 characters without whitespace. With no token configured, no bridge routes are registered.

The bridge preserves successful response bodies without JSON rewriting or SSE parsing. It removes cookies and transport-specific headers from upstream responses, disables response caching, does not follow redirects, and does not forward client bearer/cookie credentials upstream. Interactive OAuth consent must use NanoGPT's website directly.

Hivekeep hook routing has single-segment parameters rather than wildcard parameters. For bridge paths containing a slash-bearing model ID or dynamic `{path}`, URL-encode the **entire parameter** into one segment:

```text
/api/plugin-hooks/nanogpt/api/v1/images/models/vendor%2Fmodel%2Ftext-to-image/endpoints
```

The bridge decodes that parameter and the SDK expands its documented segments for the upstream request. SDK callers instead pass the unencoded string in `path: { modelId: "vendor/model/text-to-image" }`. See the [image endpoint discovery contract](https://docs.nano-gpt.com/api-reference/endpoint/image-api-model-endpoints).

## Feature limits and external transports

### Model-specific support

Discovery is live. Availability, context limits, prices, reasoning levels, tools, voices, input formats and sampling controls vary by model. A route existing in the catalog does not make every option valid for every model. The native lists omit entries explicitly marked unavailable. Models and prices are not frozen into this package.

Raw requests preserve NanoGPT extensions including routing/provider objects, prompt caching, reasoning, service tiers, web search, memory, inline moderation, PII redaction, key masking, BYOK, billing overrides, tracing, character IDs, structured output and Advisor. Some combinations are explicitly unsupported upstream. For example, Advisor is constrained to particular non-streaming pay-as-you-go requests, and normalized `/api/v1/images` currently rejects streaming and provider selection. See [Advisor](https://docs.nano-gpt.com/api-reference/miscellaneous/advisor), [provider selection](https://docs.nano-gpt.com/api-reference/miscellaneous/provider-selection), and the [normalized Image API](https://docs.nano-gpt.com/api-reference/image-generation).

Batch processing has three separate contracts. File-backed and inline batches support rows for Chat Completions, Responses or embeddings; native Anthropic Message Batches use their own request/results format. Rows are non-streaming, and model/endpoint restrictions apply. Inline list responses omit completed results: retrieve the individual batch. Batch deletion does not reverse billing. These behaviors come from the [Batch API reference](https://docs.nano-gpt.com/api-reference/endpoint/batches).

### Private Mode

This plugin's ordinary HTTPS transport does **not** implement NanoGPT Private Mode's local attestation and EHBP encryption. Sending a `private/*` model to normal chat does not enable it. NanoGPT provides a separate official `@nanogpt/private-mode` local proxy that verifies the enclave and encrypts/decrypts bodies. Use that proxy through a compatible OpenAI client when you need Private Mode; its localhost API is separate from this plugin's catalog routes. See the [official setup and runtime requirements](https://docs.nano-gpt.com/api-reference/miscellaneous/private-mode).

The plugin does expose documented TEE attestation and receipt APIs, which have a different trust model. Accessing those APIs is not a claim that the plugin cryptographically verifies every output.

### Tor

Tor is an external transport, not a built-in SOCKS client in this package. The SDK accepts an explicitly configured origin and custom `fetch`, so an appropriately configured Tor-aware transport can be supplied programmatically. Native Hivekeep providers use the normal API host. Only NanoGPT's documented subset of text/image routes is available on its onion service; account, batch and all media APIs are not automatically available there. Obtain the current onion address and supported subset from [NanoGPT's official API page](https://nano-gpt.com/api).

### Unspecified and future endpoints

The catalog does not invent a separate 3D API, a standalone Fusion contract, private-protocol routes, OAuth refresh/revocation, webhook-event replay, or an image recovery path merely because a related feature is mentioned elsewhere. If an upstream response supplies a signed recovery URL, an application can handle it explicitly with the SDK's raw client after validating its origin and separating its path/query. Do not attach a key to a third-party signed media URL. The underlying `NanoGPTClient` provides origin-bound raw requests for additions beyond this documented catalog.

## What has been verified

The test suite exercises every catalog operation against a mock upstream, including host/method/path and credential selection. It also checks JSON preservation, multipart/binary handling, streaming, required headers, path encoding, write controls and job cancellation. These checks verify the implementation contract without sending billable requests.

No NanoGPT account credential was provided for paid end-to-end validation. Account-specific permissions, real model output, upstream pricing, provider availability and successful Docker deployment in a particular user's installation require live validation in that environment. A mock success is not reported as a successful paid NanoGPT call.

## Endpoint inventory

The tables below are generated from the shipped catalog. **Key** means inference API key; **Management** means a separately scoped management token; **Session** means a supplied browser-session cookie; **Public + optional key** means a key is useful but optional for that route. Each operation ID links to its source reference. Request schemas, required scopes/headers and path encoding are available in `src/endpoints.json`.

| Family | HTTP operations |
| --- | ---: |
| Account and preferences | 13 |
| Speech, transcription and audio models | 7 |
| OAuth and device authentication | 11 |
| File-backed batches | 5 |
| Characters | 9 |
| Chat and completion variants | 6 |
| Search and data APIs | 57 |
| Decisions and SystemOne | 3 |
| AI content detection | 3 |
| Embeddings | 2 |
| Evals and observability | 29 |
| API feedback | 2 |
| Batch files | 5 |
| Images | 8 |
| Inline batches | 4 |
| Scoped management API | 10 |
| Context memory | 1 |
| Anthropic Message Batches | 6 |
| Anthropic Messages | 2 |
| Model discovery and routing | 9 |
| Moderation and NSFW classification | 3 |
| Deposits and payment status | 12 |
| Reranking | 2 |
| Responses API | 4 |
| Service status | 1 |
| Teams and associated account settings | 40 |
| TEE reports and receipts | 2 |
| Usage, balances and subscriptions | 5 |
| Video | 6 |
| Voice cloning | 4 |
| Webhook configuration | 6 |
| **Total** | **277** |

## Account and preferences

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_invitations_create`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/invitations/create` | Key |
| [`get_user_model_visibility`](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) | `GET /api/user/model-visibility` | Session |
| [`post_user_model_visibility`](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) | `POST /api/user/model-visibility` | Session |
| [`delete_user_provider_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `DELETE /api/user/provider-keys` | Key |
| [`get_user_provider_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `GET /api/user/provider-keys` | Key |
| [`patch_user_provider_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `PATCH /api/user/provider-keys` | Key |
| [`post_user_provider_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `POST /api/user/provider-keys` | Session |
| [`patch_user_provider_keys_session`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `PATCH /api/user/provider-keys/session` | Session |
| [`delete_user_provider_preferences`](https://docs.nano-gpt.com/api-reference/openapi.json) | `DELETE /api/user/provider-preferences` | Key |
| [`get_user_provider_preferences`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/user/provider-preferences` | Key |
| [`patch_user_provider_preferences`](https://docs.nano-gpt.com/api-reference/openapi.json) | `PATCH /api/user/provider-preferences` | Key |
| [`get_user_voice_ids`](https://docs.nano-gpt.com/api-reference/endpoint/voice-cloning) | `GET /api/user/voice-ids` | Session |
| [`post_user_voice_ids`](https://docs.nano-gpt.com/api-reference/endpoint/voice-cloning) | `POST /api/user/voice-ids` | Session |

## Speech, transcription and audio models

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_transcribe`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/transcribe` | Key |
| [`post_transcribe_status`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/transcribe/status` | Key |
| [`post_tts`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/tts` | Key |
| [`get_tts_status`](https://docs.nano-gpt.com/api-reference/endpoint/tts-status) | `GET /api/tts/status` | Key |
| [`get_v1_audio_models`](https://docs.nano-gpt.com/api-reference/endpoint/audio-models) | `GET /api/v1/audio-models` | Public + optional key |
| [`post_v1_audio_speech`](https://docs.nano-gpt.com/api-reference/endpoint/speech) | `POST /api/v1/audio/speech` | Key |
| [`post_v1_audio_transcriptions`](https://docs.nano-gpt.com/api-reference/endpoint/audio-transcriptions) | `POST /api/v1/audio/transcriptions` | Key |

## OAuth and device authentication

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_well_known_oauth_authorization_server`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `GET /.well-known/oauth-authorization-server` | Public |
| [`get_well_known_oauth_protected_resource`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `GET /.well-known/oauth-protected-resource` | Public |
| [`post_cli_login_poll`](https://docs.nano-gpt.com/integrations/cli-login) | `POST /api/cli-login/poll` | Public |
| [`post_cli_login_start`](https://docs.nano-gpt.com/integrations/cli-login) | `POST /api/cli-login/start` | Public |
| [`post_v1_auth_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `POST /api/v1/auth/keys` | Public |
| [`post_v1_auth_keys_code`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `POST /api/v1/auth/keys/code` | Key |
| [`get_auth`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `GET /auth` | Public |
| [`get_auth_md`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `GET /auth.md` | Public |
| [`get_oauth_authorize`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `GET /oauth/authorize` | Public |
| [`post_oauth_register`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `POST /oauth/register` | Public |
| [`post_oauth_token`](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) | `POST /oauth/token` | Public |

## File-backed batches

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_batches`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/v1/batches` | Key |
| [`post_v1_batches`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `POST /api/v1/batches` | Key |
| [`delete_v1_batches_batch_id`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `DELETE /api/v1/batches/{batch_id}` | Key |
| [`get_v1_batches_batch_id`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/v1/batches/{batch_id}` | Key |
| [`post_v1_batches_batch_id_cancel`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `POST /api/v1/batches/{batch_id}/cancel` | Key |

## Characters

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_character_models`](https://docs.nano-gpt.com/api-reference/endpoint/character-models) | `GET /api/v1/character-models` | Public + optional key |
| [`get_v1_characters`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `GET /api/v1/characters` | Public + optional key |
| [`post_v1_characters`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `POST /api/v1/characters` | Key |
| [`get_v1_characters_mine`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `GET /api/v1/characters/mine` | Key |
| [`delete_v1_characters_idOrSlug`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `DELETE /api/v1/characters/{idOrSlug}` | Key |
| [`get_v1_characters_idOrSlug`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `GET /api/v1/characters/{idOrSlug}` | Public + optional key |
| [`patch_v1_characters_idOrSlug`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `PATCH /api/v1/characters/{idOrSlug}` | Key |
| [`post_v1_characters_idOrSlug_report`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `POST /api/v1/characters/{idOrSlug}/report` | Key |
| [`put_v1_characters_idOrSlug_review`](https://docs.nano-gpt.com/api-reference/endpoint/characters) | `PUT /api/v1/characters/{idOrSlug}/review` | Key |

## Chat and completion variants

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_subscription_v1_chat_completions`](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) | `POST /api/subscription/v1/chat/completions` | Key |
| [`post_talk_to_gpt`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/talk-to-gpt` | Key |
| [`post_v1_chat_completions`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/chat/completions` | Public + optional key |
| [`post_v1_completions`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/completions` | Key |
| [`post_v1legacy_chat_completions`](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) | `POST /api/v1legacy/chat/completions` | Key |
| [`post_v1thinking_chat_completions`](https://docs.nano-gpt.com/api-reference/endpoint/chat-completion) | `POST /api/v1thinking/chat/completions` | Key |

## Search and data APIs

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_scrape_urls`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/scrape-urls` | Key |
| [`get_v1_data`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data` | Key |
| [`post_v1_data`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data` | Key |
| [`get_v1_data_endpoints`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/endpoints` | Key |
| [`get_v1_data_firecrawl`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/firecrawl` | Public + optional key |
| [`post_v1_data_firecrawl`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/firecrawl` | Key |
| [`get_v1_data_hunter_combined_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/combined/find` | Key |
| [`post_v1_data_hunter_combined_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/combined/find` | Key |
| [`get_v1_data_hunter_companies_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/companies/find` | Key |
| [`post_v1_data_hunter_companies_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/companies/find` | Key |
| [`get_v1_data_hunter_discover`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/discover` | Public + optional key |
| [`post_v1_data_hunter_discover`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/discover` | Key |
| [`get_v1_data_hunter_domain_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/domain-search` | Key |
| [`post_v1_data_hunter_domain_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/domain-search` | Key |
| [`get_v1_data_hunter_email_count`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/email-count` | Key |
| [`post_v1_data_hunter_email_count`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/email-count` | Key |
| [`get_v1_data_hunter_email_finder`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/email-finder` | Key |
| [`post_v1_data_hunter_email_finder`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/email-finder` | Key |
| [`get_v1_data_hunter_email_verifier`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/email-verifier` | Key |
| [`post_v1_data_hunter_email_verifier`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/email-verifier` | Key |
| [`get_v1_data_hunter_people_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/hunter/people/find` | Key |
| [`post_v1_data_hunter_people_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/hunter/people/find` | Key |
| [`get_v1_data_hunter_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `GET /api/v1/data/hunter/{path}` | Key |
| [`post_v1_data_hunter_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `POST /api/v1/data/hunter/{path}` | Key |
| [`get_v1_data_url_scrape`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/url/scrape` | Public + optional key |
| [`post_v1_data_url_scrape`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/url/scrape` | Key |
| [`get_v1_data_web_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/web/search` | Public + optional key |
| [`post_v1_data_web_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/web/search` | Key |
| [`get_v1_data_x`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/x` | Key |
| [`post_v1_data_x`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/x` | Key |
| [`get_v1_data_x_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/data/x/{path}` | Key |
| [`post_v1_data_x_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/data/x/{path}` | Key |
| [`post_v1_firecrawl`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/firecrawl` | Key |
| [`get_v1_hunter`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `GET /api/v1/hunter` | Key |
| [`post_v1_hunter`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `POST /api/v1/hunter` | Key |
| [`get_v1_hunter_combined_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/combined/find` | Key |
| [`post_v1_hunter_combined_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/combined/find` | Key |
| [`get_v1_hunter_companies_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/companies/find` | Key |
| [`post_v1_hunter_companies_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/companies/find` | Key |
| [`post_v1_hunter_discover`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/discover` | Key |
| [`get_v1_hunter_domain_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/domain-search` | Key |
| [`post_v1_hunter_domain_search`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/domain-search` | Key |
| [`get_v1_hunter_email_count`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/email-count` | Key |
| [`post_v1_hunter_email_count`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/email-count` | Key |
| [`get_v1_hunter_email_finder`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/email-finder` | Key |
| [`post_v1_hunter_email_finder`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/email-finder` | Key |
| [`get_v1_hunter_email_verifier`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/email-verifier` | Key |
| [`post_v1_hunter_email_verifier`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/email-verifier` | Key |
| [`get_v1_hunter_people_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/hunter/people/find` | Key |
| [`post_v1_hunter_people_find`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/hunter/people/find` | Key |
| [`get_v1_hunter_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `GET /api/v1/hunter/{path}` | Key |
| [`post_v1_hunter_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-extraction) | `POST /api/v1/hunter/{path}` | Key |
| [`get_v1_x`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/x` | Key |
| [`post_v1_x`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/x` | Key |
| [`get_v1_x_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `GET /api/v1/x/{path}` | Key |
| [`post_v1_x_path`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/v1/x/{path}` | Key |
| [`post_web`](https://docs.nano-gpt.com/api-reference/endpoint/data-api) | `POST /api/web` | Key |

## Decisions and SystemOne

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_decision_models`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/decision-models` | Key |
| [`post_v1_decisions`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/decisions` | Key |
| [`post_v1_systemone`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/systemone` | Key |

## AI content detection

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_v1_ai_detection`](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection) | `POST /api/v1/ai-detection` | Key |
| [`post_v1_ai_detection_image`](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection-image) | `POST /api/v1/ai-detection/image` | Key |
| [`post_v1_ai_detection_video`](https://docs.nano-gpt.com/api-reference/endpoint/ai-detection-video) | `POST /api/v1/ai-detection/video` | Key |

## Embeddings

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_embedding_models`](https://docs.nano-gpt.com/api-reference/endpoint/embedding-models) | `GET /api/v1/embedding-models` | Public + optional key |
| [`post_v1_embeddings`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/embeddings` | Key |

## Evals and observability

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_evals`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals` | Key |
| [`post_v1_evals`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals` | Key |
| [`get_v1_evals_dashboard`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/dashboard` | Key |
| [`get_v1_evals_datasets`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/datasets` | Key |
| [`post_v1_evals_datasets`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/datasets` | Key |
| [`delete_v1_evals_datasets_dataset_id`](https://docs.nano-gpt.com/api-reference/evals) | `DELETE /api/v1/evals/datasets/{dataset_id}` | Key |
| [`get_v1_evals_datasets_dataset_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/datasets/{dataset_id}` | Key |
| [`get_v1_evals_datasets_dataset_id_versions`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/datasets/{dataset_id}/versions` | Key |
| [`post_v1_evals_datasets_dataset_id_versions`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/datasets/{dataset_id}/versions` | Key |
| [`get_v1_evals_experiments`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/experiments` | Key |
| [`post_v1_evals_experiments`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/experiments` | Key |
| [`get_v1_evals_experiments_experiment_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/experiments/{experiment_id}` | Key |
| [`post_v1_evals_experiments_experiment_id_cancel`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/experiments/{experiment_id}/cancel` | Key |
| [`get_v1_evals_experiments_experiment_id_output_items`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/experiments/{experiment_id}/output_items` | Key |
| [`post_v1_evals_experiments_experiment_id_rerun`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/experiments/{experiment_id}/rerun` | Key |
| [`get_v1_evals_projects`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/projects` | Key |
| [`post_v1_evals_projects`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/projects` | Key |
| [`delete_v1_evals_projects_project_id`](https://docs.nano-gpt.com/api-reference/evals) | `DELETE /api/v1/evals/projects/{project_id}` | Key |
| [`get_v1_evals_projects_project_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/projects/{project_id}` | Key |
| [`patch_v1_evals_projects_project_id`](https://docs.nano-gpt.com/api-reference/evals) | `PATCH /api/v1/evals/projects/{project_id}` | Key |
| [`get_v1_evals_scorers`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/scorers` | Key |
| [`post_v1_evals_scorers`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/scorers` | Key |
| [`delete_v1_evals_scorers_scorer_id`](https://docs.nano-gpt.com/api-reference/evals) | `DELETE /api/v1/evals/scorers/{scorer_id}` | Key |
| [`get_v1_evals_scorers_scorer_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/scorers/{scorer_id}` | Key |
| [`get_v1_evals_traces`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/traces` | Key |
| [`get_v1_evals_traces_trace_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/traces/{trace_id}` | Key |
| [`post_v1_evals_eval_id_runs`](https://docs.nano-gpt.com/api-reference/evals) | `POST /api/v1/evals/{eval_id}/runs` | Key |
| [`get_v1_evals_eval_id_runs_run_id`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/{eval_id}/runs/{run_id}` | Key |
| [`get_v1_evals_eval_id_runs_run_id_output_items`](https://docs.nano-gpt.com/api-reference/evals) | `GET /api/v1/evals/{eval_id}/runs/{run_id}/output_items` | Key |

## API feedback

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_v1_feedback`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/feedback` | Key |
| [`get_v1_feedback_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/feedback/{id}` | Key |

## Batch files

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_files`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/v1/files` | Key |
| [`post_v1_files`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `POST /api/v1/files` | Key |
| [`delete_v1_files_file_id`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `DELETE /api/v1/files/{file_id}` | Key |
| [`get_v1_files_file_id`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/v1/files/{file_id}` | Key |
| [`get_v1_files_file_id_content`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/v1/files/{file_id}/content` | Key |

## Images

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_generate_image`](https://nano-gpt.com/api) | `POST /api/generate-image` | Key |
| [`get_v1_image_models`](https://docs.nano-gpt.com/api-reference/image-generation) | `GET /api/v1/image-models` | Public + optional key |
| [`post_v1_images`](https://docs.nano-gpt.com/api-reference/image-generation) | `POST /api/v1/images` | Key |
| [`post_v1_images_edit`](https://docs.nano-gpt.com/api-reference/image-generation) | `POST /api/v1/images/edit` | Key |
| [`post_v1_images_edits`](https://docs.nano-gpt.com/api-reference/endpoint/image-edits) | `POST /api/v1/images/edits` | Key |
| [`post_v1_images_generations`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/images/generations` | Public + optional key |
| [`get_v1_images_models`](https://docs.nano-gpt.com/api-reference/image-generation) | `GET /api/v1/images/models` | Public + optional key |
| [`get_v1_images_models_modelId_endpoints`](https://docs.nano-gpt.com/api-reference/image-generation) | `GET /api/v1/images/models/{modelId}/endpoints` | Public + optional key |

## Inline batches

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_beta_batches`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/beta/batches` | Key |
| [`post_beta_batches`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `POST /api/beta/batches` | Key |
| [`get_beta_batches_batch_id`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `GET /api/beta/batches/{batch_id}` | Key |
| [`post_beta_batches_batch_id_cancel`](https://docs.nano-gpt.com/api-reference/endpoint/batches) | `POST /api/beta/batches/{batch_id}/cancel` | Key |

## Scoped management API

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_management_v1_api_keys`](https://nano-gpt.com/management-openapi.json) | `GET /api/management/v1/api-keys` | Management |
| [`post_management_v1_api_keys`](https://nano-gpt.com/management-openapi.json) | `POST /api/management/v1/api-keys` | Management |
| [`delete_management_v1_api_keys_id`](https://nano-gpt.com/management-openapi.json) | `DELETE /api/management/v1/api-keys/{id}` | Management |
| [`get_management_v1_api_keys_id`](https://nano-gpt.com/management-openapi.json) | `GET /api/management/v1/api-keys/{id}` | Management |
| [`patch_management_v1_api_keys_id`](https://nano-gpt.com/management-openapi.json) | `PATCH /api/management/v1/api-keys/{id}` | Management |
| [`get_management_v1_model_presets`](https://nano-gpt.com/management-openapi.json) | `GET /api/management/v1/model-presets` | Management |
| [`delete_management_v1_model_presets_name`](https://nano-gpt.com/management-openapi.json) | `DELETE /api/management/v1/model-presets/{name}` | Management |
| [`get_management_v1_model_presets_name`](https://nano-gpt.com/management-openapi.json) | `GET /api/management/v1/model-presets/{name}` | Management |
| [`put_management_v1_model_presets_name`](https://nano-gpt.com/management-openapi.json) | `PUT /api/management/v1/model-presets/{name}` | Management |
| [`get_management_v1_subscription_usage`](https://nano-gpt.com/management-openapi.json) | `GET /api/management/v1/subscription/usage` | Management |

## Context memory

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_v1_memory`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/memory` | Key |

## Anthropic Message Batches

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_messages_batches`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/messages/batches` | Key |
| [`post_v1_messages_batches`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/messages/batches` | Key |
| [`delete_v1_messages_batches_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `DELETE /api/v1/messages/batches/{id}` | Key |
| [`get_v1_messages_batches_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/messages/batches/{id}` | Key |
| [`post_v1_messages_batches_id_cancel`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/messages/batches/{id}/cancel` | Key |
| [`get_v1_messages_batches_id_results`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/messages/batches/{id}/results` | Key |

## Anthropic Messages

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_v1_messages`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/messages` | Key |
| [`post_v1_messages_count_tokens`](https://docs.nano-gpt.com/api-reference/endpoint/messages-count-tokens) | `POST /api/v1/messages/count_tokens` | Key |

## Model discovery and routing

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_explore_search`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/explore/search` | Key |
| [`get_explore_text_models`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/explore/text-models` | Key |
| [`get_models`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/models` | Key |
| [`get_models_canonicalId_providers`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/models/{canonicalId}/providers` | Key |
| [`get_paid_v1_models`](https://docs.nano-gpt.com/api-reference/endpoint/models) | `GET /api/paid/v1/models` | Public + optional key |
| [`get_personalized_v1_models`](https://docs.nano-gpt.com/api-reference/endpoint/personalized-models) | `GET /api/personalized/v1/models` | Key |
| [`get_subscription_v1_models`](https://docs.nano-gpt.com/api-reference/endpoint/models) | `GET /api/subscription/v1/models` | Public + optional key |
| [`get_v1_agent_capabilities`](https://docs.nano-gpt.com/api-reference/miscellaneous/hosted-tool-search) | `GET /api/v1/agent-capabilities` | Public + optional key |
| [`get_v1_models`](https://docs.nano-gpt.com/api-reference/endpoint/models) | `GET /api/v1/models` | Public + optional key |

## Moderation and NSFW classification

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_nsfw_image`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/nsfw/image` | Key |
| [`get_v1_moderation_models`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/moderation-models` | Key |
| [`post_v1_moderations`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/moderations` | Key |

## Deposits and payment status

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_deposit_create`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/deposit/create` | Key |
| [`get_get_fiat_prices`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/get-fiat-prices` | Public |
| [`get_get_nano_price`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/get-nano-price` | Public |
| [`post_receive_nano`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/receive-nano` | Key |
| [`post_transaction_create_daimo_ticker`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/transaction/create/daimo/{ticker}` | Key |
| [`post_transaction_create_usd`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/transaction/create/usd` | Key |
| [`post_transaction_create_ticker`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/transaction/create/{ticker}` | Key |
| [`get_transaction_limits_ticker`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/transaction/limits/{ticker}` | Key |
| [`get_transaction_status_bnb_txId`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/transaction/status/bnb/{txId}` | Key |
| [`get_transaction_status_events`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/transaction/status/events` | Key |
| [`get_transaction_status_polygon_txId`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/transaction/status/polygon/{txId}` | Key |
| [`get_transaction_status_ticker_txId`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/transaction/status/{ticker}/{txId}` | Key |

## Reranking

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_v1_rerank`](https://docs.nano-gpt.com/api-reference/endpoint/rerank) | `POST /api/v1/rerank` | Key |
| [`get_v1_rerank_models`](https://docs.nano-gpt.com/api-reference/endpoint/rerank) | `GET /api/v1/rerank-models` | Key |

## Responses API

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_responses`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/responses` | Key |
| [`post_v1_responses`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/v1/responses` | Public + optional key |
| [`delete_v1_responses_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `DELETE /api/v1/responses/{id}` | Key |
| [`get_v1_responses_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/responses/{id}` | Key |

## Service status

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_status`](https://nano-gpt.com/status) | `GET /api/status` | Public |

## Teams and associated account settings

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_subscription_referral_link`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/subscription/referral-link` | Session |
| [`get_teams`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams` | Session |
| [`post_teams`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams` | Session |
| [`post_teams_invitations_accept`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/invitations/accept` | Session |
| [`get_teams_invitations_lookup`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/invitations/lookup` | Public |
| [`delete_teams_join`](https://docs.nano-gpt.com/api-reference/teams) | `DELETE /api/teams/join` | Session |
| [`post_teams_join`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/join` | Session |
| [`delete_teams_teamUuid`](https://docs.nano-gpt.com/api-reference/teams) | `DELETE /api/teams/{teamUuid}` | Session |
| [`get_teams_teamUuid`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}` | Session |
| [`patch_teams_teamUuid`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}` | Session |
| [`get_teams_teamUuid_allowed_models`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/allowed-models` | Session |
| [`patch_teams_teamUuid_allowed_models`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/allowed-models` | Session |
| [`get_teams_teamUuid_byok_settings`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/byok-settings` | Session |
| [`patch_teams_teamUuid_byok_settings`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/byok-settings` | Session |
| [`get_teams_teamUuid_invitations`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/invitations` | Session |
| [`patch_teams_teamUuid_invitations`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/invitations` | Session |
| [`post_teams_teamUuid_invitations`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/invitations` | Session |
| [`get_teams_teamUuid_invite_link`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/invite-link` | Session |
| [`post_teams_teamUuid_invite_link`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/invite-link` | Session |
| [`post_teams_teamUuid_invite_link_email`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/invite-link/email` | Session |
| [`delete_teams_teamUuid_join_requests`](https://docs.nano-gpt.com/api-reference/teams) | `DELETE /api/teams/{teamUuid}/join-requests` | Session |
| [`get_teams_teamUuid_join_requests`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/join-requests` | Session |
| [`patch_teams_teamUuid_join_requests`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/join-requests` | Session |
| [`post_teams_teamUuid_leave`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/leave` | Session |
| [`delete_teams_teamUuid_members`](https://docs.nano-gpt.com/api-reference/teams) | `DELETE /api/teams/{teamUuid}/members` | Session |
| [`get_teams_teamUuid_members`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/members` | Session |
| [`patch_teams_teamUuid_members`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/members` | Session |
| [`get_teams_teamUuid_members_self`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/members/self` | Session |
| [`patch_teams_teamUuid_members_self`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/members/self` | Session |
| [`post_teams_teamUuid_owner`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/owner` | Session |
| [`delete_teams_teamUuid_provider_keys`](https://docs.nano-gpt.com/api-reference/teams) | `DELETE /api/teams/{teamUuid}/provider-keys` | Session |
| [`get_teams_teamUuid_provider_keys`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/provider-keys` | Session |
| [`patch_teams_teamUuid_provider_keys`](https://docs.nano-gpt.com/api-reference/miscellaneous/byok) | `PATCH /api/teams/{teamUuid}/provider-keys` | Session |
| [`post_teams_teamUuid_provider_keys`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/provider-keys` | Session |
| [`post_teams_teamUuid_provider_keys_validate`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/teams/{teamUuid}/provider-keys/validate` | Session |
| [`patch_teams_teamUuid_settings`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/teams/{teamUuid}/settings` | Session |
| [`get_teams_teamUuid_usage`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/teams/{teamUuid}/usage` | Session |
| [`patch_user_default_team`](https://docs.nano-gpt.com/api-reference/teams) | `PATCH /api/user/default-team` | Session |
| [`get_user_responses_retention`](https://docs.nano-gpt.com/api-reference/teams) | `GET /api/user/responses-retention` | Session |
| [`post_user_responses_retention`](https://docs.nano-gpt.com/api-reference/teams) | `POST /api/user/responses-retention` | Session |

## TEE reports and receipts

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`get_v1_tee_attestation`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/tee/attestation` | Key |
| [`get_v1_tee_signature_requestId`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/tee/signature/{requestId}` | Key |

## Usage, balances and subscriptions

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_check_balance`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/check-balance` | Key |
| [`get_subscription_v1_usage`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/subscription/v1/usage` | Key |
| [`get_v1_subscription_usage`](https://docs.nano-gpt.com/api-reference/endpoint/subscription-usage) | `GET /api/v1/subscription/usage` | Key |
| [`get_v1_usage`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/usage` | Key |
| [`get_v1_usage_requests_request_id`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/v1/usage/requests/{request_id}` | Key |

## Video

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_generate_video`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/generate-video` | Key |
| [`get_generate_video_content`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/generate-video/content` | Key |
| [`get_generate_video_recover`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/generate-video/recover` | Key |
| [`get_generate_video_status`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/generate-video/status` | Key |
| [`get_v1_video_models`](https://docs.nano-gpt.com/api-reference/endpoint/video-models) | `GET /api/v1/video-models` | Public + optional key |
| [`get_video_status`](https://docs.nano-gpt.com/api-reference/openapi.json) | `GET /api/video/status` | Key |

## Voice cloning

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`post_voice_clone_minimax`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/voice-clone/minimax` | Key |
| [`post_voice_clone_minimax_status`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/voice-clone/minimax/status` | Key |
| [`post_voice_clone_qwen`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/voice-clone/qwen` | Key |
| [`post_voice_clone_qwen_status`](https://docs.nano-gpt.com/api-reference/openapi.json) | `POST /api/voice-clone/qwen/status` | Key |

## Webhook configuration

| Operation ID | Method and upstream path | Credential |
| --- | --- | --- |
| [`delete_teams_teamUuid_webhook`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `DELETE /api/teams/{teamUuid}/webhook` | Session |
| [`get_teams_teamUuid_webhook`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `GET /api/teams/{teamUuid}/webhook` | Session |
| [`post_teams_teamUuid_webhook`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `POST /api/teams/{teamUuid}/webhook` | Session |
| [`put_teams_teamUuid_webhook`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `PUT /api/teams/{teamUuid}/webhook` | Session |
| [`get_user_webhook_secret`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `GET /api/user/webhook-secret` | Session |
| [`post_user_webhook_secret`](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks) | `POST /api/user/webhook-secret` | Session |

