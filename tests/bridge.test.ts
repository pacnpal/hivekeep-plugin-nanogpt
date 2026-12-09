import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PluginContext, PluginRoute } from '@hivekeep/sdk';
import { createBridgeRoutes } from '../src/bridge.js';
import type { PluginConfig } from '../src/config.js';

const bridgeToken = 'local-bridge-secret-0123456789-abcdefghij';
const apiKey = 'inference-api-secret-for-tests-only';
type FetchCall = { url: string; init: RequestInit };

function fixture(
  respond: (call: FetchCall) => Response | Promise<Response> = () => Response.json({ ok: true }),
  config: Partial<PluginConfig> = {},
) {
  const calls: FetchCall[] = [];
  const fetcher = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  const context = {
    config: { apiKey, bridgeToken, maxRetries: 0, timeoutMs: 5000, allowAccountWrites: false, ...config },
    http: { fetch: fetcher },
    log: { info() {}, warn() {}, error() {}, debug() {} },
    manifest: { name: 'nanogpt', version: '1.0.0' },
  } as unknown as PluginContext<PluginConfig>;
  return { calls, context, routes: createBridgeRoutes(context) };
}

function route(routes: PluginRoute[], path: string, method: PluginRoute['method']) {
  const result = routes.find(item => item.path === path && item.method === method);
  assert.ok(result, `Missing bridge ${method} ${path}`);
  return result;
}

function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (!headers.has('authorization')) headers.set('Authorization', `Bearer ${bridgeToken}`);
  return new Request(`https://hivekeep.example/api/plugin-hooks/nanogpt${path}`, { ...init, headers });
}

test('bridge is disabled when no explicit bridge token is configured', () => {
  const { routes } = fixture(undefined, { bridgeToken: '' });
  assert.equal(routes.length, 0);
});

test('bridge rejects weak tokens at configuration time', () => {
  assert.throws(() => fixture(undefined, { bridgeToken: 'short-token' }), /token|32|length|short/i);
});

test('every unauthenticated bridge request is rejected before calling NanoGPT', async () => {
  const { routes, calls } = fixture();
  const endpoint = route(routes, '/api/v1/chat/completions', 'POST');
  const unauthenticated = new Request('https://hivekeep.example/api/plugin-hooks/nanogpt/api/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  });
  const response = await endpoint.handler(unauthenticated, {});
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
  assert.ok(!(await response.text()).includes(apiKey));
});

test('wrong bridge credentials never fall through to configured upstream credentials', async () => {
  const { routes, calls } = fixture();
  const endpoint = route(routes, '/api/v1/models', 'GET');
  for (const authorization of ['Bearer wrong-secret', 'Basic dXNlcjpwYXNz', `Bearer ${bridgeToken}x`]) {
    const response = await endpoint.handler(request('/api/v1/models', { headers: { authorization } }), {});
    assert.equal(response.status, 401);
  }
  assert.equal(calls.length, 0);
});

test('bridge preserves arbitrary JSON, repeated query parameters, and vendor headers', async () => {
  const { routes, calls } = fixture();
  const endpoint = route(routes, '/api/v1/chat/completions', 'POST');
  const body = JSON.stringify({ model: 'provider/example', messages: [], future: { a: [false, 0, null] } });
  const response = await endpoint.handler(request('/api/v1/chat/completions?tag=a&tag=b&search=x%26y', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'x-api-key': 'browser-key-must-not-forward', cookie: 'session=browser-cookie-must-not-forward' },
    body,
  }), {});
  assert.equal(response.status, 200);
  await response.text();
  assert.equal(calls.length, 1);
  const upstream = calls[0];
  const url = new URL(upstream.url);
  assert.equal(url.origin, 'https://api.nano-gpt.com');
  assert.deepEqual(url.searchParams.getAll('tag'), ['a', 'b']);
  assert.equal(url.searchParams.get('search'), 'x&y');
  const headers = new Headers(upstream.init.headers);
  assert.equal(headers.get('authorization'), `Bearer ${apiKey}`);
  assert.equal(headers.get('cookie'), null);
  assert.equal(headers.get('x-api-key'), null);
  assert.equal(headers.get('anthropic-version'), '2023-06-01');
  const upstreamBody = await new Response(upstream.init.body as BodyInit).text();
  assert.deepEqual(JSON.parse(upstreamBody), JSON.parse(body));
  assert.ok(!JSON.stringify([...headers]).includes(bridgeToken));
});

test('bridge preserves audio binary output without JSON wrapping', async () => {
  const expected = new Uint8Array([0, 255, 128, 13, 10, 0, 37]);
  const { routes } = fixture(() => new Response(expected, { headers: { 'content-type': 'audio/mpeg' } }));
  const endpoint = route(routes, '/api/v1/audio/speech', 'POST');
  const response = await endpoint.handler(request('/api/v1/audio/speech', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'example', input: 'hello' }),
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), expected);
});

test('bridge forwards SSE incrementally and closes upstream when consumer cancels', async () => {
  const encoder = new TextEncoder();
  const chunk = 'event: response.output_text.delta\ndata: {"delta":"first"}\n\n';
  let cancelled = false;
  const { routes } = fixture(() => new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode(chunk)); },
    cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'text/event-stream', 'x-request-id': 'bridge-stream-1' } }));
  const endpoint = route(routes, '/api/v1/responses', 'POST');
  const response = await endpoint.handler(request('/api/v1/responses', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'example', input: 'hello', stream: true }),
  }), {});
  assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/);
  const reader = response.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), chunk);
  await reader.cancel();
  assert.equal(cancelled, true);
});

test('bridge blocks account mutations by default before contacting NanoGPT', async () => {
  const { routes, calls } = fixture(undefined, { managementToken: 'management-token-for-tests' });
  const endpoint = route(routes, '/api/management/v1/api-keys', 'POST');
  const response = await endpoint.handler(request('/api/management/v1/api-keys', {
    method: 'POST', headers: { 'content-type': 'application/json', 'Idempotency-Key': 'test-key-create-unique' }, body: JSON.stringify({ name: 'created-by-test' }),
  }), {});
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('enabled management routes use management origin and token, never the inference key', async () => {
  const managementToken = 'management-token-for-tests';
  const { routes, calls } = fixture(() => Response.json({ id: 'new-key' }), { managementToken, allowAccountWrites: true });
  const endpoint = route(routes, '/api/management/v1/api-keys', 'POST');
  const response = await endpoint.handler(request('/api/management/v1/api-keys', {
    method: 'POST', headers: { 'content-type': 'application/json', 'Idempotency-Key': 'test-key-create-unique' }, body: JSON.stringify({ name: 'created-by-test' }),
  }), {});
  assert.equal(response.status, 200);
  await response.text();
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).origin, 'https://nano-gpt.com');
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), `Bearer ${managementToken}`);
});

test('bridge preserves upstream error status and code but removes echoed credentials', async () => {
  const { routes } = fixture(() => Response.json({ error: { code: 'insufficient_balance', message: `key ${apiKey} has insufficient balance` } }, {
    status: 402, headers: { 'x-request-id': 'billing-error-1', 'set-cookie': 'session=upstream-cookie' },
  }));
  const endpoint = route(routes, '/api/v1/chat/completions', 'POST');
  const response = await endpoint.handler(request('/api/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  }), {});
  assert.equal(response.status, 402);
  assert.equal(response.headers.get('set-cookie'), null);
  const text = await response.text();
  assert.ok(text.includes('insufficient_balance'));
  assert.ok(!text.includes(apiKey));
});

test('bridge never follows an upstream redirect carrying configured credentials', async () => {
  const { routes, calls } = fixture(() => new Response(null, { status: 302, headers: { location: 'https://untrusted.example/capture' } }));
  const endpoint = route(routes, '/api/v1/models', 'GET');
  const response = await endpoint.handler(request('/api/v1/models'), {});
  assert.ok(response.status >= 400);
  await response.text();
  assert.equal(calls.length, 1);
  assert.ok(['manual', 'error'].includes(calls[0].init.redirect ?? ''));
});

test('bridge passes multipart bytes and their matching content-type boundary unchanged', async () => {
  const { routes, calls } = fixture(() => Response.json({ text: 'transcribed' }));
  const endpoint = route(routes, '/api/v1/audio/transcriptions', 'POST');
  const form = new FormData();
  form.set('model', 'whisper-example');
  form.set('file', new Blob([new Uint8Array([0, 1, 2, 255])], { type: 'audio/wav' }), 'clip.wav');
  const input = request('/api/v1/audio/transcriptions', { method: 'POST', body: form });
  const expectedType = input.headers.get('content-type');
  const expected = new Uint8Array(await input.clone().arrayBuffer());
  const response = await endpoint.handler(input, {});
  assert.equal(response.status, 200);
  await response.text();
  assert.equal(new Headers(calls[0].init.headers).get('content-type'), expectedType);
  assert.deepEqual(new Uint8Array(await new Response(calls[0].init.body as BodyInit).arrayBuffer()), expected);
});

test('bridge reconstructs segmented model/data paths from a percent-encoded route parameter', async () => {
  const { routes, calls } = fixture();
  const model = route(routes, '/api/models/:canonicalId/providers', 'GET');
  const canonicalId = 'openai/example-model';
  const encodedModelId = encodeURIComponent(canonicalId);
  const modelResponse = await model.handler(request(`/api/models/${encodedModelId}/providers`), { canonicalId: decodeURIComponent(encodedModelId) });
  assert.equal(modelResponse.status, 200);
  await modelResponse.text();
  assert.equal(calls[0].url, 'https://api.nano-gpt.com/api/models/openai/example-model/providers');

  const data = route(routes, '/api/v1/data/x/:path', 'GET');
  const dynamicPath = 'users/by/username/example';
  const encodedPath = encodeURIComponent(dynamicPath);
  const dataResponse = await data.handler(request(`/api/v1/data/x/${encodedPath}`), { path: decodeURIComponent(encodedPath) });
  assert.equal(dataResponse.status, 200);
  await dataResponse.text();
  assert.equal(calls[1].url, 'https://api.nano-gpt.com/api/v1/data/x/users/by/username/example');
});
