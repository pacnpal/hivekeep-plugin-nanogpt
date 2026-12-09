import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NanoGPTAPI, endpointPath, isAccountWrite, multipartBody, type APIOptions } from '../src/api.ts'
import { NanoGPTClient, NanoGPTError } from '../src/client.ts'
import { ENDPOINTS, getEndpoint } from '../src/endpoints.ts'

type Call = { url: URL; init: RequestInit }
const INFERENCE_KEY = 'fixture-inference-key-not-a-live-credential'
const MANAGEMENT_KEY = 'fixture-management-key-not-a-live-credential'
const SESSION_COOKIE = 'session=fixture-session-cookie; account=fixture-account'

function fixture(respond: (call: Call, index: number) => Response | Promise<Response> = () => Response.json({ ok: true }), options: APIOptions = {}) {
  const calls: Call[] = []
  const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call = { url: new URL(String(input)), init }
    calls.push(call)
    return respond(call, calls.length - 1)
  }) as typeof fetch
  const api = new NanoGPTAPI({
    apiKey: INFERENCE_KEY,
    managementToken: MANAGEMENT_KEY,
    sessionToken: SESSION_COOKIE,
    allowAccountWrites: true,
    maxRetries: 0,
    fetch: fetcher,
    ...options,
  })
  return { api, calls }
}

function assertCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof NanoGPTError)
    assert.equal(error.code, code)
    return true
  }
}

test('the source-verified catalog has unique operations, credential metadata, and documented boundaries', () => {
  assert.ok(ENDPOINTS.length >= 277)
  assert.equal(new Set(ENDPOINTS.map(endpoint => endpoint.id)).size, ENDPOINTS.length)
  assert.equal(new Set(ENDPOINTS.map(endpoint => `${endpoint.method} ${endpoint.path}`)).size, ENDPOINTS.length)
  for (const endpoint of ENDPOINTS) {
    assert.match(endpoint.source, /^https:\/\/(?:docs\.nano-gpt\.com|nano-gpt\.com)\//, endpoint.id)
    assert.ok(['api', 'web'].includes(endpoint.origin), endpoint.id)
    assert.ok(['apiKey', 'management', 'session', 'none'].includes(endpoint.auth), endpoint.id)
    assert.equal(getEndpoint(endpoint.id), endpoint)
  }
  assert.equal(getEndpoint('post_v1_images').supportsStream, false, 'normalized images do not support streaming')
  assert.equal(getEndpoint('get_teams').auth, 'session', 'ordinary API keys do not authenticate teams')
  assert.equal(getEndpoint('get_management_v1_api_keys').auth, 'management')
  assert.deepEqual(getEndpoint('post_management_v1_api_keys').requiredHeaders, ['Idempotency-Key'])
  assert.equal(getEndpoint('get_teams_invitations_lookup').auth, 'none')
  assert.throws(() => getEndpoint('post_unverified_fusion_endpoint'), /Unknown NanoGPT endpoint/)
})

test('every catalogued operation reaches its exact host, method, route and credential class with a mock upstream', async () => {
  let activeId = ''
  const { api, calls } = fixture(() => Response.json({ operation: activeId, extra: [null, false, 0, ''], future: { retained: true } }))
  for (const endpoint of ENDPOINTS) {
    activeId = endpoint.id
    const path = Object.fromEntries([...endpoint.path.matchAll(/\{([^}]+)\}/g)].map(match => [match[1], `fixture-${match[1]}`]))
    const headers = Object.fromEntries((endpoint.requiredHeaders ?? []).map(header => [header, 'fixture-idempotency-key']))
    const output = await api.call(endpoint.id, {
      path,
      query: { tag: ['alpha', 'beta'], detailed: false, limit: 0, omitted: undefined },
      headers,
      responseType: 'json',
    })
    const captured = calls.at(-1)!
    const expectedPath = endpoint.path.replace(/\{([^}]+)\}/g, (_, name: string) => encodeURIComponent(`fixture-${name}`))
    assert.equal(captured.url.origin, endpoint.origin === 'api' ? 'https://api.nano-gpt.com' : 'https://nano-gpt.com', endpoint.id)
    assert.equal(captured.url.pathname, expectedPath, endpoint.id)
    assert.equal(captured.init.method, endpoint.method, endpoint.id)
    assert.deepEqual(captured.url.searchParams.getAll('tag'), ['alpha', 'beta'], endpoint.id)
    assert.equal(captured.url.searchParams.get('detailed'), 'false', endpoint.id)
    assert.equal(captured.url.searchParams.get('limit'), '0', endpoint.id)
    assert.equal(captured.url.searchParams.has('omitted'), false, endpoint.id)
    const sent = new Headers(captured.init.headers)
    const auth = endpoint.optionalAuth ? 'apiKey' : endpoint.auth
    assert.equal(sent.get('authorization'), auth === 'apiKey' ? `Bearer ${INFERENCE_KEY}` : auth === 'management' ? `Bearer ${MANAGEMENT_KEY}` : null, endpoint.id)
    assert.equal(sent.get('cookie'), auth === 'session' ? SESSION_COOKIE : null, endpoint.id)
    for (const header of endpoint.requiredHeaders ?? []) assert.equal(sent.get(header), 'fixture-idempotency-key', endpoint.id)
    assert.deepEqual(output, { operation: endpoint.id, extra: [null, false, 0, ''], future: { retained: true } }, endpoint.id)
  }
  assert.equal(calls.length, ENDPOINTS.length)
})

test('public catalogs work without configured credentials and optional catalogs attach a supplied inference key', async () => {
  const noKey = fixture(undefined, { apiKey: undefined, managementToken: undefined, sessionToken: undefined })
  await noKey.api.call('get_v1_models')
  assert.equal(new Headers(noKey.calls[0].init.headers).get('authorization'), null)
  const keyed = fixture()
  await keyed.api.call('get_v1_models')
  assert.equal(new Headers(keyed.calls[0].init.headers).get('authorization'), `Bearer ${INFERENCE_KEY}`)
  await keyed.api.call('get_well_known_oauth_authorization_server')
  assert.equal(new Headers(keyed.calls[1].init.headers).get('authorization'), null, 'OAuth discovery must not receive an inference credential')
  assert.equal(new Headers(keyed.calls[1].init.headers).get('cookie'), null)
})

test('an inference API key does not substitute for management or session credentials', async () => {
  const { api, calls } = fixture(undefined, { managementToken: undefined, sessionToken: undefined })
  await assert.rejects(api.call('get_management_v1_api_keys'), assertCode('MISSING_CREDENTIAL'))
  await assert.rejects(api.call('get_teams'), assertCode('MISSING_CREDENTIAL'))
  assert.equal(calls.length, 0)
})

test('managed key creation requires an idempotency key and preserves the exact supplied header', async () => {
  const { api, calls } = fixture()
  await assert.rejects(api.call('post_management_v1_api_keys', { body: { name: 'fixture' } }), /Idempotency-Key/)
  assert.equal(calls.length, 0)
  await api.call('post_management_v1_api_keys', { body: { name: 'fixture' }, headers: { 'idempotency-key': 'fixture-create-key-001' } })
  assert.equal(new Headers(calls[0].init.headers).get('idempotency-key'), 'fixture-create-key-001')
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), `Bearer ${MANAGEMENT_KEY}`)
})

test('JSON false, null, zero and unknown nested fields survive API calls without truthiness filtering', async () => {
  const { api, calls } = fixture()
  const payload = { stream: false, seed: 0, stop: null, empty: '', future_extension: { choices: [false, null, 0] } }
  await api.call('post_v1_chat_completions', { body: payload })
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), payload)
  await api.call('post_v1_chat_completions', { body: false })
  await api.call('post_v1_chat_completions', { body: null })
  assert.equal(calls[1].init.body, 'false')
  assert.equal(calls[2].init.body, 'null')
})

test('JSON formats remain available on routes that also accept multipart uploads', async () => {
  const { api, calls } = fixture()
  const inputs = [
    { id: 'post_v1_audio_transcriptions', body: { model: 'fixture-stt', audio_url: 'https://example.com/audio.wav', diarize: false } },
    { id: 'post_v1_images_edits', body: { model: 'fixture-image', prompt: 'A blue cup', image: 'https://example.com/image.png', seed: 0 } },
    { id: 'post_voice_clone_qwen', body: { audioUrl: 'https://example.com/voice.wav', referenceText: 'Hello.' } },
  ]
  for (const input of inputs) {
    await api.call(input.id, { body: input.body })
    const captured = calls.at(-1)!
    assert.equal(typeof captured.init.body, 'string', input.id)
    assert.deepEqual(JSON.parse(String(captured.init.body)), input.body, input.id)
    assert.equal(new Headers(captured.init.headers).get('content-type'), 'application/json')
  }
})

test('multipart preserves repeated fields, false and zero, and exact binary file contents', async () => {
  const { api, calls } = fixture()
  const bytes = new Uint8Array([0, 1, 127, 128, 255])
  await api.call('post_v1_audio_transcriptions', {
    body: { model: 'fixture-stt', 'timestamp_granularities[]': ['word', 'segment'], diarize: false, seed: 0, extra: { mode: 'fixture' } },
    files: [{ field: 'file', name: 'clip.wav', data: new Blob([bytes], { type: 'audio/wav' }) }],
    headers: { 'content-type': 'application/json' },
  })
  const body = calls[0].init.body
  assert.ok(body instanceof FormData)
  assert.deepEqual(body.getAll('timestamp_granularities[]'), ['word', 'segment'])
  assert.equal(body.get('diarize'), 'false')
  assert.equal(body.get('seed'), '0')
  assert.equal(body.get('extra'), '{"mode":"fixture"}')
  const file = body.get('file')
  assert.ok(file instanceof Blob)
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes)
  assert.equal(file.type, 'audio/wav')
  assert.equal((file as File).name, 'clip.wav')
  assert.equal(new Headers(calls[0].init.headers).get('content-type'), null, 'fetch must generate the multipart boundary')
})

test('tool-compatible base64 and text uploads build files without lossy text conversion', async () => {
  const form = multipartBody({ purpose: 'batch' }, [
    { field: 'file', name: 'input.jsonl', mimeType: 'application/jsonl', text: '{"custom_id":"one"}\n' },
    { field: 'image[]', name: 'input.png', mimeType: 'image/png', dataBase64: 'AP9/ gA==\n' },
  ])
  const text = form.get('file') as File
  assert.equal(await text.text(), '{"custom_id":"one"}\n')
  assert.equal(text.name, 'input.jsonl')
  assert.equal(text.type, 'application/jsonl')
  const binary = form.get('image[]') as File
  assert.deepEqual(new Uint8Array(await binary.arrayBuffer()), new Uint8Array([0, 255, 127, 128]))
  assert.equal(binary.name, 'input.png')
})

test('multipart rejects ambiguous uploads and invalid base64 before any request', async () => {
  const { api, calls } = fixture()
  const invalid = [
    { field: 'file', name: 'x', text: 'one', dataBase64: 'dHdv' },
    { field: 'file', name: 'x', dataBase64: 'data:image/png;base64,AA==' },
    { field: 'file', name: 'x', dataBase64: 'not%base64' },
    { field: 'file', name: 'x' },
    { field: '', name: 'x', text: 'data' },
  ]
  for (const upload of invalid) await assert.rejects(api.call('post_v1_files', { files: [upload] }))
  assert.equal(calls.length, 0)
  assert.throws(() => multipartBody(['not', 'an', 'object']), /fields must be an object/)
})

test('raw bodies preserve custom encodings and cannot be combined with JSON or files', async () => {
  const { api, calls } = fixture()
  const form = new URLSearchParams({ grant_type: 'authorization_code', code: 'fixture-code', code_verifier: 'fixture-verifier' })
  await api.call('post_oauth_token', { rawBody: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } })
  assert.equal(calls[0].init.body, form)
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), null)
  for (const rawBody of [new Uint8Array([1, 2]), null]) {
    await assert.rejects(api.call('post_v1_chat_completions', { rawBody, body: { model: 'example' } }), /rawBody cannot be combined/)
  }
  await assert.rejects(api.call('post_v1_files', { rawBody: '', files: [{ field: 'file', name: 'x', text: 'x' }] }), /rawBody cannot be combined/)
  assert.equal(calls.length, 1)
})

test('response overrides allow JSON job tickets, text transcripts, and exact binary media', async () => {
  const ticket = { status: 'pending', runId: 'ticket-1', model: 'fixture-tts' }
  const pending = fixture(() => Response.json(ticket, { status: 202 }))
  assert.deepEqual(await pending.api.call('post_tts', { body: { text: 'Hello' }, responseType: 'json' }), ticket)
  const plain = fixture(() => new Response('A complete transcript.\n', { headers: { 'content-type': 'text/plain' } }))
  assert.equal(await plain.api.call('post_v1_audio_transcriptions', { body: { model: 'fixture' }, responseType: 'text' }), 'A complete transcript.\n')
  const bytes = new Uint8Array([0, 255, 17, 128])
  const binary = fixture(() => new Response(bytes, { headers: { 'content-type': 'audio/mpeg' } }))
  assert.deepEqual(await binary.api.call('post_v1_audio_speech', { body: { model: 'fixture', input: 'Hello' } }), bytes)
})

test('raw API responses retain status and receipt headers needed before stream consumption', async () => {
  const { api } = fixture(() => new Response('partial bytes', { status: 202, headers: { 'content-type': 'application/octet-stream', 'x-request-id': 'request-1', 'x-receipt-id': 'receipt-1' } }))
  const response = await api.raw('post_v1_chat_completions', { body: { stream: true } })
  assert.equal(response.status, 202)
  assert.equal(response.headers.get('x-request-id'), 'request-1')
  assert.equal(response.headers.get('x-receipt-id'), 'receipt-1')
  assert.equal(await response.text(), 'partial bytes')
})

test('API streams preserve named events and final usage metadata without altering the requested payload', async () => {
  const { api, calls } = fixture(() => new Response('event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":7},"future":false}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n', { headers: { 'content-type': 'text/event-stream' } }))
  const body = { model: 'fixture', messages: [], stream: true, max_tokens: 12 }
  const events = []
  for await (const event of api.stream('post_v1_messages', { body })) events.push(event)
  assert.deepEqual(events, [
    { event: 'message_delta', data: { type: 'message_delta', usage: { output_tokens: 7 }, future: false } },
    { event: 'message_stop', data: { type: 'message_stop' } },
  ])
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), body)
})

test('image model IDs and dynamic data subpaths preserve their documented slash structure', () => {
  assert.equal(endpointPath(getEndpoint('get_v1_images_models_modelId_endpoints'), { modelId: 'vendor/model family/text-to-image' }), '/api/v1/images/models/vendor/model%20family/text-to-image/endpoints')
  assert.equal(endpointPath(getEndpoint('get_models_canonicalId_providers'), { canonicalId: 'vendor/model' }), '/api/models/vendor/model/providers')
  assert.equal(endpointPath(getEndpoint('get_v1_data_hunter_path'), { path: 'people/find' }), '/api/v1/data/hunter/people/find')
  assert.equal(endpointPath(getEndpoint('get_v1_responses_id'), { id: 'opaque/id?x=1#fragment' }), '/api/v1/responses/opaque%2Fid%3Fx%3D1%23fragment')
})

test('missing or traversal-like path parameters cannot send a request outside the documented route', async () => {
  const { api, calls } = fixture()
  await assert.rejects(api.call('get_v1_responses_id'), /Missing path parameter/)
  for (const value of ['', '..', '.', 'vendor/../model', '/absolute', 'vendor//model', 'vendor\\model', '%2e%2e', 'vendor/%2E%2E/model']) {
    await assert.rejects(api.call('get_v1_images_models_modelId_endpoints', { path: { modelId: value } }), /path parameter|path segment/i, value)
  }
  assert.equal(calls.length, 0)
})

test('account mutations require explicit enablement while inference and reads remain available', async () => {
  const { api, calls } = fixture(undefined, { allowAccountWrites: false })
  for (const id of ['post_management_v1_api_keys', 'delete_teams_teamUuid', 'post_deposit_create', 'post_user_webhook_secret', 'post_oauth_token']) {
    await assert.rejects(api.call(id, { path: { teamUuid: 'team-1' }, headers: { 'Idempotency-Key': 'fixture' }, body: {} }), assertCode('ACCOUNT_WRITES_DISABLED'))
  }
  assert.equal(calls.length, 0)
  await api.call('get_management_v1_api_keys')
  await api.call('post_v1_chat_completions', { body: { model: 'fixture', messages: [] } })
  await api.call('post_check_balance')
  assert.equal(calls.length, 3)
  assert.equal(isAccountWrite(getEndpoint('get_teams')), false)
  assert.equal(isAccountWrite(getEndpoint('post_v1_chat_completions')), false)
  assert.equal(isAccountWrite(getEndpoint('post_management_v1_api_keys')), true)
})

test('DELETE routes can preserve required confirmation bodies', async () => {
  const { api, calls } = fixture()
  const confirmation = { name: 'Fixture Team' }
  await api.call('delete_teams_teamUuid', { path: { teamUuid: 'team-1' }, body: confirmation })
  assert.equal(calls[0].init.method, 'DELETE')
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), confirmation)
})

test('polling follows pending jobs until completion and preserves all ticket fields', async () => {
  const { api, calls } = fixture((_, index) => Response.json(index ? { status: 'completed', audioUrl: 'https://example.com/audio.mp3' } : { status: 'pending' }))
  const result = await api.poll('get_tts_status', { query: { runId: 'run-1', model: 'voice-model', cost: 0.25, paymentSource: 'USD', isApiRequest: true } }, {
    intervalMs: 50,
    timeoutMs: 2000,
    isDone: value => value.status === 'completed',
    isFailed: value => value.status === 'error',
  })
  assert.equal(result.status, 'completed')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url.search, calls[1].url.search)
  assert.equal(calls[1].url.searchParams.get('paymentSource'), 'USD')
  assert.equal(calls[1].url.searchParams.get('cost'), '0.25')
})

test('polling fails immediately on a failed job and redacts upstream credentials', async () => {
  const { api, calls } = fixture(() => Response.json({ status: 'error', error: `failed ${INFERENCE_KEY}` }))
  await assert.rejects(api.poll<{ status: string; error?: string }>('get_video_status', { query: { requestId: 'run-1' } }, {
    intervalMs: 50,
    timeoutMs: 1000,
    isDone: value => value.status === 'completed',
    isFailed: value => value.status === 'error',
  }), (error: unknown) => {
    assert.ok(error instanceof NanoGPTError)
    assert.equal(error.code, 'JOB_FAILED')
    assert.ok(!JSON.stringify(error.details).includes(INFERENCE_KEY))
    return true
  })
  assert.equal(calls.length, 1)
})

test('polling honors cancellation before its first request', async () => {
  const { api, calls } = fixture()
  const abort = new AbortController()
  abort.abort(new Error('stop before sending'))
  await assert.rejects(api.poll('get_video_status', {}, { signal: abort.signal, isDone: () => false }), /stop before sending/)
  assert.equal(calls.length, 0)
})

test('polling aborts during its wait without sending a second request', async () => {
  const { api, calls } = fixture(() => Response.json({ status: 'pending' }))
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(new Error('stop polling')), 20)
  try {
    await assert.rejects(api.poll('get_video_status', { query: { requestId: 'run-1' } }, {
      signal: abort.signal,
      intervalMs: 500,
      timeoutMs: 2000,
      isDone: () => false,
    }), /stop polling/)
    assert.equal(calls.length, 1)
  } finally { clearTimeout(timer) }
})

test('polling enforces a total deadline and validates intervals without requesting upstream', async () => {
  const { api, calls } = fixture(() => Response.json({ status: 'pending' }))
  // Keep the event loop alive because AbortSignal.timeout uses an unreferenced timer.
  const keepAlive = setTimeout(() => {}, 2000)
  try {
    await assert.rejects(api.poll('get_video_status', {}, { intervalMs: 500, timeoutMs: 20, isDone: () => false }), /timeout|timed out/i)
    assert.equal(calls.length, 1)
    for (const intervalMs of [0, 49, 60001, NaN]) await assert.rejects(api.poll('get_video_status', {}, { intervalMs, isDone: () => false }), /Invalid poll interval/)
    assert.equal(calls.length, 1)
  } finally { clearTimeout(keepAlive) }
})


test('automatic response decoding distinguishes native TTS JSON tickets from binary audio', async () => {
  const ticket = { status: 'pending', runId: 'run-auto', model: 'fixture-tts', cost: 0.25 }
  const queued = fixture(() => Response.json(ticket, { status: 202 }))
  assert.deepEqual(await queued.api.call('post_tts', { body: { text: 'Hello', model: 'fixture-tts' } }), ticket)
  const audio = new Uint8Array([0, 255, 17, 128])
  const finished = fixture(() => new Response(audio, { headers: { 'content-type': 'audio/mpeg' } }))
  assert.deepEqual(await finished.api.call('post_tts', { body: { text: 'Hello', model: 'fixture-tts' } }), audio)
})

test('an injected authenticated client retains optional-auth personalized catalog access', async () => {
  let sent: Headers | undefined
  const client = new NanoGPTClient({ apiKey: INFERENCE_KEY, fetch: (async (_url, init) => { sent = new Headers(init?.headers); return Response.json({ data: [] }) }) as typeof fetch })
  const api = new NanoGPTAPI({ client })
  await api.call('get_v1_models')
  assert.equal(sent?.get('authorization'), `Bearer ${INFERENCE_KEY}`)
})

test('polling rejects generation submissions but permits documented POST status checks', async () => {
  const { api, calls } = fixture(() => Response.json({ status: 'completed', text: 'done' }))
  await assert.rejects(api.poll('post_v1_chat_completions', { body: { model: 'fixture', messages: [] } }, { isDone: () => false }), /read endpoints|POST status/)
  assert.equal(calls.length, 0)
  const result = await api.poll<{ status: string; text: string }>('post_transcribe_status', { body: { runId: 'fixture-job' } }, { isDone: value => value.status === 'completed' })
  assert.equal(result.text, 'done')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.method, 'POST')
})
