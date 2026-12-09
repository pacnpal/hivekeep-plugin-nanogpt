# Authentication and access

NanoGPT has three distinct upstream credential classes. This plugin keeps them separate and selects the required credential from the endpoint catalog. A fourth credential, the bridge token, controls access to the plugin's optional HTTP bridge.

| Plugin setting | Environment fallback | Used for | Sent upstream as |
| --- | --- | --- | --- |
| `apiKey` | `NANOGPT_API_KEY` | Inference, media, data APIs, batches, evals and API-key account reads | `Authorization: Bearer <key>` |
| `managementToken` | `NANOGPT_MANAGEMENT_TOKEN` | Scoped usage, inference-key management and model presets | `Authorization: Bearer <management token>` |
| `sessionToken` | `NANOGPT_SESSION_TOKEN` | Documented browser-session-only account/team operations | Complete `Cookie` header |
| `bridgeToken` | `NANOGPT_BRIDGE_TOKEN` | Authenticate callers of this plugin's HTTP bridge | Never forwarded to NanoGPT |

Values entered in Hivekeep plugin settings take precedence over environment fallbacks. These settings are marked secret in the manifest. A native provider can also have its own `apiKey`; that overrides the shared key for that configured provider only. Agent API tools and the HTTP bridge use the shared plugin credential, not an individual provider's override.

The standalone SDK reads credentials from constructor options. Environment fallback is part of plugin configuration; pass `process.env.NANOGPT_API_KEY` explicitly when constructing `NanoGPTAPI` or `NanoGPTClient` in your own program.

## Inference API key

Create a key through [NanoGPT's API page](https://nano-gpt.com/api). New keys use `sk-nano-...`; older UUID-format keys are also supported. The plugin sends the key in an authorization header to the documented host. NanoGPT also accepts `x-api-key`, but the plugin uses bearer authentication consistently. See the [official authentication reference](https://docs.nano-gpt.com/authentication).

The main inference origin is `https://api.nano-gpt.com`, with OpenAI-compatible routes under `/api/v1`. Native audio, video and several other APIs use paths under `/api`. The website origin remains necessary for the management, browser-session, authentication and payment routes that explicitly name it. This distinction is stored per operation rather than inferred from a common `/v1` prefix. See [host guidance](https://docs.nano-gpt.com/api-reference/miscellaneous/api-hosts).

Models, prices and features are discovered using the relevant model-list APIs. Some catalogs are public; successfully listing them does **not** establish that a supplied key can make paid requests. Public catalog operations marked `optionalAuth` attach an available inference key so account-specific pricing and visibility remain available.

NanoGPT enforces the key's scopes, model/provider allowlists, IP/origin policies, expiry and billing limits. In particular:

- A key's **Subscription only** setting is what prevents balance spending outside its allowance. A URL containing `/subscription/v1` does not provide that guarantee.
- Explicit provider selection or other NanoGPT routing features can affect billing eligibility.
- Batch usage is billed from balance under NanoGPT's batch contract.
- App-specific OAuth keys can carry narrower scopes than a user-created inference key. A permission error on one route does not prove the key is invalid for every route.

See [billing override and key settings](https://docs.nano-gpt.com/api-reference/miscellaneous/billing-override), [provider selection](https://docs.nano-gpt.com/api-reference/miscellaneous/provider-selection), and [Batch API billing](https://docs.nano-gpt.com/api-reference/endpoint/batches).

## Management token

Create a dedicated token in NanoGPT **Settings → Security → Management API tokens**. Management tokens start with `sk-nano-mgmt-` and authenticate only the management API. An inference key cannot replace one, and a management token cannot run models.

| Scope | Operations enabled |
| --- | --- |
| `usage:read` | Read personal subscription quota at `/api/management/v1/subscription/usage` |
| `api_keys:read` | List and inspect inference-key metadata |
| `api_keys:write` | Create, update and revoke inference keys; includes the corresponding read permission |
| `model_presets:read` | List/read API-managed model presets |
| `model_presets:write` | Create, replace and delete API-managed presets; includes the corresponding read permission |

Key-management scopes do not imply `usage:read`. The catalog records each operation's required scope. Missing or insufficient scopes are returned by NanoGPT; the plugin does not substitute a broader credential.

Creating a key requires an **`Idempotency-Key`** header. The plugin checks that it is present before making the request. Use a distinct value per intended creation, and reuse the same value and exact body only when intentionally replaying that creation. The new secret may be returned on creation or its exact replay; metadata list/read/update calls do not return it. Treat a successful key-creation result as a credential, not a shareable diagnostic log.

```ts
const api = new NanoGPTAPI({
  managementToken: process.env.NANOGPT_MANAGEMENT_TOKEN,
  allowAccountWrites: true,
})

const created = await api.call('post_management_v1_api_keys', {
  headers: { 'Idempotency-Key': 'your-unique-operation-id' },
  body: { name: 'Your application' },
})
```

The code above is an explicit key-creation example; the plugin does not create a key at startup. Consult the [Management API](https://docs.nano-gpt.com/api-reference/management-api) and [management OpenAPI contract](https://nano-gpt.com/management-openapi.json) for the current fields and scopes.

## Browser-session operations

The `sessionToken` setting is the **entire Cookie header from your own NanoGPT session**, not a bearer token or only a cookie's value. It is optional. Ordinary inference and management do not require it.

Documented session-only operations include team administration, user response retention and visible-model preferences, saved voice IDs, webhook-secret configuration, team webhooks and certain owner-only BYOK changes. The catalog routes them to the website origin and sends only the session credential. It does not send the inference or management token on those requests.

Session validity is controlled by NanoGPT. Some operations require owner/admin membership or a recent owner identity check in addition to a session. Those requirements remain in force; a configured cookie does not bypass them. An expired or insufficient session produces NanoGPT's normal error. The plugin has no browser-cookie harvesting, automatic session refresh or owner-confirmation bypass.

API-key BYOK access has narrower behavior than owner-session access: key-authenticated listing, deletion and supported routing-setting changes are available, while adding/replacing a provider key can require owner login. See [BYOK](https://docs.nano-gpt.com/api-reference/miscellaneous/byok), [Teams](https://docs.nano-gpt.com/api-reference/teams), [saved voice IDs](https://docs.nano-gpt.com/api-reference/endpoint/voice-cloning), and [webhook setup](https://docs.nano-gpt.com/api-reference/miscellaneous/webhooks).

## Account-change control

`allowAccountWrites` defaults to `false`. Enable it when you intend to use account/key/preset changes, payment creation, team membership, webhook settings, BYOK configuration or credential-creation flows. The gate covers non-GET/HEAD methods in the catalog's account, management, payments, teams, webhooks and auth groups.

This is a local capability switch in addition to NanoGPT authorization. It does not add upstream scopes, change team roles or satisfy a browser owner-check. It also does not block inference charges or replace NanoGPT spend limits. Read access remains dependent on the appropriate configured credential.

A disabled operation fails with `ACCOUNT_WRITES_DISABLED` before any upstream request. Missing credentials fail with `MISSING_CREDENTIAL` instead of silently trying another credential class. The named tools remain in the catalog so their availability and requirements are discoverable.

## HTTP bridge authentication

The bridge is disabled until `bridgeToken` is configured. Generate an independent random value, separate from every NanoGPT credential:

```sh
openssl rand -hex 32
```

Use that value as the bridge token in plugin settings, or supply it through `NANOGPT_BRIDGE_TOKEN`. The plugin requires at least 32 characters without whitespace. Do not use a NanoGPT key as this token.

With manifest name `nanogpt`, the bridge routes are:

```text
/api/plugin-hooks/nanogpt/catalog
/api/plugin-hooks/nanogpt/api/v1/chat/completions
/api/plugin-hooks/nanogpt/api/v1/responses
/api/plugin-hooks/nanogpt/api/v1/messages
```

An OpenAI-compatible client uses:

```text
Base URL: http://localhost:3000/api/plugin-hooks/nanogpt/api/v1
API key: your bridge token
```

The actual scheme/host/port is your Hivekeep deployment. Use the deployment's HTTPS address when the client is not on the same trusted local connection.

```sh
curl "$HIVEKEEP_URL/api/plugin-hooks/nanogpt/catalog" \
  -H "Authorization: Bearer $NANOGPT_BRIDGE_TOKEN"
```

The plugin authenticates the caller with a constant-time token comparison before any upstream request. Caller authorization, cookies, host and hop-by-hop headers are removed; upstream credentials come from configured secrets selected by catalog metadata. Vendor headers such as `anthropic-version` or `Idempotency-Key` pass through. Upstream cookies are not returned to callers, and responses are marked `no-store`.

Anyone holding the bridge token can call the bridge operations allowed by its configured credentials and account-change switch. There is no per-caller NanoGPT account selection or per-user token map. Use separate instances/credentials when separate account access is required. Hivekeep hook routes are public at the host layer, so this plugin's token check is essential; the regular Hivekeep browser login is not the bridge credential. This behavior follows the [Hivekeep plugin-route contract](https://hivekeep.app/docs/plugins/api/).

## OAuth and CLI device login

The API surface includes OAuth metadata, client registration, PKCE code exchange, downstream key codes, and CLI device start/poll operations. It does not implement an automatic Hivekeep OAuth sign-in button. You can drive these flows explicitly using the API tools or SDK and a browser for NanoGPT's consent page.

The public metadata and registration/exchange endpoints do not receive ambient inference, management or session credentials. A downstream key-code creation request is different: its documented contract requires an eligible source inference key. Account-changing auth calls remain behind `allowAccountWrites`.

For PKCE, the application generates and retains its verifier/state, sends the user to NanoGPT's consent page, verifies the callback state, and exchanges the returned code. The token endpoint accepts JSON or URL-encoded form input. The resulting OAuth access token is an app-specific inference API key, which can be stored as `apiKey` after the user completes consent. Keep authorization codes, verifiers and returned credentials out of logs.

Device login returns a verification URL and a separate polling secret. The user must approve the URL in their browser. Poll with the returned interval and stop on success, expiry or cancellation. The plugin never approves a login on the user's behalf.

NanoGPT's current documented OAuth flow does not issue refresh tokens or expose a token-revocation endpoint. Account owners can disable, delete or expire the generated API key. See [OAuth PKCE](https://docs.nano-gpt.com/api-reference/miscellaneous/oauth-pkce) and [CLI device login](https://docs.nano-gpt.com/integrations/cli-login).

## Errors, retries and diagnostics

The transport preserves upstream HTTP status, error code, request ID and applicable `Retry-After` information. It redacts configured credentials from error messages/details, including individual session-cookie values. The SDK blocks per-request authorization/cookie overrides; set credentials in its constructor or in plugin settings.

Read retries apply only to GET/HEAD requests and selected temporary HTTP/network failures. Inference POSTs, updates, deletes and credential/payment creation are not automatically replayed. A connection failure after sending a request can leave its upstream outcome uncertain; use the returned request/job identifier and relevant status or billing API when available rather than blindly resubmitting.

For streaming work, record `X-Request-ID` before reading the body through `raw()` or the HTTP bridge. NanoGPT's request-billing endpoint can report recorded primary charges for its documented retention window, but billing may arrive later; no record is not proof of no charge. See [error handling](https://docs.nano-gpt.com/api-reference/miscellaneous/error-handling), [streaming](https://docs.nano-gpt.com/api-reference/miscellaneous/streaming-protocol), and [request billing](https://docs.nano-gpt.com/api-reference/endpoint/request-billing).

The shipped tests use explicit fake credentials and mock upstreams. They do not sign in to an account, create keys, create deposits or make paid model requests.
