import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthError, InvalidRequestError, NetworkError, ProviderServerError, RateLimitError, type PluginContext, type ChatChunk } from '@hivekeep/sdk'
import {
  createProviders, mapLLMModel, mapTranscript, mapUsage, nativeError,
  NanoGPTEmbeddingProvider, NanoGPTImageProvider, NanoGPTLLMProvider,
  NanoGPTSearchProvider, NanoGPTSTTProvider, NanoGPTTTSProvider, toChatMessages,
} from '../src/providers.ts'
import { NanoGPTError } from '../src/client.ts'
import type { PluginConfig } from '../src/config.ts'

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const sse = (...events: unknown[]) => new Response(events.map(value => `data: ${typeof value === 'string' ? value : JSON.stringify(value)}\r\n\r\n`).join(''), { headers: { 'content-type': 'text/event-stream' } })
type Call = { url: URL; init: RequestInit }
function context(handler: (call: Call) => Response | Promise<Response>, config: PluginConfig = {}): { ctx: PluginContext<PluginConfig>; calls: Call[]; warnings: string[] } {
  const calls: Call[] = []
  const warnings: string[] = []
  const ctx = {
    config: { apiKey: 'test-secret', timeoutMs: 10_000, maxRetries: 0, ...config },
    http: { fetch: async (url: string, init: RequestInit = {}) => { const call = { url: new URL(url), init }; calls.push(call); return handler(call) } },
    log: { warn: (message: string) => warnings.push(message), info() {}, debug() {}, error() {} },
    manifest: { name: 'nanogpt', version: '1.0.0' },
  } as unknown as PluginContext<PluginConfig>
  return { ctx, calls, warnings }
}
async function collect(stream: AsyncIterable<ChatChunk>): Promise<ChatChunk[]> {
  const result: ChatChunk[] = []
  for await (const item of stream) result.push(item)
  return result
}
const requestBody = (call: Call): any => JSON.parse(String(call.init.body))

test('exports six native families with a shared provider type and optional shared key', () => {
  const { ctx } = context(() => json({}))
  const providers = createProviders(ctx)
  assert.equal(providers.length, 6)
  assert.deepEqual(providers.map(provider => provider.type), Array(6).fill('nanogpt'))
  for (const method of ['chat', 'embed', 'generate', 'speak', 'transcribe', 'search']) assert.equal(providers.filter(provider => typeof (provider as any)[method] === 'function').length, 1)
  assert.equal(providers[0].configSchema.find(field => field.key === 'apiKey')?.required, false)
})

test('auth probes account balance rather than public models and supports per-provider keys', async () => {
  const { ctx, calls } = context(() => json({ usd_balance: '10' }))
  assert.deepEqual(await new NanoGPTLLMProvider(ctx).authenticate({ apiKey: 'provider-specific' }), { valid: true })
  assert.equal(calls[0].url.pathname, '/api/check-balance')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), 'Bearer provider-specific')
  const noKey = context(() => { throw new Error('Unexpected network call') }, { apiKey: '' })
  assert.equal((await new NanoGPTLLMProvider(noKey.ctx).authenticate({})).valid, false)
  assert.equal(noKey.calls.length, 0)
})

test('model discovery uses detailed live metadata, excludes unavailable rows and converts cache units', async () => {
  const { ctx, calls } = context(() => json({ data: [
    { id: 'ready', name: 'Ready', context_length: 32000, max_output_tokens: 2000, reasoning_efforts: ['none', 'low', 'max'], capabilities: { vision: true, tool_calling: false, parallel_tool_calls: false }, pricing: { prompt: 2, completion: 10, cacheReadInputPer1kTokens: 0.0001, cacheWriteInputPer1kTokens: 0.0025, currency: 'USD' } },
    { id: 'paused', available: false },
  ] }))
  const models = await new NanoGPTLLMProvider(ctx).listModels({})
  assert.equal(calls[0].url.searchParams.get('detailed'), 'true')
  assert.equal(models.length, 1)
  assert.deepEqual(models[0].pricing, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })
  assert.deepEqual(models[0].thinking?.efforts, ['low', 'max'])
  assert.equal(models[0].maxTools, 0)
  assert.equal(mapLLMModel({ id: 'unknown' }).supportsImageInput, undefined)
})

test('message conversion preserves image bytes, cache breakpoints and ordered tool results', () => {
  const messages = toChatMessages({
    system: [{ type: 'text', text: 'System', cacheControl: { type: 'ephemeral' } }],
    messages: [
      { role: 'assistant', content: [{ type: 'tool-use', id: 'call-1', name: 'weather', args: { city: 'Paris' } }] },
      { role: 'user', content: [{ type: 'text', text: 'Before' }, { type: 'tool-result', toolUseId: 'call-1', content: 'Sunny' }, { type: 'image', data: new Uint8Array([1, 2, 3]), mediaType: 'image/png' }, { type: 'text', text: 'After' }] },
    ],
  })
  assert.deepEqual(messages.map(message => message.role), ['system', 'assistant', 'user', 'tool', 'user'])
  assert.deepEqual(messages[0].content[0].cache_control, { type: 'ephemeral' })
  assert.equal(messages[1].tool_calls[0].function.arguments, '{"city":"Paris"}')
  assert.equal(messages[3].tool_call_id, 'call-1')
  assert.equal(messages[4].content[0].image_url.url, 'data:image/png;base64,AQID')
})

test('chat streams interleaved tools, reasoning and trailing usage, finishing exactly once', async () => {
  const { ctx, calls } = context(() => sse(
    { choices: [{ index: 0, delta: { reasoning: 'Think ', reasoning_details: [{ index: 0, type: 'reasoning.encrypted', data: 'a' }] } }] },
    { choices: [{ index: 0, delta: { content: 'Hello ', tool_calls: [{ index: 1, id: 'b', function: { name: 'second', arguments: '{"b":' } }, { index: 0, id: 'a', function: { name: 'first', arguments: '{"a":' } }] } }] },
    { choices: [{ index: 0, delta: { reasoning_content: 'more', reasoning_details: [{ index: 0, type: 'reasoning.encrypted', data: 'b' }], tool_calls: [{ index: 0, function: { arguments: '1}' } }, { index: 1, function: { arguments: '2}' } }] }, finish_reason: 'tool_calls' }] },
    { choices: [], usage: { prompt_tokens: 90, completion_tokens: 12, prompt_tokens_details: { cached_tokens: 40 }, completion_tokens_details: { reasoning_tokens: 5 } } },
    '[DONE]',
  ), { chatDefaultsJSON: '{"provider":{"only":["example"]},"response_format":{"type":"json_object"},"n":5,"stream":false}' })
  const provider = new NanoGPTLLMProvider(ctx)
  const chunks = await collect(provider.chat({ id: 'example', name: 'Example', thinking: { efforts: ['low', 'high'] } }, { messages: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }], thinkingEffort: 'max', tools: [{ name: 'first', description: 'one', inputSchema: { type: 'object' } }] }, {}))
  const body = requestBody(calls[0])
  assert.equal(body.model, 'example'); assert.equal(body.stream, true); assert.equal(body.n, 1)
  assert.deepEqual(body.provider, { only: ['example'] })
  assert.equal(body.stream_options.include_usage, true)
  assert.equal(body.reasoning_effort, 'high')
  assert.deepEqual(chunks.filter(chunk => chunk.type === 'tool-use'), [{ type: 'tool-use', id: 'a', name: 'first', args: { a: 1 } }, { type: 'tool-use', id: 'b', name: 'second', args: { b: 2 } }])
  assert.deepEqual(chunks.at(-1), { type: 'finish', reason: 'tool-calls', usage: { inputTokens: 90, outputTokens: 12, cacheReadTokens: 40, reasoningTokens: 5 } })
  assert.equal(chunks.filter(chunk => chunk.type === 'finish').length, 1)
  const signature = chunks.find(chunk => chunk.type === 'thinking-signature')
  assert.ok(signature && signature.type === 'thinking-signature')
  const replay = toChatMessages({ messages: [{ role: 'assistant', content: [{ type: 'thinking', text: 'Think more', signature: signature.signature }] }] })
  assert.equal(replay[0].reasoning_details[0].data, 'ab')
  assert.equal(replay[0].reasoning, 'Think more')
})

test('chat handles upstream non-streaming fallback without dropping completion', async () => {
  const { ctx } = context(() => json({ choices: [{ index: 0, message: { content: 'Buffered answer' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 2 } }))
  const result = await collect(new NanoGPTLLMProvider(ctx).chat({ id: 'model', name: 'Model' }, { messages: [] }, {}))
  assert.deepEqual(result, [{ type: 'text-delta', text: 'Buffered answer' }, { type: 'finish', reason: 'stop', usage: { inputTokens: 1, outputTokens: 2 } }])
})

test('chat rejects truncated streams and incomplete tool arguments without a false success', async () => {
  const a = context(() => sse({ choices: [{ delta: { content: 'Partial' } }] }, '[DONE]'))
  await assert.rejects(collect(new NanoGPTLLMProvider(a.ctx).chat({ id: 'm', name: 'M' }, { messages: [] }, {})), /before a finish reason/)
  const b = context(() => sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'x', function: { name: 'test', arguments: '{' } }] }, finish_reason: 'tool_calls' }] }, '[DONE]'))
  await assert.rejects(collect(new NanoGPTLLMProvider(b.ctx).chat({ id: 'm', name: 'M' }, { messages: [] }, {})), /incomplete JSON arguments/)
})

test('native error mapping preserves host error identities and cancellation', async () => {
  assert.ok(nativeError(new NanoGPTError('bad key', { status: 401 })) instanceof AuthError)
  assert.ok(nativeError(new NanoGPTError('slow', { status: 429, retryAfterMs: 5000 })) instanceof RateLimitError)
  assert.ok(nativeError(new NanoGPTError('timeout', { code: 'TIMEOUT' })) instanceof NetworkError)
  const abort = new DOMException('Canceled', 'AbortError')
  assert.equal(nativeError(abort), abort)
  const { ctx } = context(() => json({ error: { message: 'slow down', code: 'rate_limit_exceeded' } }, 429))
  await assert.rejects(collect(new NanoGPTLLMProvider(ctx).chat({ id: 'm', name: 'M' }, { messages: [] }, {})), RateLimitError)
})

test('usage preserves unknown counters and records actual zero', () => {
  assert.deepEqual(mapUsage({}), {})
  assert.deepEqual(mapUsage({ prompt_tokens: 0, cache_read_input_tokens: 0 }, { outputTokens: 12 }), { outputTokens: 12, inputTokens: 0, cacheReadTokens: 0 })
})

test('embedding preserves dimensions options and validates finite vector size', async () => {
  const { ctx, calls } = context(() => json({ data: [{ index: 0, embedding: [0.1, 0.2] }], usage: { total_tokens: 3 } }))
  const provider = new NanoGPTEmbeddingProvider(ctx)
  const result = await provider.embed({ id: 'embed', name: 'Embed', dimensions: 2 }, { text: 'hello' }, { embeddingDefaultsJSON: '{"dimensions":2,"input_type":"document","encoding_format":"base64"}' })
  assert.deepEqual(result, { vector: [0.1, 0.2], inputTokens: 3 })
  assert.equal(requestBody(calls[0]).encoding_format, 'float')
  assert.equal(requestBody(calls[0]).dimensions, 2)
  await assert.rejects(provider.embed({ id: 'embed', name: 'Embed', dimensions: 4 }, { text: 'hello' }, {}), /embedding dimensions/)
})

test('image editing sends every reference and returns sniffed binary MIME', async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])
  const { ctx, calls } = context(() => json({ data: [{ b64_json: png.toString('base64') }] }))
  const provider = new NanoGPTImageProvider(ctx)
  const model = { id: 'image', name: 'Image', maxImageInputs: 2 }
  const result = await provider.generate(model, { prompt: 'Combine', imageInputs: [{ data: new Uint8Array([1]), mediaType: 'image/png' }, { data: new Uint8Array([2]), mediaType: 'image/jpeg' }], params: { seed: 42, output_format: 'jpeg' } }, {})
  assert.equal(calls[0].url.pathname, '/api/v1/images/edits')
  assert.deepEqual(requestBody(calls[0]).imageDataUrls, ['data:image/png;base64,AQ==', 'data:image/jpeg;base64,Ag=='])
  assert.equal(requestBody(calls[0]).response_format, 'b64_json')
  assert.equal(result.mediaType, 'image/png')
  assert.deepEqual(Buffer.from(result.data), png)
  await assert.rejects(provider.generate(model, { prompt: 'many', params: { n: 3 } }, {}), InvalidRequestError)
})

test('image provider does not forward credentials or follow arbitrary output URLs', async () => {
  const { ctx, calls } = context(() => json({ data: [{ url: 'https://evil.example/steal' }] }))
  await assert.rejects(new NanoGPTImageProvider(ctx).generate({ id: 'i', name: 'I' }, { prompt: 'image' }, {}), /non-NanoGPT image URL/)
  assert.equal(calls.length, 1)
})

test('image catalog separates input limits from output counts and avoids false fixed pricing', async () => {
  const { ctx } = context(() => json({ data: [{ id: 'i', supported_parameters: { max_images: 4, max_input_images: 16, resolutions: ['1k', '2k'] }, capabilities: { image_to_image: true }, pricing: { per_image: { '1k': 0.1, '2k': 0.2 } } }] }))
  const [model] = await new NanoGPTImageProvider(ctx).listModels({})
  assert.equal(model.maxImageInputs, 16)
  assert.deepEqual(model.supportedSizes, ['1k', '2k'])
  assert.equal(model.pricing, undefined)
})

test('voice discovery uses model-bound IDs and synthesis preserves binary output/options', async () => {
  const { ctx, calls } = context(call => call.url.pathname.endsWith('audio-models') ? json({ data: [
    { id: 'one', name: 'One', capabilities: { text_to_speech: true }, supported_parameters: { voices: ['alloy'], output_formats: ['wav'] } },
    { id: 'two', capabilities: { text_to_speech: true }, supported_parameters: { voices: ['alloy'] } },
  ] }) : new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/wav' } }))
  const provider = new NanoGPTTTSProvider(ctx)
  const voices = await provider.listVoices({})
  assert.equal(voices.length, 2)
  assert.notEqual(voices[0].id, voices[1].id)
  const result = await provider.speak(voices[0], { text: 'Hello', format: 'mp3', speed: 1.1, extra: { instructions: 'calm' } }, {})
  assert.equal(result.mediaType, 'audio/wav')
  assert.equal(result.warnings?.length, 1)
  const body = requestBody(calls[1])
  assert.equal(body.model, 'one'); assert.equal(body.voice, 'alloy'); assert.equal(body.response_format, 'wav')
  assert.equal(body.instructions, 'calm'); assert.equal(body.stream, false)
})

test('transcription uploads actual bytes with multipart boundary and maps timestamps', async () => {
  const { ctx, calls } = context(call => call.url.pathname.endsWith('audio-models') ? json({ data: [{ id: 'whisper-1', supported_parameters: { response_formats: ['json', 'verbose_json'], timestamp_granularities: ['segment', 'word'] } }] }) : json({ text: 'Hello', language: 'en', duration: 1.2, words: [{ word: 'Hello', start: 0, end: 1.2, speaker_id: 'speaker-1' }] }))
  const result = await new NanoGPTSTTProvider(ctx).transcribe({ id: 'whisper-1', name: 'Whisper' }, { audio: { data: new Uint8Array([1, 2, 3]), mediaType: 'audio/mpeg' }, lang: 'en', timestamps: true, diarize: true, extra: { temperature: 0 } }, {})
  const form = calls[1].init.body
  assert.ok(form instanceof FormData)
  assert.equal(form.get('model'), 'whisper-1')
  assert.equal(form.get('response_format'), 'verbose_json')
  assert.equal(form.get('timestamp_granularities[]'), 'segment')
  assert.equal(form.get('temperature'), '0')
  const file = form.get('file')
  assert.ok(file instanceof Blob)
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), new Uint8Array([1, 2, 3]))
  assert.equal(new Headers(calls[1].init.headers).get('content-type'), null)
  assert.deepEqual(result, { text: 'Hello', language: 'en', durationMs: 1200, segments: [{ start: 0, end: 1.2, text: 'Hello', speaker: 'speaker-1' }] })
})

test('async transcription retains run ID and never resubmits after a polling deadline', async () => {
  const { ctx, calls } = context(() => json({ status: 'pending', run_id: 'job-123' }, 202), { timeoutMs: 100 })
  await assert.rejects(new NanoGPTSTTProvider(ctx).transcribe({ id: 'Elevenlabs-STT', name: 'Async' }, { audio: { data: new Uint8Array([1]), mediaType: 'audio/wav' } }, {}), /job-123.*do not resubmit/)
  assert.equal(calls.length, 1)
})

test('async transcription waits then polls once, normalizing the completed response', async () => {
  const { ctx, calls } = context(call => call.url.pathname.endsWith('/transcriptions') ? json({ status: 'pending', run_id: 'job-123' }, 202) : json({ status: 'completed', transcription: 'Done', metadata: { language: 'en' } }))
  const result = await new NanoGPTSTTProvider(ctx).transcribe({ id: 'Elevenlabs-STT', name: 'Async' }, { audio: { data: new Uint8Array([1]), mediaType: 'audio/wav' } }, {})
  assert.equal(result.text, 'Done')
  assert.equal(calls.length, 2)
  assert.equal(calls[1].url.pathname, '/api/transcribe/status')
  assert.deepEqual(requestBody(calls[1]), { runId: 'job-123' })
})

test('voice-cloning workflows are excluded from native STT text models', async () => {
  const { ctx } = context(() => json({ data: [{ id: 'whisper-1', supported_parameters: { max_duration_seconds: 600, supported_languages: ['auto', 'en'] }, pricing: { per_minute: 0.01 } }, { id: 'qwen-voice-clone' }] }))
  const models = await new NanoGPTSTTProvider(ctx).listModels({})
  assert.deepEqual(models.map(model => model.id), ['whisper-1'])
  assert.equal(models[0].maxAudioSeconds, 600)
  assert.deepEqual(models[0].supportedLanguages, ['en'])
  assert.throws(() => mapTranscript({ speaker_embedding_url: 'https://example.test/clone' }), ProviderServerError)
})

test('native search maps domain/date controls and Linkup sourced-answer results', async () => {
  const { ctx, calls } = context(() => json({ data: { answer: 'Found it.', sources: [{ name: 'Example', url: 'https://example.com/post', snippet: 'A result', published_date: '2026-12-01' }] } }))
  const result = await new NanoGPTSearchProvider(ctx).search({ query: 'example', count: 2, answer: true, domains: { include: ['example.com'] }, freshness: 'week' }, {})
  const payload = requestBody(calls[0])
  assert.equal(calls[0].url.pathname, '/api/web')
  assert.equal(payload.provider, 'linkup'); assert.equal(payload.outputType, 'sourcedAnswer')
  assert.deepEqual(payload.includeDomains, ['example.com'])
  assert.match(payload.fromDate, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(result.results[0].domain, 'example.com')
  assert.deepEqual(result.answer, { text: 'Found it.', citations: [{ url: 'https://example.com/post', title: 'Example' }] })
})


test('timestamp requests respect model formats and warn when upstream has no timestamps', async () => {
  const { ctx, calls } = context(call => call.url.pathname.endsWith('audio-models') ? json({ data: [{ id: 'json-only', supported_parameters: { response_formats: ['json'], timestamp_granularities: [] } }] }) : json({ text: 'Plain transcript' }))
  const result = await new NanoGPTSTTProvider(ctx).transcribe({ id: 'json-only', name: 'JSON only' }, { audio: { data: new Uint8Array([1]), mediaType: 'audio/wav' }, timestamps: true }, {})
  const body = calls[1].init.body as FormData
  assert.equal(body.get('response_format'), 'json')
  assert.equal(body.has('timestamp_granularities[]'), false)
  assert.match(result.warnings?.[0] ?? '', /no timestamped segments/)
})


test('auth accepts recognized OAuth inference keys without the optional balance scope', async () => {
  const { ctx } = context(() => json({ error: { code: 'insufficient_scope', message: 'balance.read is required' } }, 403))
  const result = await new NanoGPTLLMProvider(ctx).authenticate({})
  assert.equal(result.valid, true)
  assert.match(result.accountLabel ?? '', /balance.read unavailable/)
  const denied = context(() => json({ error: { code: 'forbidden', message: 'Access denied' } }, 403))
  assert.equal((await new NanoGPTLLMProvider(denied.ctx).authenticate({})).valid, false)
})
