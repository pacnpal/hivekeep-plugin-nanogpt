import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NanoGPTClient, NanoGPTError } from '../src/client.js';

type FetchCall = { url: string; init: RequestInit };

function mockFetch(respond: (call: FetchCall, index: number) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fetcher = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return respond(call, calls.length - 1);
  }) as typeof fetch;
  return { fetcher, calls };
}

function json(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', ...headers } });
}

function bytesStream(parts: Uint8Array[], onCancel?: () => void) {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < parts.length) controller.enqueue(parts[index++]);
      else controller.close();
    },
    cancel() { onCancel?.(); },
  });
}

const encoder = new TextEncoder();
const key = 'test-NANOGPT-inference-secret-never-real';

test('preserves every nested and future JSON field without rebuilding a request', async () => {
  const payload = {
    model: 'vendor/model:caching',
    messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } }] }],
    tools: [{ type: 'function', function: { name: 'example', parameters: { type: 'object', additionalProperties: false } } }],
    tool_choice: { type: 'function', function: { name: 'example' } },
    reasoning: { effort: 'high', exclude: false },
    provider: { order: ['one', 'two'], allow_fallbacks: false },
    future_vendor_field: { nested: [false, 0, null, ''], enabled: true },
  };
  const { fetcher, calls } = mockFetch(() => json({ id: 'completion-1', extra_output: 'kept' }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const result = await client.request('/api/v1/chat/completions', { json: payload });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.nano-gpt.com/api/v1/chat/completions');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), payload);
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), `Bearer ${key}`);
  assert.match(new Headers(calls[0].init.headers).get('content-type') ?? '', /application\/json/i);
  assert.equal(result.extra_output, 'kept');
});

test('encodes query values instead of interpreting them as URLs or extra parameters', async () => {
  const { fetcher, calls } = mockFetch(() => json({ data: [] }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await client.request('/api/v1/models', { query: { search: 'a/b ?&+😀', detailed: true, limit: 20 } });
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, '/api/v1/models');
  assert.equal(url.searchParams.get('search'), 'a/b ?&+😀');
  assert.equal(url.searchParams.get('detailed'), 'true');
  assert.equal(url.searchParams.get('limit'), '20');
  assert.equal(calls[0].init.method, 'GET');
});

test('routes web-origin requests independently of inference requests', async () => {
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await client.request('/api/subscription/usage', { origin: 'web' });
  assert.equal(new URL(calls[0].url).origin, 'https://nano-gpt.com');
});

test('management credentials never silently become inference credentials', async () => {
  const management = 'test-management-secret';
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, managementToken: management, fetch: fetcher });
  await client.request('/api/v1/models');
  await client.request('/api/subscription/usage', { auth: 'management', origin: 'web' });
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), `Bearer ${key}`);
  const managementHeaders = new Headers(calls[1].init.headers);
  assert.equal(managementHeaders.get('authorization'), `Bearer ${management}`);
  assert.ok(!JSON.stringify([...managementHeaders]).includes(key));
});

test('public requests do not attach any configured credential', async () => {
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, managementToken: 'management-only', sessionToken: 'session-only', fetch: fetcher });
  await client.request('/api/v1/models', { auth: 'none' });
  const headers = new Headers(calls[0].init.headers);
  assert.equal(headers.get('authorization'), null);
  assert.equal(headers.get('x-api-key'), null);
  assert.equal(headers.get('cookie'), null);
});

test('explicit session authentication forwards the complete configured cookie header', async () => {
  const session = 'session=explicit-session-value; account=explicit-account-value';
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, sessionToken: session, fetch: fetcher });
  await client.request('/api/account/settings', { auth: 'session', origin: 'web' });
  const headers = new Headers(calls[0].init.headers);
  assert.equal(headers.get('cookie'), session);
  assert.equal(headers.get('authorization'), null);
  assert.equal(headers.get('x-api-key'), null);
});

test('call-specific headers cannot overwrite configured authentication', async () => {
  const overrides: HeadersInit[] = [
    { Authorization: 'Bearer untrusted-override' },
    { Cookie: 'session=untrusted-override' },
    { 'X-Api-Key': 'untrusted-override' },
  ];
  for (const headers of overrides) {
    const { fetcher, calls } = mockFetch(() => json({ ok: true }));
    const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
    await assert.rejects(client.request('/api/v1/models', { headers }));
    assert.equal(calls.length, 0);
  }
});

test('requires a credential before sending an authenticated request', async () => {
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ fetch: fetcher });
  await assert.rejects(client.request('/api/v1/chat/completions', { json: { model: 'example', messages: [] } }), /key|credential|token/i);
  assert.equal(calls.length, 0);
});

test('management and session routes require their own configured credentials', async () => {
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  for (const auth of ['management', 'session'] as const) {
    await assert.rejects(client.request('/api/account/settings', { auth, origin: 'web' }), /key|credential|token|session|cookie/i);
  }
  assert.equal(calls.length, 0);
});

test('supports multipart upload without hard-coding a boundary or content type', async () => {
  const { fetcher, calls } = mockFetch(() => json({ text: 'transcribed' }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const form = new FormData();
  form.set('model', 'whisper-example');
  form.set('file', new Blob([new Uint8Array([0, 1, 2, 255])], { type: 'audio/wav' }), 'clip.wav');
  const result = await client.request('/api/v1/audio/transcriptions', { method: 'POST', body: form });
  assert.equal(calls[0].init.body, form);
  assert.equal(new Headers(calls[0].init.headers).get('content-type'), null);
  assert.equal(result.text, 'transcribed');
});

test('returns exact binary bytes without JSON or text conversion', async () => {
  const expected = new Uint8Array([0, 255, 127, 128, 10, 13, 1]);
  const { fetcher } = mockFetch(() => new Response(expected, { headers: { 'content-type': 'audio/mpeg' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const value = await client.request('/api/v1/audio/speech', { json: { input: 'hello', model: 'tts-example' }, responseType: 'binary' });
  const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value);
  assert.deepEqual(bytes, expected);
});

test('raw responses preserve content type, status, and body for bridge streaming', async () => {
  const { fetcher } = mockFetch(() => new Response('event: update\ndata: {"ok":true}\n\n', {
    status: 202,
    headers: { 'content-type': 'text/event-stream', 'x-request-id': 'request-raw-1' },
  }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const response = await client.raw('/api/v1/responses', { json: { model: 'example', input: 'hello', stream: true } });
  assert.equal(response.status, 202);
  assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/);
  assert.equal(response.headers.get('x-request-id'), 'request-raw-1');
  assert.match(await response.text(), /event: update/);
});

test('retries GET throttling and temporary upstream failure without changing request', async () => {
  const { fetcher, calls } = mockFetch((_, index) => index < 2
    ? json({ error: { message: 'try again', code: 'temporary' } }, index === 0 ? 429 : 503, { 'retry-after': '0' })
    : json({ data: [{ id: 'works' }] }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 2, timeoutMs: 5000 });
  const result = await client.request('/api/v1/models', { query: { detailed: true } });
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map(call => call.url)).size, 1);
  assert.equal(result.data[0].id, 'works');
});

test('never automatically retries a billed generation POST after upstream errors', async () => {
  const { fetcher, calls } = mockFetch(() => json({ error: { message: 'ambiguous upstream failure' } }, 503, { 'retry-after': '0' }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 3 });
  await assert.rejects(client.request('/api/v1/chat/completions', { json: { model: 'example', messages: [] } }));
  assert.equal(calls.length, 1, 'POST replay could bill twice');
});

test('never automatically retries a mutation after a network failure', async () => {
  const { fetcher, calls } = mockFetch(() => { throw new TypeError('fetch failed after sending bytes'); });
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 3 });
  await assert.rejects(client.request('/api/presets/example', { method: 'PATCH', json: { name: 'renamed' } }));
  assert.equal(calls.length, 1);
});

test('does not retry definitive authentication or validation failures', async () => {
  for (const status of [400, 401, 403, 404, 422]) {
    const { fetcher, calls } = mockFetch(() => json({ error: { message: 'definitive failure' } }, status));
    const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 3 });
    await assert.rejects(client.request('/api/v1/models'));
    assert.equal(calls.length, 1, `status ${status}`);
  }
});

test('preserves useful HTTP failure metadata while redacting all configured secrets', async () => {
  const management = 'test-management-token-for-redaction';
  const session = 'test-session-token-for-redaction';
  const { fetcher } = mockFetch(() => json({ error: { message: `bad key ${key}; management=${management}; session=${session}`, code: 'invalid_api_key' } }, 401, {
    'x-request-id': 'request-failure-1',
    'retry-after': '2',
  }));
  const client = new NanoGPTClient({ apiKey: key, managementToken: management, sessionToken: session, fetch: fetcher });
  await assert.rejects(client.request('/api/v1/models'), (error: unknown) => {
    assert.ok(error instanceof NanoGPTError);
    assert.equal(error.status, 401);
    assert.equal(error.code, 'invalid_api_key');
    assert.equal(error.requestId, 'request-failure-1');
    assert.equal(error.retryAfterMs, 2000);
    const serialized = String(error) + JSON.stringify(error) + error.stack;
    for (const secret of [key, management, session]) assert.ok(!serialized.includes(secret));
    return true;
  });
});

test('redacts credentials from network exception messages as well as HTTP bodies', async () => {
  const { fetcher } = mockFetch(() => { throw new TypeError(`upstream rejected ${key}`); });
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 0 });
  await assert.rejects(client.request('/api/v1/models'), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.ok(!(String(error) + JSON.stringify(error) + error.stack).includes(key));
    return true;
  });
});

test('redacts individual session cookie values when an upstream error echoes only a value', async () => {
  const secret = 'session-cookie-value-for-redaction';
  const { fetcher } = mockFetch(() => json({ error: { message: `session ${secret} has expired` } }, 401));
  const client = new NanoGPTClient({ sessionToken: `session=${secret}; account=test-account`, fetch: fetcher });
  await assert.rejects(client.request('/api/account/settings', { auth: 'session', origin: 'web' }), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.ok(!(String(error) + JSON.stringify(error) + error.stack).includes(secret));
    return true;
  });
});

test('keeps caller headers such as Anthropic version and idempotency identifiers', async () => {
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await client.request('/api/v1/messages', {
    json: { model: 'example', messages: [], max_tokens: 100 },
    headers: { 'anthropic-version': '2023-06-01', 'anthropic-beta': 'example-beta', 'idempotency-key': 'unique-operation-1' },
  });
  const headers = new Headers(calls[0].init.headers);
  assert.equal(headers.get('anthropic-version'), '2023-06-01');
  assert.equal(headers.get('anthropic-beta'), 'example-beta');
  assert.equal(headers.get('idempotency-key'), 'unique-operation-1');
});

test('does not follow credential-bearing redirects to arbitrary upstream destinations', async () => {
  const { fetcher, calls } = mockFetch(() => new Response(null, { status: 302, headers: { location: 'https://untrusted.example/collect' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await assert.rejects(client.request('/api/v1/models'));
  assert.equal(calls.length, 1);
  assert.ok(['manual', 'error'].includes(calls[0].init.redirect ?? ''), 'HTTP redirects must not forward credentials to another origin');
});

test('rejects origin overrides, malformed absolute paths, and traversal before fetch', async () => {
  const badPaths = [
    'https://untrusted.example/steal',
    '//untrusted.example/steal',
    '/\\untrusted.example/steal',
    '/api/../admin',
    '/api/%2e%2e/admin',
    '/api/v1/models#private',
  ];
  for (const path of badPaths) {
    const { fetcher, calls } = mockFetch(() => json({ ok: true }));
    const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
    await assert.rejects(client.request(path), `unsafe path ${path}`);
    assert.equal(calls.length, 0, `unsafe path ${path}`);
  }
});

test('allows an encoded slash inside an opaque provider/model identifier', async () => {
  const { fetcher, calls } = mockFetch(() => json({ providers: [] }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await client.request('/api/v1/models/openai%2Fgpt-example/providers');
  assert.equal(new URL(calls[0].url).pathname, '/api/v1/models/openai%2Fgpt-example/providers');
});

test('parses arbitrary UTF-8 byte boundaries, CRLF records, comments, and event IDs', async () => {
  const text = ': heartbeat\r\n\r\nevent: response.output_text.delta\r\nid: event-1\r\ndata: {"delta":"hé😀"}\r\n\r\ndata: {"usage":{"total_tokens":3}}\r\n\r\ndata: [DONE]\r\n\r\ndata: {"ignored":true}\r\n\r\n';
  const bytes = encoder.encode(text);
  const chunks = [...bytes].map(byte => new Uint8Array([byte]));
  const { fetcher } = mockFetch(() => new Response(bytesStream(chunks), { headers: { 'content-type': 'text/event-stream' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const events = [];
  for await (const event of client.stream('/api/v1/responses', { json: { input: 'hello', stream: true } })) events.push(event);
  assert.equal(events.length, 2);
  assert.equal(events[0].event, 'response.output_text.delta');
  assert.equal(events[0].id, 'event-1');
  assert.equal(events[0].data.delta, 'hé😀');
  assert.equal(events[1].data.usage.total_tokens, 3);
});

test('joins multiline SSE data fields before JSON decoding and flushes a final record', async () => {
  const text = 'data: {"value":\ndata: "multiline"}\n\ndata: {"last":true}\n\n';
  const { fetcher } = mockFetch(() => new Response(bytesStream([encoder.encode(text)]), { headers: { 'content-type': 'text/event-stream' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const events = [];
  for await (const event of client.stream('/api/v1/chat/completions', { json: { stream: true } })) events.push(event);
  assert.equal(events.length, 2);
  assert.deepEqual(events[0].data, { value: 'multiline' });
  assert.deepEqual(events[1].data, { last: true });
});

test('throws upstream streaming errors instead of reporting a successful truncated response', async () => {
  const text = 'data: {"choices":[{"delta":{"content":"partial"}}]}\n\nevent: error\ndata: {"error":{"message":"quota exhausted","code":"insufficient_quota"}}\n\n';
  const { fetcher } = mockFetch(() => new Response(bytesStream([encoder.encode(text)]), { headers: { 'content-type': 'text/event-stream' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  const events = [];
  await assert.rejects(async () => {
    for await (const event of client.stream('/api/v1/chat/completions', { json: { stream: true } })) events.push(event);
  }, /quota|insufficient/i);
  assert.equal(events.length, 1);
});

test('cancels an upstream stream when its consumer stops early', async () => {
  let cancelled = false;
  const { fetcher } = mockFetch(() => new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode('data: {"value":1}\n\n')); },
    cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'text/event-stream' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  for await (const _event of client.stream('/api/v1/responses', { json: { stream: true } })) break;
  assert.equal(cancelled, true);
});

test('already-aborted requests never start network work', async () => {
  const abort = new AbortController();
  abort.abort(new DOMException('cancelled by user', 'AbortError'));
  const { fetcher, calls } = mockFetch(() => json({ ok: true }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await assert.rejects(client.request('/api/v1/models', { signal: abort.signal }), /cancel|abort/i);
  assert.equal(calls.length, 0);
});

test('request timeout stays active while reading a stalled response body', async () => {
  let aborted = false;
  const { fetcher } = mockFetch(({ init }) => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      init.signal?.addEventListener('abort', () => {
        aborted = true;
        controller.error(init.signal?.reason ?? new DOMException('aborted', 'AbortError'));
      }, { once: true });
    },
  }), { headers: { 'content-type': 'application/json' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, timeoutMs: 30, maxRetries: 0 });
  await assert.rejects(client.request('/api/v1/models'), /time|abort|deadline/i);
  assert.equal(aborted, true);
});

test('caller cancellation aborts a stream after data has already arrived', async () => {
  const abort = new AbortController();
  let received = 0;
  let aborted = false;
  const { fetcher } = mockFetch(({ init }) => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"value":1}\n\n'));
      init.signal?.addEventListener('abort', () => {
        aborted = true;
        controller.error(init.signal?.reason ?? new DOMException('aborted', 'AbortError'));
      }, { once: true });
    },
  }), { headers: { 'content-type': 'text/event-stream' } }));
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher });
  await assert.rejects(async () => {
    for await (const _event of client.stream('/api/v1/chat/completions', { json: { stream: true }, signal: abort.signal })) {
      received++;
      abort.abort(new DOMException('cancelled by user', 'AbortError'));
    }
  }, /abort|cancel/i);
  assert.equal(received, 1);
  assert.equal(aborted, true);
});

test('abort interrupts a long Retry-After wait without retrying', async () => {
  const abort = new AbortController();
  const { fetcher, calls } = mockFetch(() => {
    setTimeout(() => abort.abort(new DOMException('cancelled by user', 'AbortError')), 20);
    return json({ error: { message: 'rate limited' } }, 429, { 'retry-after': '60' });
  });
  const client = new NanoGPTClient({ apiKey: key, fetch: fetcher, maxRetries: 2, timeoutMs: 5000 });
  const started = Date.now();
  await assert.rejects(client.request('/api/v1/models', { signal: abort.signal }), /cancel|abort/i);
  assert.equal(calls.length, 1);
  assert.ok(Date.now() - started < 2000, 'aborted retries must promptly release resources');
});
