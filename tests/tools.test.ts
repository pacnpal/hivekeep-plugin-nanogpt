import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { asSchema, type PluginContext, type ToolExecutionContext, type ToolRegistration } from '@hivekeep/sdk';
import { createTools } from '../src/tools.js';
import { ENDPOINTS } from '../src/endpoints.js';
import type { PluginConfig } from '../src/config.js';

const apiKey = 'tool-inference-secret-for-tests';
type FetchCall = { url: URL; init: RequestInit };

function fixture(
  respond: (call: FetchCall, index: number) => Response | Promise<Response> = () => Response.json({ ok: true }),
  config: Partial<PluginConfig> = {},
) {
  const calls: FetchCall[] = [];
  const ctx = {
    config: { apiKey, managementToken: 'tool-management-secret', timeoutMs: 5000, maxRetries: 0, toolsMode: 'all', ...config },
    http: { fetch: async (url: string, init: RequestInit = {}) => {
      const call = { url: new URL(url), init };
      calls.push(call);
      return respond(call, calls.length - 1);
    } },
    log: { info() {}, warn() {}, error() {}, debug() {} },
    manifest: { name: 'nanogpt', version: '1.0.0' },
  } as unknown as PluginContext<PluginConfig>;
  return { calls, tools: createTools(ctx) };
}

async function invoke(tools: Record<string, ToolRegistration>, name: string, args: unknown, abortSignal?: AbortSignal): Promise<any> {
  assert.ok(tools[name], `Missing tool ${name}`);
  const definition = tools[name].create({} as ToolExecutionContext);
  const schema = definition.inputSchema as { parse(value: unknown): unknown };
  const parsed = schema.parse(args);
  assert.ok(definition.execute);
  return definition.execute(parsed, { abortSignal });
}

test('registers every endpoint with a valid host-prefixed name and a usable native tool schema', () => {
  const { tools } = fixture();
  assert.equal(Object.keys(tools).length, ENDPOINTS.length + 2);
  assert.equal(new Set(Object.keys(tools)).size, ENDPOINTS.length + 2);
  for (const endpoint of ENDPOINTS) assert.ok(tools[endpoint.toolName], endpoint.id);
  for (const [name, registration] of Object.entries(tools)) {
    assert.match(name, /^[a-zA-Z0-9_-]+$/);
    assert.ok(`plugin_nanogpt_${name}`.length <= 64, `Tool name too long after Hivekeep prefix: ${name}`);
    assert.deepEqual(registration.availability, ['main', 'sub-agent']);
    const definition = registration.create({} as ToolExecutionContext);
    const schema = asSchema(definition.inputSchema).jsonSchema;
    assert.equal(schema.type, 'object', name);
    assert.ok(schema.properties && Object.keys(schema.properties as object).length > 0, `${name} schema must not silently normalize to empty`);
    assert.equal(typeof definition.execute, 'function');
  }
});

test('compact mode keeps catalog discovery and full dispatch while omitting per-endpoint tools', async () => {
  const { tools, calls } = fixture(() => Response.json({ results: [{ index: 2, relevance_score: 0.93 }], future_output: true }), { toolsMode: 'catalog' });
  assert.deepEqual(Object.keys(tools).sort(), ['catalog', 'request']);
  const body = { model: 'rerank-example', query: 'question', documents: ['a', 'b', 'c'], return_documents: true, top_n: 1, future_input: { zero: 0 } };
  const result = await invoke(tools, 'request', { endpoint: 'post_v1_rerank', body });
  assert.equal(result.ok, true);
  assert.equal(result.data.future_output, true);
  assert.equal(calls[0].url.pathname, '/api/v1/rerank');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), body);
});

test('off mode exposes no tools while leaving provider/API choices to the host', () => {
  assert.deepEqual(fixture(undefined, { toolsMode: 'off' }).tools, {});
});

test('catalog pagination, group filtering, and exact lookup work without contacting NanoGPT', async () => {
  const { tools, calls } = fixture();
  const expected = ENDPOINTS.filter(endpoint => endpoint.group === 'audio');
  assert.ok(expected.length > 2);
  const first = await invoke(tools, 'catalog', { group: 'audio', limit: 2 });
  assert.equal(first.total, expected.length);
  assert.equal(first.endpoints.length, 2);
  assert.equal(first.nextOffset, 2);
  assert.deepEqual(first.endpoints.map((item: any) => item.id), expected.slice(0, 2).map(item => item.id));
  const second = await invoke(tools, 'catalog', { group: 'audio', limit: 2, offset: first.nextOffset });
  assert.deepEqual(second.endpoints.map((item: any) => item.id), expected.slice(2, 4).map(item => item.id));
  const exact = await invoke(tools, 'catalog', { endpoint: 'post_v1_audio_speech' });
  assert.equal(exact.endpoint.path, '/api/v1/audio/speech');
  assert.match(exact.endpoint.source, /^https:\/\/(docs\.)?nano-gpt\.com\//);
  assert.equal(calls.length, 0);
});

test('per-endpoint tools dispatch to their own operation even with an extra endpoint field in input', async () => {
  const { tools, calls } = fixture(() => Response.json({ id: 'completion-1' }));
  const result = await invoke(tools, 'post_v1_chat_completions', { endpoint: 'delete_management_v1_api_keys_id', body: { model: 'example', messages: [] } });
  assert.equal(result.ok, true);
  assert.equal(result.endpoint, 'post_v1_chat_completions');
  assert.equal(calls[0].url.pathname, '/api/v1/chat/completions');
  assert.equal(calls[0].init.method, 'POST');
});

test('rawText supports exact URL-encoded form payloads without JSON serialization', async () => {
  const { tools, calls } = fixture(() => Response.json({ access_token: 'returned-oauth-token' }), { allowAccountWrites: true });
  const encoded = 'grant_type=authorization_code&code=example%2Bcode&code_verifier=verifier%26value';
  const result = await invoke(tools, 'request', {
    endpoint: 'post_oauth_token', rawText: encoded, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  assert.equal(result.ok, true);
  assert.equal(calls[0].init.body, encoded);
  assert.equal(new Headers(calls[0].init.headers).get('content-type'), 'application/x-www-form-urlencoded');
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), null);
});

test('rawBase64 forwards compressed request bytes and their content-encoding header exactly', async () => {
  const { tools, calls } = fixture(() => Response.json({ id: 'compressed-request' }));
  const bytes = gzipSync(JSON.stringify({ model: 'example', messages: [{ role: 'user', content: 'hello' }] }));
  const result = await invoke(tools, 'request', {
    endpoint: 'post_v1_chat_completions', rawBase64: bytes.toString('base64'),
    headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(new Uint8Array(calls[0].init.body as Uint8Array), new Uint8Array(bytes));
  assert.equal(new Headers(calls[0].init.headers).get('content-encoding'), 'gzip');
});

test('file arguments decode base64 into a real multipart Blob with filename and MIME metadata', async () => {
  const { tools, calls } = fixture(() => Response.json({ id: 'file-1', object: 'file' }));
  const expected = new Uint8Array([0, 255, 10, 13, 128]);
  const result = await invoke(tools, 'post_v1_files', {
    body: { purpose: 'batch' },
    files: [{ field: 'file', name: 'jobs.jsonl', mimeType: 'application/jsonl', dataBase64: Buffer.from(expected).toString('base64') }],
  });
  assert.equal(result.ok, true);
  assert.ok(calls[0].init.body instanceof FormData);
  const form = calls[0].init.body;
  assert.equal(form.get('purpose'), 'batch');
  const file = form.get('file') as File;
  assert.equal(file.name, 'jobs.jsonl');
  assert.equal(file.type, 'application/jsonl');
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), expected);
  assert.equal(new Headers(calls[0].init.headers).get('content-type'), null);
});

test('stream event limits clearly flag truncation and cancel the upstream stream', async () => {
  let cancelled = false;
  const { tools } = fixture(() => new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new TextEncoder().encode('data: {"value":1}\n\ndata: {"value":2}\n\ndata: {"value":3}\n\n')); },
    cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'text/event-stream' } }), { maxStreamEvents: 1, maxToolResultBytes: 1024 });
  const result = await invoke(tools, 'request', { endpoint: 'post_v1_chat_completions', body: { model: 'example', messages: [], stream: true } });
  assert.equal(result.ok, true);
  assert.equal(result.truncated, true);
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].data.value, 1);
  assert.match(result.reason, /cancelled|limit/i);
  assert.equal(cancelled, true);
});

test('large binary tool output returns an explicit size error and cancels the upstream body', async () => {
  let cancelled = false;
  const { tools } = fixture(() => new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new Uint8Array(2048)); },
    cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'audio/mpeg' } }), { maxToolResultBytes: 1024 });
  const result = await invoke(tools, 'post_v1_audio_speech', { body: { model: 'example', input: 'hello' } });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'TOOL_OUTPUT_TOO_LARGE');
  assert.equal(cancelled, true);
});

test('auto results preserve asynchronous JSON tickets and binary audio outputs independently', async () => {
  const audio = new Uint8Array([0, 255, 128, 42]);
  const { tools } = fixture((_, index) => index === 0
    ? Response.json({ runId: 'tts-job-1', status: 'pending' }, { status: 202 })
    : new Response(audio, { headers: { 'content-type': 'audio/mpeg' } }));
  const ticket = await invoke(tools, 'post_v1_audio_speech', { body: { model: 'example', input: 'hello' } });
  assert.equal(ticket.ok, true);
  assert.equal(ticket.status, 202);
  assert.equal(ticket.data.runId, 'tts-job-1');
  const binary = await invoke(tools, 'post_v1_audio_speech', { body: { model: 'example', input: 'hello' } });
  assert.equal(binary.ok, true);
  assert.equal(binary.encoding, 'base64');
  assert.deepEqual(new Uint8Array(Buffer.from(binary.data, 'base64')), audio);
});

test('HTTP failures become structured tool errors with status, request ID, and redacted metadata', async () => {
  const { tools } = fixture(() => Response.json({ error: { code: 'invalid_parameter', message: `bad parameter for key ${apiKey}`, details: { api_key: apiKey } } }, {
    status: 400, headers: { 'x-request-id': 'tool-error-1' },
  }));
  const result = await invoke(tools, 'request', { endpoint: 'post_v1_chat_completions', body: { model: 'example', messages: [] } });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'invalid_parameter');
  assert.equal(result.error.status, 400);
  assert.equal(result.error.requestId, 'tool-error-1');
  assert.ok(!JSON.stringify(result).includes(apiKey));
});

test('dispatcher account-write protection runs before any upstream request', async () => {
  const { tools, calls } = fixture(undefined, { allowAccountWrites: false });
  const result = await invoke(tools, 'request', {
    endpoint: 'post_management_v1_api_keys', body: { name: 'new-key' }, headers: { 'Idempotency-Key': 'tool-key-create-1' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.status, 403);
  assert.equal(result.error.code, 'ACCOUNT_WRITES_DISABLED');
  assert.equal(calls.length, 0);
});

test('incompatible body representations fail locally as a structured tool error', async () => {
  const { tools, calls } = fixture();
  for (const fields of [
    { rawText: '{}', body: { messages: [] } },
    { rawText: '{}', rawBase64: 'e30=' },
    { files: [{ field: 'file', name: 'x', text: 'one', dataBase64: 'dHdv' }] },
  ]) {
    const result = await invoke(tools, 'request', { endpoint: 'post_v1_chat_completions', ...fields });
    assert.equal(result.ok, false);
  }
  assert.equal(calls.length, 0);
});

test('tool execution forwards Hivekeep cancellation to the transport', async () => {
  const { tools, calls } = fixture();
  const controller = new AbortController();
  controller.abort(new DOMException('Cancelled in Hivekeep', 'AbortError'));
  const result = await invoke(tools, 'request', { endpoint: 'get_v1_models' }, controller.signal);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'ABORTED');
  assert.equal(calls.length, 0);
});
