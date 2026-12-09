import { Buffer } from 'node:buffer'
import {
  AuthError, ContextOverflowError, HivekeepProviderError, InvalidRequestError,
  NetworkError, ProviderServerError, RateLimitError, downgradeEffort,
  type AuthResult, type ChatChunk, type ChatRequest, type ConfigField,
  type EmbedRequest, type EmbedResult, type EmbeddingModel, type EmbeddingProvider,
  type FinishReason, type HivekeepMessage, type ImageModel, type ImageModelParamsSchema,
  type ImageParamSpec, type ImageProvider, type ImageRequest, type ImageResult,
  type LLMModel, type LLMProvider, type PluginContext, type PluginProvider,
  type ProviderConfig, type SearchProvider, type SearchRequest, type SearchResult,
  type SpeakRequest, type SpeakResult, type STTProvider, type ThinkingEffort,
  type TranscribeRequest, type TranscribeResult, type TranscriptionModel,
  type TTSProvider, type Usage, type Voice,
} from '@hivekeep/sdk'
import { NanoGPTClient, NanoGPTError, retryAfterMs } from './client.ts'
import { readJSONOptions, type PluginConfig } from './config.ts'

type Json = Record<string, any>
const record = (value: unknown): Json => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Json : {}
const list = (value: unknown): any[] => Array.isArray(value) ? value : []
const strings = (value: unknown): string[] => list(value).filter((item): item is string => typeof item === 'string')
const number = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) ? value : undefined
const text = (value: unknown): string | undefined => typeof value === 'string' ? value : undefined
const EFFORTS: ThinkingEffort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']
const SIGNATURE_PREFIX = 'nanogpt-replay-v1:'

/** Keep the host's native error identities so its retries/auth UI work correctly. */
export function nativeError(error: unknown): Error {
  if (error instanceof HivekeepProviderError) return error
  if (error instanceof Error && error.name === 'AbortError') return error
  const value = record(error)
  const message = error instanceof Error ? error.message : text(value.message) ?? 'NanoGPT provider request failed.'
  const status = number(value.status)
  const code = String(value.code ?? '').toLowerCase()
  if (status === 401 || status === 403 || code === 'missing_credential' || code.includes('authentication') || code.includes('invalid_api_key')) return new AuthError(message, error)
  if (status === 429 || code.includes('rate_limit')) return new RateLimitError(message, number(value.retryAfterMs), error)
  if (code.includes('context_length') || code.includes('context_window') || code === 'context_overflow') return new ContextOverflowError(message, undefined, undefined, error)
  if (status !== undefined && status >= 400 && status < 500) return new InvalidRequestError(message, error)
  if (code === 'timeout' || code.includes('network') || error instanceof TypeError) return new NetworkError(message, error)
  return new ProviderServerError(message, status, error)
}

function catalog(value: unknown): Json[] {
  const data = record(value).data
  if (!Array.isArray(data)) throw new ProviderServerError('NanoGPT model catalog did not contain a data array.')
  return data.map(record).filter(row => typeof row.id === 'string' && row.available !== false)
}

function dataUrl(data: Uint8Array, mediaType: string): string {
  return `data:${mediaType};base64,${Buffer.from(data).toString('base64')}`
}

function configFields(hasGlobalKey: boolean): readonly ConfigField[] {
  return [
    { key: 'apiKey', type: 'secret', label: 'NanoGPT API key', required: !hasGlobalKey, description: 'Overrides the plugin-wide key for this configured provider. Leave blank to use the plugin key.' },
    { key: 'chatDefaultsJSON', type: 'text', label: 'Chat defaults (JSON)', description: 'Any NanoGPT chat fields: provider routing, caching, reasoning, structured output, web search, BYOK, sampling and privacy. Native messages/model/stream are controlled by Hivekeep.' },
    { key: 'embeddingDefaultsJSON', type: 'text', label: 'Embedding defaults (JSON)', description: 'For example {"dimensions":1024,"input_type":"document"}. Model/input/float output remain controlled by Hivekeep.' },
    { key: 'imageDefaultsJSON', type: 'text', label: 'Image defaults (JSON)', description: 'Model-specific image controls. Use an API tool for multiple outputs; the native image interface returns one image.' },
    { key: 'speechDefaultsJSON', type: 'text', label: 'Speech defaults (JSON)', description: 'Voice/style controls, instructions, custom cloned voices and other speech options.' },
    { key: 'transcriptionDefaultsJSON', type: 'text', label: 'Transcription defaults (JSON)', description: 'Additional transcription fields, such as vocabulary hints and diarization controls.' },
    { key: 'searchDefaultsJSON', type: 'text', label: 'Search defaults (JSON)', description: 'For example {"provider":"linkup","depth":"standard"}. Additional search controls pass through.' },
  ]
}

abstract class ProviderBase {
  readonly type = 'nanogpt'
  readonly displayName = 'NanoGPT'
  readonly apiKeyUrl = 'https://nano-gpt.com/api'
  readonly configSchema: readonly ConfigField[]
  constructor(protected readonly ctx: PluginContext<PluginConfig>) {
    this.configSchema = configFields(Boolean(ctx.config.apiKey))
  }
  protected client(config: ProviderConfig): NanoGPTClient {
    return new NanoGPTClient({
      apiKey: config.apiKey || this.ctx.config.apiKey,
      fetch: this.ctx.http.fetch.bind(this.ctx.http) as typeof fetch,
      timeoutMs: this.ctx.config.timeoutMs,
      maxRetries: this.ctx.config.maxRetries,
    })
  }
  protected defaults(config: ProviderConfig, key: string): Json {
    try {
      const global = key === 'chatDefaultsJSON' ? readJSONOptions(this.ctx.config.chatDefaultsJSON, key) : {}
      return { ...global, ...readJSONOptions(config[key], key) }
    } catch (error) {
      throw new InvalidRequestError(error instanceof Error ? error.message : 'Invalid provider defaults JSON.', error)
    }
  }
  protected async run<T>(operation: () => Promise<T>): Promise<T> {
    try { return await operation() } catch (error) { throw nativeError(error) }
  }
  async authenticate(config: ProviderConfig): Promise<AuthResult> {
    if (!(config.apiKey || this.ctx.config.apiKey)?.trim()) return { valid: false, error: 'Configure a NanoGPT API key in the plugin or provider settings.' }
    try {
      // Catalogs are public, so they cannot validate credentials.
      await this.client(config).request('/api/check-balance', { method: 'POST', json: {} })
      return { valid: true }
    } catch (error) {
      // OAuth-issued inference keys may omit balance.read. This specific response
      // proves the credential was recognized, while the balance probe is out of scope.
      if (error instanceof NanoGPTError && error.status === 403 && error.code === 'insufficient_scope') {
        return { valid: true, accountLabel: 'NanoGPT scoped credential (balance.read unavailable)' }
      }
      return { valid: false, error: nativeError(error).message }
    }
  }
}

/** NanoGPT prompt/completion prices are per million; cache *Per1kTokens are per thousand. */
export function mapLLMModel(row: Json): LLMModel {
  const capabilities = record(row.capabilities)
  const prices = record(row.pricing)
  const efforts = strings(row.reasoning_efforts).filter((effort): effort is ThinkingEffort => EFFORTS.includes(effort as ThinkingEffort))
  const prompt = number(prices.prompt)
  const completion = number(prices.completion)
  const cacheRead = number(prices.cacheReadInputPer1kTokens)
  const cacheWrite = number(prices.cacheWriteInputPer1kTokens)
  const result: LLMModel = {
    id: row.id, name: text(row.name) ?? row.id,
    contextWindow: number(row.context_length), maxOutput: number(row.max_output_tokens),
    supportsImageInput: typeof capabilities.vision === 'boolean' ? capabilities.vision : undefined,
    // Hivekeep 0.13 has no PDF block, so do not advertise a native path for PDFs.
    supportsParallelTools: typeof capabilities.parallel_tool_calls === 'boolean' ? capabilities.parallel_tool_calls : undefined,
    supportsPromptCaching: cacheRead !== undefined || cacheWrite !== undefined || capabilities.prompt_caching === true,
    maxTools: capabilities.tool_calling === false ? 0 : number(row.max_tools),
  }
  if (efforts.length) result.thinking = { efforts }
  else if (capabilities.reasoning === true) result.thinking = { efforts: [], note: 'This model supports reasoning; its effort levels are not advertised. Set supported reasoning fields in Chat defaults JSON.' }
  if (prompt !== undefined && completion !== undefined && (prices.currency === undefined || prices.currency === 'USD')) {
    result.pricing = { input: prompt, output: completion, ...(cacheRead !== undefined ? { cacheRead: cacheRead * 1000 } : {}), ...(cacheWrite !== undefined ? { cacheWrite: cacheWrite * 1000 } : {}) }
  }
  return result
}

/** Convert ordered native blocks, preserving cache hints and tool-result boundaries. */
export function toChatMessages(request: ChatRequest): Json[] {
  const messages: Json[] = []
  const partsFor = (blocks: HivekeepMessage['content']): Json[] => blocks.flatMap<Json>(block => {
    if (block.type === 'text') return [{ type: 'text', text: block.text, ...(block.cacheControl ? { cache_control: block.cacheControl } : {}) }]
    if (block.type === 'image') return [{ type: 'image_url', image_url: { url: dataUrl(block.data, block.mediaType) }, ...(block.cacheControl ? { cache_control: block.cacheControl } : {}) }]
    return []
  })
  const contentFor = (parts: Json[]): unknown => parts.every(part => part.type === 'text' && !part.cache_control) ? parts.map(part => part.text).join('\n') : parts
  if (request.system?.length) messages.push({ role: 'system', content: contentFor(partsFor(request.system)) })
  for (const message of request.messages) {
    if (message.role === 'assistant') {
      const parts = partsFor(message.content)
      const calls = message.content.filter(block => block.type === 'tool-use').map(block => ({ id: block.id, type: 'function', function: { name: block.name, arguments: JSON.stringify(block.args ?? {}) }, ...(block.cacheControl ? { cache_control: block.cacheControl } : {}) }))
      const thinking = message.content.filter(block => block.type === 'thinking')
      const output: Json = { role: 'assistant', content: parts.length ? contentFor(parts) : null }
      if (calls.length) output.tool_calls = calls
      const reasoning = thinking.map(block => block.text).join('')
      if (thinking.length) { output.reasoning = reasoning; output.reasoning_content = reasoning }
      for (const block of thinking) {
        if (!block.signature?.startsWith(SIGNATURE_PREFIX)) continue
        try {
          const replay = record(JSON.parse(block.signature.slice(SIGNATURE_PREFIX.length)))
          if (Array.isArray(replay.reasoning_details)) output.reasoning_details = replay.reasoning_details
          if (!reasoning && typeof replay.reasoning === 'string') { output.reasoning = replay.reasoning; output.reasoning_content = replay.reasoning }
        } catch { throw new InvalidRequestError('A stored NanoGPT reasoning signature is malformed; start a new conversation.') }
      }
      messages.push(output)
    } else {
      let pending: HivekeepMessage['content'] = []
      const flush = () => {
        const parts = partsFor(pending)
        if (parts.length) messages.push({ role: 'user', content: contentFor(parts) })
        pending = []
      }
      for (const block of message.content) {
        if (block.type === 'tool-result') {
          flush()
          messages.push({ role: 'tool', tool_call_id: block.toolUseId, content: block.content, ...(block.cacheControl ? { cache_control: block.cacheControl } : {}) })
        } else pending.push(block)
      }
      flush()
    }
  }
  return messages
}

export function mapUsage(raw: unknown, previous: Usage = {}): Usage {
  const value = record(raw)
  const inputDetails = record(value.prompt_tokens_details ?? value.input_tokens_details)
  const outputDetails = record(value.completion_tokens_details ?? value.output_tokens_details)
  const additions: Usage = {
    inputTokens: number(value.prompt_tokens ?? value.input_tokens),
    outputTokens: number(value.completion_tokens ?? value.output_tokens),
    cacheReadTokens: number(value.cache_read_input_tokens ?? inputDetails.cached_tokens),
    cacheWriteTokens: number(value.cache_creation_input_tokens ?? inputDetails.cache_write_tokens),
    reasoningTokens: number(outputDetails.reasoning_tokens ?? value.reasoning_tokens),
  }
  return { ...previous, ...Object.fromEntries(Object.entries(additions).filter(([, value]) => value !== undefined)) }
}

const finishReason = (value: string | undefined): FinishReason => {
  if (value === 'stop' || value === 'length' || value === 'error') return value
  if (value === 'tool_calls' || value === 'function_call') return 'tool-calls'
  if (value === 'content_filter') return 'content-filter'
  if (value === 'cancelled' || value === 'aborted') return 'aborted'
  return 'unknown'
}

export class NanoGPTLLMProvider extends ProviderBase implements LLMProvider {
  readonly defaultMaxTools = 128
  readonly billing = 'per-token' as const
  async listModels(config: ProviderConfig): Promise<LLMModel[]> {
    return this.run(async () => catalog(await this.client(config).request('/api/v1/models', { query: { detailed: true }, auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' })).map(mapLLMModel))
  }
  async *chat(model: LLMModel, request: ChatRequest, config: ProviderConfig): AsyncIterable<ChatChunk> {
    try {
      const defaults = this.defaults(config, 'chatDefaultsJSON')
      const payload: Json = { ...defaults, model: model.id, messages: toChatMessages(request), n: 1, stream: true, stream_options: { ...record(defaults.stream_options), include_usage: true } }
      if (request.temperature !== undefined) payload.temperature = request.temperature
      if (request.maxOutputTokens !== undefined) {
        delete payload.max_tokens; delete payload.max_completion_tokens
        payload[defaults.max_completion_tokens !== undefined ? 'max_completion_tokens' : 'max_tokens'] = request.maxOutputTokens
      }
      if (request.metadata?.userId) payload.user = request.metadata.userId
      if (request.thinkingEffort) {
        const effort = model.thinking?.efforts.length ? downgradeEffort(request.thinkingEffort, model.thinking.efforts) : request.thinkingEffort
        if (effort) payload.reasoning_effort = effort
      }
      // Native tool definitions are authoritative. An explicit model maxTools:0 omits them.
      delete payload.tools
      if (request.tools?.length && model.maxTools !== 0) payload.tools = request.tools.map(item => ({ type: 'function', function: { name: item.name, description: item.description, parameters: item.inputSchema }, ...(item.cacheControl ? { cache_control: item.cacheControl } : {}) }))
      if (!payload.tools) { delete payload.tool_choice; delete payload.parallel_tool_calls }
      const calls = new Map<number, { id: string; name: string; arguments: string }>()
      const reasoningDetails = new Map<string, Json>()
      let reasoning = ''
      let usage: Usage = {}
      let reason: string | undefined
      let sawChoice = false
      const client = this.client(config)
      for await (const event of client.stream('/api/v1/chat/completions', { json: payload, signal: request.signal })) {
        const frame = record(event.data)
        usage = mapUsage(frame.usage, usage)
        const pricing = record(frame.x_nanogpt_pricing)
        if (usage.inputTokens === undefined && number(pricing.inputTokens) !== undefined) usage.inputTokens = pricing.inputTokens
        if (usage.outputTokens === undefined && number(pricing.outputTokens) !== undefined) usage.outputTokens = pricing.outputTokens
        const choices = list(frame.choices)
        const choice = record(choices.find(item => record(item).index === 0) ?? choices[0])
        if (!Object.keys(choice).length) continue
        sawChoice = true
        // Some upstream routes ignore streaming; the transport yields their JSON response once.
        const delta = record(choice.delta ?? choice.message)
        if (typeof delta.content === 'string' && delta.content) yield { type: 'text-delta', text: delta.content }
        if (Array.isArray(delta.content)) for (const part of delta.content) if (typeof part?.text === 'string') yield { type: 'text-delta', text: part.text }
        const reasoningDelta = text(delta.reasoning) ?? text(delta.reasoning_content)
        if (reasoningDelta) { reasoning += reasoningDelta; yield { type: 'thinking-delta', text: reasoningDelta } }
        for (const [position, raw] of list(delta.reasoning_details).entries()) {
          const detail = record(raw)
          const key = String(detail.index ?? detail.id ?? `${detail.type ?? 'detail'}:${position}`)
          const previous = reasoningDetails.get(key) ?? {}
          const merged = { ...previous, ...detail }
          for (const field of ['text', 'data', 'signature']) if (typeof detail[field] === 'string' && typeof previous[field] === 'string') merged[field] = previous[field] + detail[field]
          reasoningDetails.set(key, merged)
        }
        for (const [position, raw] of list(delta.tool_calls).entries()) {
          const item = record(raw)
          const index = number(item.index) ?? position
          const call = calls.get(index) ?? { id: '', name: '', arguments: '' }
          const fn = record(item.function)
          if (typeof item.id === 'string') call.id = item.id
          if (typeof fn.name === 'string' && fn.name !== call.name) call.name += fn.name
          if (typeof fn.arguments === 'string') call.arguments += fn.arguments
          calls.set(index, call)
        }
        if (typeof choice.finish_reason === 'string') reason = choice.finish_reason
      }
      if (request.signal?.aborted) throw request.signal.reason instanceof Error ? request.signal.reason : new DOMException('Request aborted.', 'AbortError')
      if (!sawChoice || reason === undefined) throw new ProviderServerError('NanoGPT chat stream ended before a finish reason; the response may be incomplete.')
      if (reasoning || reasoningDetails.size) yield { type: 'thinking-signature', signature: SIGNATURE_PREFIX + JSON.stringify({ reasoning, ...(reasoningDetails.size ? { reasoning_details: [...reasoningDetails.values()] } : {}) }) }
      for (const [, call] of [...calls.entries()].sort(([a], [b]) => a - b)) {
        if (!call.id || !call.name) throw new ProviderServerError('NanoGPT returned an incomplete tool call.')
        let args: unknown
        try { args = JSON.parse(call.arguments || '{}') } catch { throw new ProviderServerError(`NanoGPT returned incomplete JSON arguments for tool ${call.name}.`) }
        yield { type: 'tool-use', id: call.id, name: call.name, args }
      }
      yield { type: 'finish', reason: finishReason(reason), usage }
    } catch (error) { throw nativeError(error) }
  }
}

export class NanoGPTEmbeddingProvider extends ProviderBase implements EmbeddingProvider {
  async listModels(config: ProviderConfig): Promise<EmbeddingModel[]> {
    return this.run(async () => catalog(await this.client(config).request('/api/v1/embedding-models', { auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' })).map(row => {
      const overrides = this.defaults(config, 'embeddingDefaultsJSON')
      const price = number(record(row.pricing).per_million_tokens)
      return { id: row.id, name: text(row.name) ?? row.id, dimensions: number(overrides.dimensions) ?? number(row.dimensions), maxInputTokens: number(row.max_tokens), ...(price !== undefined ? { pricing: { input: price } } : {}) }
    }))
  }
  async embed(model: EmbeddingModel, request: EmbedRequest, config: ProviderConfig): Promise<EmbedResult> {
    return this.run(async () => {
      const payload: Json = { ...this.defaults(config, 'embeddingDefaultsJSON'), model: model.id, input: request.text, encoding_format: 'float' }
      const result = await this.client(config).request('/api/v1/embeddings', { json: payload, signal: request.signal })
      const rows = list(result?.data).sort((a, b) => (number(a?.index) ?? 0) - (number(b?.index) ?? 0))
      const vector = rows[0]?.embedding
      if (rows.length !== 1 || !Array.isArray(vector) || !vector.length || vector.some(value => typeof value !== 'number' || !Number.isFinite(value))) throw new ProviderServerError('NanoGPT returned an invalid single-input embedding vector.')
      if (model.dimensions !== undefined && model.dimensions !== vector.length) throw new ProviderServerError(`NanoGPT returned ${vector.length} embedding dimensions; the configured model requires ${model.dimensions}. Refresh models after changing dimensions.`)
      return { vector, inputTokens: number(result?.usage?.prompt_tokens ?? result?.usage?.total_tokens) }
    })
  }
}

function imageMime(bytes: Uint8Array, fallback = 'image/png'): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (Buffer.from(bytes.subarray(0, 6)).toString() === 'GIF89a' || Buffer.from(bytes.subarray(0, 6)).toString() === 'GIF87a') return 'image/gif'
  if (Buffer.from(bytes.subarray(0, 4)).toString() === 'RIFF' && Buffer.from(bytes.subarray(8, 12)).toString() === 'WEBP') return 'image/webp'
  return fallback
}

export class NanoGPTImageProvider extends ProviderBase implements ImageProvider {
  async listModels(config: ProviderConfig): Promise<ImageModel[]> {
    return this.run(async () => catalog(await this.client(config).request('/api/v1/image-models', { query: { detailed: true }, auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' })).map(row => {
      const params = record(row.supported_parameters)
      const prices = record(row.pricing)
      const perImage = number(prices.per_image)
      const perSize = Object.values(record(prices.per_image)).map(number).filter((value): value is number => value !== undefined)
      // The host supports one number only; show a fixed tariff only when all catalog sizes agree.
      const fixedPrice = perImage ?? (perSize.length && perSize.every(value => value === perSize[0]) ? perSize[0] : undefined)
      return { id: row.id, name: text(row.name) ?? row.id, supportedSizes: strings(params.resolutions), maxImageInputs: number(params.max_input_images) ?? number(record(params.input_image_constraints).max_items) ?? (record(row.capabilities).image_to_image ? 1 : 0), ...(fixedPrice !== undefined ? { pricing: { perImage: fixedPrice } } : {}) }
    }))
  }
  async describeModel(model: ImageModel, config: ProviderConfig): Promise<ImageModelParamsSchema> {
    return this.run(async () => {
      const row = catalog(await this.client(config).request('/api/v1/image-models', { query: { detailed: true }, auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' })).find(row => row.id === model.id)
      const result: Record<string, ImageParamSpec> = {}
      for (const [key, value] of Object.entries(record(row?.supported_parameters))) {
        if (/^(max_|min_|fixed_|input_|prompt_length|resolutions)/.test(key)) continue
        const choices = strings(value)
        if (choices.length) result[key] = { type: 'string', enum: choices }
        else if (record(value).type && ['string', 'number', 'integer', 'boolean'].includes(record(value).type)) {
          const spec = record(value)
          result[key] = { type: spec.type, ...(text(spec.description) ? { description: spec.description } : {}), ...(number(spec.minimum) !== undefined ? { minimum: spec.minimum } : {}), ...(number(spec.maximum) !== undefined ? { maximum: spec.maximum } : {}), ...(strings(spec.enum).length ? { enum: strings(spec.enum) } : {}) } as ImageParamSpec
        }
      }
      return { params: result }
    })
  }
  async generate(model: ImageModel, request: ImageRequest, config: ProviderConfig): Promise<ImageResult> {
    return this.run(async () => {
      const options: Json = { ...this.defaults(config, 'imageDefaultsJSON'), ...request.params }
      if (options.n !== undefined && options.n !== 1) throw new InvalidRequestError('The Hivekeep native image interface returns one image. Use the NanoGPT image API tool or bridge for n > 1.')
      if (request.imageInputs?.length && model.maxImageInputs !== undefined && request.imageInputs.length > model.maxImageInputs) throw new InvalidRequestError(`The model accepts at most ${model.maxImageInputs} reference images.`)
      const payload: Json = { ...options, model: model.id, prompt: request.prompt, n: 1, response_format: 'b64_json' }
      if (request.size) payload.size = request.size
      if (request.imageInputs?.length === 1) { payload.imageDataUrl = dataUrl(request.imageInputs[0].data, request.imageInputs[0].mediaType); delete payload.imageDataUrls }
      else if (request.imageInputs?.length) { payload.imageDataUrls = request.imageInputs.map(item => dataUrl(item.data, item.mediaType)); delete payload.imageDataUrl }
      const endpoint = request.imageInputs?.length ? '/api/v1/images/edits' : '/api/v1/images/generations'
      const result = await this.client(config).request(endpoint, { json: payload, signal: request.signal })
      const images = list(result?.data)
      const first = record(images[0])
      if (images.length > 1) this.ctx.log.warn('This image model returned multiple fixed outputs. The native image result contains the first; use the API tool or bridge to retain every output.')
      const encoded = text(first.b64_json)
      const fallbackMime = text(first.mime_type ?? first.media_type) ?? ({ jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }[String(payload.output_format)] ?? 'image/png')
      if (encoded) {
        const base64 = encoded.replace(/^data:[^;,]+;base64,/, '').replace(/\s/g, '')
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 === 1) throw new ProviderServerError('NanoGPT returned invalid base64 image data.')
        const data = new Uint8Array(Buffer.from(base64, 'base64'))
        if (!data.length) throw new ProviderServerError('NanoGPT returned empty image data.')
        return { data, mediaType: imageMime(data, fallbackMime) }
      }
      if (typeof first.url === 'string') {
        // Signed NanoGPT recovery URLs can be returned by some routes. Never attach credentials.
        const url = new URL(first.url)
        if (url.protocol !== 'https:' || url.username || url.password || !['nano-gpt.com', 'api.nano-gpt.com'].includes(url.hostname)) throw new ProviderServerError('NanoGPT returned a non-NanoGPT image URL despite b64_json. Use the raw API result to retrieve that media URL explicitly.')
        const deadline = AbortSignal.timeout(this.ctx.config.timeoutMs ?? 180_000)
        const signal = request.signal ? AbortSignal.any([request.signal, deadline]) : deadline
        const response = await this.ctx.http.fetch(url.href, { signal, redirect: 'error' })
        if (!response.ok) { await response.body?.cancel(); throw new ProviderServerError(`Generated image download failed (HTTP ${response.status}).`, response.status) }
        const data = new Uint8Array(await response.arrayBuffer())
        if (!data.length) throw new ProviderServerError('NanoGPT returned an empty generated image.')
        return { data, mediaType: imageMime(data, response.headers.get('content-type')?.split(';')[0] ?? fallbackMime) }
      }
      throw new ProviderServerError('NanoGPT returned no generated image data.')
    })
  }
}

const AUDIO_MIMES: Record<string, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', opus: 'audio/opus', pcm: 'audio/pcm', flac: 'audio/flac', aac: 'audio/aac', ogg: 'audio/ogg' }

export class NanoGPTTTSProvider extends ProviderBase implements TTSProvider {
  readonly capabilities = { supportsStreaming: false, supportsInstructions: true, supportsSpeedControl: true, supportsLanguageOverride: true, supportedFormats: ['mp3', 'wav', 'opus', 'pcm'] as const }
  async listVoices(config: ProviderConfig): Promise<Voice[]> {
    return this.run(async () => {
      const rows = catalog(await this.client(config).request('/api/v1/audio-models', { query: { type: 'tts', detailed: true }, auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' }))
      return rows.filter(row => record(row.capabilities).text_to_speech !== false).flatMap(row => {
        const params = record(row.supported_parameters)
        const voices: unknown[] = list(params.voices)
        return (voices.length ? voices : [null]).map(item => {
          const detail = record(item)
          const id = typeof item === 'string' ? item : text(detail.id ?? detail.voice_id ?? detail.name)
          return {
            id: `${encodeURIComponent(row.id)}::${encodeURIComponent(id ?? 'default')}`,
            name: `${text(row.name) ?? row.id} / ${text(detail.name) ?? id ?? 'Default voice'}`,
            model: row.id,
            language: text(detail.language) ?? (strings(params.languages).length === 1 ? params.languages[0] : undefined),
            description: text(detail.description) ?? text(row.description),
            previewUrl: text(detail.preview_url ?? detail.previewUrl),
            metadata: { ...(id ? { voice: id } : {}), supportedParameters: params },
          }
        })
      })
    })
  }
  async speak(voice: Voice, request: SpeakRequest, config: ProviderConfig): Promise<SpeakResult> {
    return this.run(async () => {
      const extra = { ...this.defaults(config, 'speechDefaultsJSON'), ...request.extra }
      const model = voice.model ?? this.ctx.config.ttsModel
      if (!model) throw new InvalidRequestError('Select a NanoGPT voice with a model binding.')
      const payload: Json = { ...extra, model, input: request.text, stream: false }
      const actualVoice = text(extra.voice) ?? text(voice.metadata?.voice)
      if (actualVoice) payload.voice = actualVoice
      const warnings: string[] = []
      const params = record(voice.metadata?.supportedParameters)
      const formats = strings(params.output_formats)
      let format = request.format ?? text(extra.response_format) ?? 'mp3'
      if (formats.length && !formats.includes(format)) { format = formats[0]; warnings.push(`Selected model returns ${format}; requested audio format is unavailable.`) }
      payload.response_format = format
      if (request.speed !== undefined) payload.speed = request.speed
      if (request.sampleRate !== undefined) payload.sample_rate = request.sampleRate
      if (request.lang) payload.language = request.lang
      const client = this.client(config)
      const response = await client.raw('/api/v1/audio/speech', { json: payload, signal: request.signal })
      if (!response.ok) throw await client.errorFromResponse(response)
      const mediaType = response.headers.get('content-type')?.split(';')[0] ?? AUDIO_MIMES[format] ?? 'application/octet-stream'
      if (mediaType.includes('json')) { await response.body?.cancel(); throw new ProviderServerError('Expected completed audio bytes; NanoGPT returned JSON. Use the native TTS API workflow tool for this model.') }
      const audio = new Uint8Array(await response.arrayBuffer())
      if (!audio.length) throw new ProviderServerError('NanoGPT returned an empty audio file.')
      return { audio, mediaType, ...(warnings.length ? { warnings } : {}) }
    })
  }
}

const AUDIO_EXTENSIONS: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/webm': 'webm', 'video/webm': 'webm', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }
function appendForm(form: FormData, key: string, value: unknown): void {
  if (value === undefined || value === null) return
  if (Array.isArray(value)) for (const item of value) form.append(key.endsWith('[]') ? key : `${key}[]`, typeof item === 'object' ? JSON.stringify(item) : String(item))
  else form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value))
}
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError'))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve() }, ms)
    const abort = () => { clearTimeout(timer); reject(signal?.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError')) }
    signal?.addEventListener('abort', abort, { once: true })
  })
}

export function mapTranscript(raw: unknown): TranscribeResult {
  if (typeof raw === 'string') return { text: raw }
  const value = record(raw)
  const nested = record(value.transcription)
  const transcript = text(value.text) ?? text(value.transcription) ?? text(nested.text)
  if (transcript === undefined) throw new ProviderServerError('NanoGPT returned no transcription text.')
  const metadata = record(value.metadata)
  const segmentRows = list(value.segments ?? nested.segments ?? metadata.segments ?? value.words ?? nested.words ?? metadata.words)
  const segments = segmentRows.map(record).filter(item => number(item.start) !== undefined && number(item.end) !== undefined && typeof (item.text ?? item.word) === 'string').map(item => ({ start: item.start as number, end: item.end as number, text: String(item.text ?? item.word), ...(text(item.speaker ?? item.speaker_id) ? { speaker: text(item.speaker ?? item.speaker_id) } : {}) }))
  const duration = number(value.duration ?? nested.duration ?? metadata.duration)
  return { text: transcript, language: text(value.language ?? nested.language ?? metadata.language), ...(duration !== undefined ? { durationMs: duration * 1000 } : {}), ...(segments.length ? { segments } : {}) }
}

export class NanoGPTSTTProvider extends ProviderBase implements STTProvider {
  readonly capabilities = { supportsLanguageHint: true, supportsAutoDetectLanguage: true, supportsDiarization: true, supportsTimestamps: true, supportsPromptBiasing: true, supportsStreaming: false }
  async listModels(config: ProviderConfig): Promise<TranscriptionModel[]> {
    return this.run(async () => catalog(await this.client(config).request('/api/v1/audio-models', { query: { type: 'stt', detailed: true }, auth: config.apiKey || this.ctx.config.apiKey ? 'apiKey' : 'none' })).filter(row => !/voice[-_/ ]?clone/i.test(row.id) && record(row.capabilities).speech_to_text !== false).map(row => {
      const params = record(row.supported_parameters)
      const price = number(record(row.pricing).per_minute)
      return { id: row.id, name: text(row.name) ?? row.id, supportedLanguages: strings(params.supported_languages ?? params.languages).filter(lang => lang !== 'auto'), maxAudioSeconds: number(params.max_duration_seconds), ...(price !== undefined ? { pricing: { perAudioMinute: price } } : {}) }
    }))
  }
  async transcribe(model: TranscriptionModel, request: TranscribeRequest, config: ProviderConfig): Promise<TranscribeResult> {
    return this.run(async () => {
      const client = this.client(config)
      const defaults: Json = { ...this.defaults(config, 'transcriptionDefaultsJSON'), ...request.extra }
      const warnings: string[] = []
      let responseFormat = 'json'
      let granularity: string | undefined
      if (request.timestamps) {
        // Native STT capability flags apply to the whole family. Consult the selected
        // model before requesting verbose JSON, which several live models reject.
        const descriptor = catalog(await client.request('/api/v1/audio-models', { query: { type: 'stt', detailed: true }, signal: request.signal })).find(row => row.id === model.id)
        const parameters = record(descriptor?.supported_parameters)
        const formats = strings(parameters.response_formats)
        const granularities = strings(parameters.timestamp_granularities)
        if (!formats.length || formats.includes('verbose_json')) responseFormat = 'verbose_json'
        if (granularities.includes('segment')) granularity = 'segment'
        else if (granularities.includes('word')) granularity = 'word'
        else if (!descriptor) granularity = 'segment'
      }
      const payload: Json = { ...defaults, model: model.id, response_format: defaults.response_format ?? responseFormat }
      if (request.lang) payload.language = request.lang
      if (request.prompt) payload.prompt = request.prompt
      if (request.diarize !== undefined) payload.diarize = request.diarize
      if (granularity && payload['timestamp_granularities[]'] === undefined && payload.timestamp_granularities === undefined) payload['timestamp_granularities[]'] = [granularity]
      // File inputs are exclusively the host-provided bytes; do not accept shadow uploads/URLs.
      for (const key of ['file', 'file_url', 'audio_url', 'stream']) delete payload[key]
      const form = new FormData()
      for (const [key, value] of Object.entries(payload)) appendForm(form, key, value)
      const mediaType = request.audio.mediaType.split(';')[0]
      form.append('file', new Blob([new Uint8Array(request.audio.data)], { type: mediaType }), `audio.${AUDIO_EXTENSIONS[mediaType] ?? 'bin'}`)
      const response = await client.raw('/api/v1/audio/transcriptions', { body: form, signal: request.signal })
      if (!response.ok) throw await client.errorFromResponse(response)
      const contentType = response.headers.get('content-type') ?? ''
      let result: any = contentType.includes('json') ? await response.json() : await response.text()
      const job = record(result)
      const runId = text(job.run_id ?? job.runId ?? job.request_id)
      if (response.status === 202 || (runId && ['pending', 'queued', 'processing'].includes(String(job.status).toLowerCase()))) {
        if (!runId) throw new ProviderServerError('NanoGPT accepted an asynchronous transcription but returned no run ID.')
        const deadline = Date.now() + (this.ctx.config.timeoutMs ?? 180_000)
        let delay = Math.max(3000, retryAfterMs(response.headers.get('x-poll-after')) ?? 3000)
        for (;;) {
          if (Date.now() + delay >= deadline) throw new NetworkError(`Transcription is still running (${runId}). Resume /api/transcribe/status with runId; do not resubmit the audio.`)
          await wait(delay, request.signal)
          const polled = await client.raw('/api/transcribe/status', { json: { runId }, signal: request.signal })
          if (polled.status === 503) { delay = Math.max(3000, retryAfterMs(polled.headers.get('retry-after')) ?? 3000); await polled.body?.cancel(); continue }
          if (!polled.ok) throw await client.errorFromResponse(polled)
          result = await polled.json()
          if (String(result?.status).toLowerCase() === 'completed') break
          const state = record(result?.data ?? result)
          if (['failed', 'error', 'cancelled', 'canceled'].includes(String(state.status).toLowerCase())) throw new ProviderServerError(client.redact(text(state.error?.message ?? state.error) ?? `Transcription job ${runId} failed.`))
          delay = Math.max(3000, retryAfterMs(polled.headers.get('x-poll-after')) ?? 3000)
        }
      }
      const mapped = mapTranscript(result)
      if (request.timestamps && !mapped.segments?.length) warnings.push('This model returned no timestamped segments. Choose a model with timestamp support or use its documented native API options.')
      if (request.diarize && !mapped.segments?.some(segment => segment.speaker)) warnings.push('This model returned no speaker labels. Diarization support varies by model.')
      return { ...mapped, ...(warnings.length ? { warnings } : {}) }
    })
  }
}

export class NanoGPTSearchProvider extends ProviderBase implements SearchProvider {
  readonly capabilities = { supportsAnswer: true, supportsFreshness: true, supportsDomainFilter: true, supportsLanguage: false, supportsLocation: false }
  async search(request: SearchRequest, config: ProviderConfig): Promise<SearchResult> {
    return this.run(async () => {
      const payload: Json = { provider: 'linkup', ...this.defaults(config, 'searchDefaultsJSON'), ...request.extra, query: request.query, operation: 'search' }
      const warnings: string[] = []
      if (request.answer && payload.provider !== 'linkup') warnings.push('Synthesized answers are supported by the Linkup search route; this provider returns search results.')
      payload.outputType = request.answer && payload.provider === 'linkup' ? 'sourcedAnswer' : 'searchResults'
      if (request.count !== undefined) { payload.limit = request.count; payload.maxResults = request.count }
      if (request.domains?.include) payload.includeDomains = request.domains.include
      if (request.domains?.exclude) payload.excludeDomains = request.domains.exclude
      if (request.freshness && request.freshness !== 'all') {
        if (payload.provider === 'sofya') payload.freshness = request.freshness
        else {
          const days = { day: 1, week: 7, month: 30, year: 365 }[request.freshness]
          payload.fromDate = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
        }
      }
      if (request.lang) warnings.push('The common NanoGPT search schema does not guarantee a language filter. Use provider-specific extra fields when available.')
      if (request.location) warnings.push('The common NanoGPT search schema does not guarantee a location filter. Use provider-specific extra fields when available.')
      const raw = await this.client(config).request('/api/web', { json: payload, signal: request.signal })
      const data = raw?.data ?? raw
      const object = record(data)
      const entries = Array.isArray(data) ? data : list(object.results ?? object.sources ?? object.citations)
      const results = entries.map(record).filter(item => typeof (item.url ?? item.link) === 'string').map(item => {
        const url = String(item.url ?? item.link)
        let domain: string | undefined
        try { domain = new URL(url).hostname } catch { /* Preserve upstream result URL for inspection. */ }
        const date = item.publishedAt ?? item.publishedDate ?? item.published_date
        const published = typeof date === 'number' ? date : typeof date === 'string' ? Date.parse(date) : undefined
        return { title: text(item.title ?? item.name) ?? url, url, snippet: text(item.snippet ?? item.description ?? item.content ?? item.text), ...(published !== undefined && Number.isFinite(published) ? { publishedAt: published } : {}), ...(domain ? { domain } : {}) }
      }).slice(0, request.count ?? undefined)
      const answer = text(object.answer ?? object.content ?? object.text)
      return { results, ...(request.answer && answer ? { answer: { text: answer, citations: results.map(item => ({ url: item.url, title: item.title })) } } : {}), ...(warnings.length ? { warnings } : {}) }
    })
  }
}

/** One provider instance per native family; the shared type groups their key in Hivekeep. */
export function createProviders(ctx: PluginContext<PluginConfig>): PluginProvider[] {
  return [new NanoGPTLLMProvider(ctx), new NanoGPTEmbeddingProvider(ctx), new NanoGPTImageProvider(ctx), new NanoGPTTTSProvider(ctx), new NanoGPTSTTProvider(ctx), new NanoGPTSearchProvider(ctx)]
}
