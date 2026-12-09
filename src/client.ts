/** Dependency-free NanoGPT transport. Bodies and unknown API parameters are preserved. */
export type AuthMode = 'apiKey' | 'management' | 'session' | 'none'
export type APIOrigin = 'api' | 'web'
export type QueryValue = string | number | boolean | null | undefined | readonly (string | number | boolean)[]
export interface RequestOptions {
  method?: string
  json?: unknown
  body?: BodyInit | null
  headers?: HeadersInit
  query?: Record<string, QueryValue> | URLSearchParams
  signal?: AbortSignal
  auth?: AuthMode
  origin?: APIOrigin
  responseType?: 'auto' | 'json' | 'text' | 'binary'
}
export interface ClientOptions {
  apiKey?: string
  managementToken?: string
  /** The complete Cookie header obtained from your own NanoGPT session. */
  sessionToken?: string
  baseUrl?: string
  webBaseUrl?: string
  fetch?: typeof globalThis.fetch
  timeoutMs?: number
  /** Retries apply to GET/HEAD only. Inference and mutation requests are never replayed. */
  maxRetries?: number
}
export interface SSEEvent {
  event?: string
  id?: string
  data: any
}

export class NanoGPTError extends Error {
  readonly status?: number
  readonly code?: string
  readonly requestId?: string
  readonly retryAfterMs?: number
  readonly details?: unknown
  constructor(message: string, info: {status?: number; code?: string; requestId?: string; retryAfterMs?: number; details?: unknown} = {}) {
    super(message)
    this.name = 'NanoGPTError'
    Object.assign(this, info)
  }
}

function validOrigin(value: string): string {
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('API base URL must be an origin without a path, credentials, query, or fragment.')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && (local || url.hostname.endsWith('.onion')))) throw new Error('API origins require HTTPS (HTTP is allowed for localhost and Tor).')
  return url.origin
}

/** The path stays on the chosen origin. Query values are passed separately. */
export function validateAPIPath(path: string): void {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\?#\u0000-\u0020]/u.test(path)) throw new Error('Expected an absolute API path, not a URL, query, or fragment.')
  for (const segment of path.split('/')) {
    let decoded = segment
    for (let i = 0; i < 4; i++) {
      if (decoded === '.' || decoded === '..' || /[\\\u0000-\u001f]/u.test(decoded)) throw new Error('Unsafe API path segment.')
      let next: string
      try { next = decodeURIComponent(decoded) } catch { throw new Error('Invalid API path encoding.') }
      if (next === decoded) break
      // An encoded slash is legitimate for model IDs, e.g. openai%2Fgpt-... .
      // It must never introduce dot segments or a backslash after decoding.
      if (next.split('/').some(s => s === '.' || s === '..') || /[\\\u0000-\u001f]/u.test(next)) throw new Error('Unsafe encoded API path segment.')
      decoded = next
    }
  }
}

export function retryAfterMs(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  const millis = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now
  return Number.isFinite(millis) ? Math.min(60_000, Math.max(0, millis)) : undefined
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new DOMException('The operation was aborted.', 'AbortError')
}

async function delay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) throw abortError(signal)
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => { clearTimeout(timer); reject(abortError(signal)) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

const forbiddenHeaders = new Set(['authorization', 'x-api-key', 'cookie', 'host', 'content-length', 'connection', 'transfer-encoding', 'proxy-authorization'])

export class NanoGPTClient {
  private readonly options: ClientOptions
  private readonly apiOrigin: string
  private readonly webOrigin: string
  private readonly fetcher: typeof globalThis.fetch
  private readonly timeoutMs: number
  private readonly retries: number

  constructor(options: ClientOptions = {}) {
    this.options = { ...options }
    this.apiOrigin = validOrigin(options.baseUrl ?? 'https://api.nano-gpt.com')
    this.webOrigin = validOrigin(options.webBaseUrl ?? 'https://nano-gpt.com')
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis)
    this.timeoutMs = options.timeoutMs ?? 180_000
    this.retries = options.maxRetries ?? 2
    if (!Number.isFinite(this.timeoutMs) || this.timeoutMs <= 0 || this.timeoutMs > 3_600_000) throw new Error('timeoutMs must be greater than zero and at most 3600000.')
    if (!Number.isInteger(this.retries) || this.retries < 0 || this.retries > 5) throw new Error('maxRetries must be an integer from 0 to 5.')
  }

  hasCredential(mode: AuthMode): boolean {
    return mode === 'none' || Boolean(mode === 'apiKey' ? this.options.apiKey : mode === 'management' ? this.options.managementToken : this.options.sessionToken)
  }

  /** Remove configured credentials from messages before displaying them. */
  redact(value: unknown): any {
    if (typeof value === 'string') {
      let result = value
      const cookieValues = this.options.sessionToken?.split(';').map(pair => pair.slice(pair.indexOf('=') + 1).trim()).filter(value => value.length >= 4) ?? []
      for (const secret of [this.options.apiKey, this.options.managementToken, this.options.sessionToken, ...cookieValues]) {
        if (secret) result = result.split(secret).join('[REDACTED]')
      }
      return result.replace(/\bsk-nano-[A-Za-z0-9_-]+/g, '[REDACTED]')
    }
    if (Array.isArray(value)) return value.map(v => this.redact(v))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, /^(authorization|cookie|api_?key|access_?token|refresh_?token)$/i.test(k) ? '[REDACTED]' : this.redact(v)]))
    return value
  }

  private url(path: string, options: RequestOptions): URL {
    validateAPIPath(path)
    const url = new URL(path, options.origin === 'web' ? this.webOrigin : this.apiOrigin)
    if (options.query instanceof URLSearchParams) url.search = options.query.toString()
    else for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value == null) continue
      if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, String(item))
      else url.searchParams.set(key, String(value))
    }
    return url
  }

  private headers(options: RequestOptions): Headers {
    const headers = new Headers(options.headers)
    for (const key of forbiddenHeaders) if (headers.has(key)) throw new Error(`Header ${key} is managed by the client; use configured credentials.`)
    const auth = options.auth ?? 'apiKey'
    const token = auth === 'management' ? this.options.managementToken : auth === 'session' ? this.options.sessionToken : this.options.apiKey
    if (auth !== 'none' && !token) throw new NanoGPTError(`NanoGPT ${auth} credential is not configured.`, { code: 'MISSING_CREDENTIAL' })
    if (auth === 'session') headers.set('Cookie', token!)
    else if (auth !== 'none') headers.set('Authorization', `Bearer ${token!.trim()}`)
    if (options.json !== undefined && !headers.has('content-type')) headers.set('Content-Type', 'application/json')
    if (options.body instanceof FormData) headers.delete('content-type')
    return headers
  }

  /**
   * Return the HTTP response unchanged, including error status and streaming body.
   * Always consume/cancel the returned body. The deadline includes body consumption.
   */
  async raw(path: string, options: RequestOptions = {}): Promise<Response> {
    const url = this.url(path, options)
    const headers = this.headers(options)
    if (options.json !== undefined && options.body != null) throw new Error('Provide json or body, not both.')
    const method = (options.method ?? (options.json !== undefined || options.body != null ? 'POST' : 'GET')).toUpperCase()
    if ((method === 'GET' || method === 'HEAD') && (options.json !== undefined || options.body != null)) throw new Error(`${method} requests cannot have a body.`)
    const controller = new AbortController()
    let timedOut = false
    let cleaned = false
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort(new NanoGPTError('NanoGPT request exceeded its deadline.', { code: 'TIMEOUT' }))
    }, this.timeoutMs)
    const onCallerAbort = () => controller.abort(options.signal?.reason)
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      clearTimeout(timeout)
      options.signal?.removeEventListener('abort', onCallerAbort)
    }
    if (options.signal?.aborted) onCallerAbort()
    else options.signal?.addEventListener('abort', onCallerAbort, { once: true })
    const mayRetry = method === 'GET' || method === 'HEAD'
    const body = options.json !== undefined ? JSON.stringify(options.json) : options.body
    const init: RequestInit & { duplex?: 'half' } = { method, headers, body, signal: controller.signal, redirect: 'manual' }
    if (body instanceof ReadableStream) init.duplex = 'half'
    try {
      for (let attempt = 0; ; attempt++) {
        if (controller.signal.aborted) throw abortError(controller.signal)
        let response: Response
        try { response = await this.fetcher(url.toString(), init) }
        catch (err) {
          if (controller.signal.aborted) throw abortError(controller.signal)
          if (!mayRetry || attempt >= this.retries) throw new NanoGPTError(this.redact(`NanoGPT network request failed: ${err instanceof Error ? err.message : 'network failure'}`), { code: 'NETWORK_ERROR' })
          await delay(Math.min(500 * 2 ** attempt, 5_000), controller.signal)
          continue
        }
        if (mayRetry && attempt < this.retries && [408, 429, 500, 502, 503, 504].includes(response.status)) {
          const backoff = retryAfterMs(response.headers.get('retry-after')) ?? Math.min(500 * 2 ** attempt, 5_000)
          await response.body?.cancel()
          await delay(backoff, controller.signal)
          continue
        }
        if (!response.body) { cleanup(); return response }
        const reader = response.body.getReader()
        let finished = false
        const end = () => {
          if (finished) return
          finished = true
          cleanup()
          controller.signal.removeEventListener('abort', onStreamAbort)
        }
        let downstream: ReadableStreamDefaultController<Uint8Array>
        const onStreamAbort = () => {
          if (finished) return
          const err = abortError(controller.signal)
          downstream.error(err)
          void reader.cancel(err).catch(() => {})
          end()
        }
        const wrapped = new ReadableStream<Uint8Array>({
          start(c) { downstream = c; controller.signal.addEventListener('abort', onStreamAbort, { once: true }); if (controller.signal.aborted) onStreamAbort() },
          async pull(c) {
            try {
              const { value, done } = await reader.read()
              if (finished) return
              if (done) { end(); c.close() } else c.enqueue(value)
            } catch (err) { if (!finished) { end(); c.error(err) } }
          },
          async cancel(reason) { end(); controller.abort(reason); await reader.cancel(reason) },
        })
        return new Response(wrapped, { status: response.status, statusText: response.statusText, headers: response.headers })
      }
    } catch (err) {
      cleanup()
      if (timedOut) throw new NanoGPTError('NanoGPT request exceeded its deadline.', { code: 'TIMEOUT' })
      if (controller.signal.aborted) throw abortError(controller.signal)
      throw err
    }
  }

  async errorFromResponse(response: Response): Promise<NanoGPTError> {
    const text = await response.text()
    let details: any
    try { details = JSON.parse(text) } catch { details = text.slice(0, 4_096) }
    details = this.redact(details)
    const inner = details?.error
    const message = (typeof inner === 'string' ? inner : inner?.message) ?? details?.message ?? `NanoGPT returned HTTP ${response.status}.`
    return new NanoGPTError(this.redact(String(message)), {
      status: response.status,
      code: String(inner?.code ?? inner?.type ?? details?.code ?? 'HTTP_ERROR'),
      requestId: response.headers.get('x-request-id') ?? response.headers.get('request-id') ?? details?.request_id ?? inner?.request_id ?? undefined,
      retryAfterMs: retryAfterMs(response.headers.get('retry-after')),
      details,
    })
  }

  async request<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await this.raw(path, options)
    if (!response.ok) throw await this.errorFromResponse(response)
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
    const responseType = options.responseType === 'auto'
      ? contentType.includes('json') && !contentType.includes('jsonl') && !contentType.includes('ndjson') ? 'json'
        : contentType.startsWith('text/') || contentType.includes('jsonl') || contentType.includes('ndjson') ? 'text' : 'binary'
      : options.responseType
    if (responseType === 'binary') return new Uint8Array(await response.arrayBuffer()) as T
    if (responseType === 'text') return await response.text() as T
    if (response.status === 204 || response.status === 205) { await response.body?.cancel(); return undefined as T }
    const text = await response.text()
    if (!text) return undefined as T
    try { return JSON.parse(text) as T }
    catch { throw new NanoGPTError('NanoGPT returned an invalid JSON response.', { status: response.status, code: 'INVALID_JSON', requestId: response.headers.get('x-request-id') ?? undefined }) }
  }

  /** SSE parser accepts split UTF-8, CRLF, comments, named events and multi-line data. */
  async *stream(path: string, options: RequestOptions = {}): AsyncGenerator<SSEEvent> {
    const headers = new Headers(options.headers)
    if (!headers.has('accept')) headers.set('Accept', 'text/event-stream')
    const response = await this.raw(path, { ...options, headers })
    if (!response.ok) throw await this.errorFromResponse(response)
    if (!response.body) throw new NanoGPTError('NanoGPT returned an empty stream.', { code: 'EMPTY_STREAM' })
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().includes('text/event-stream')) {
      let data: any
      try { data = await response.json() } catch { throw new NanoGPTError('Expected an SSE or JSON response.', { code: 'INVALID_STREAM' }) }
      if (data?.error) throw this.streamError(data)
      yield { data }
      return
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let lines: string[] = []
    let event: string | undefined
    let id: string | undefined
    const dispatch = (): SSEEvent | 'done' | undefined => {
      if (!lines.length) { event = undefined; return undefined }
      const rawData = lines.join('\n')
      lines = []
      const currentEvent = event
      event = undefined
      if (rawData.trim() === '[DONE]') return 'done'
      let data: any
      try { data = JSON.parse(rawData) } catch { data = rawData }
      if (currentEvent === 'error' || data?.error || data?.type === 'error') throw this.streamError(data)
      return { ...(currentEvent !== undefined ? { event: currentEvent } : {}), ...(id !== undefined ? { id } : {}), data }
    }
    const handleLine = (line: string): SSEEvent | 'done' | undefined => {
      if (!line) return dispatch()
      if (line.startsWith(':')) return
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      let value = colon < 0 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'data') lines.push(value)
      else if (field === 'event') event = value
      else if (field === 'id' && !value.includes('\0')) id = value
      return
    }
    try {
      while (true) {
        const { done, value } = await reader.read()
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
        if (buffer.length > 16_777_216 || lines.reduce((n, s) => n + s.length, 0) > 16_777_216) throw new NanoGPTError('SSE event exceeds the 16 MiB safety limit.', { code: 'STREAM_EVENT_TOO_LARGE' })
        let match: RegExpMatchArray | null
        while ((match = buffer.match(/\r\n|\r|\n/))) {
          const index = match.index!
          if (!done && match[0] === '\r' && index === buffer.length - 1) break
          const line = buffer.slice(0, index)
          buffer = buffer.slice(index + match[0].length)
          const next = handleLine(line)
          if (next === 'done') return
          if (next) yield next
        }
        if (done) {
          if (buffer) { const next = handleLine(buffer); if (next === 'done') return; if (next) yield next }
          const last = dispatch()
          if (last && last !== 'done') yield last
          return
        }
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  }

  private streamError(value: any): NanoGPTError {
    const data = this.redact(value)
    const error = data?.error ?? data
    return new NanoGPTError(typeof error === 'string' ? error : error?.message ?? 'NanoGPT reported a streaming error.', {
      code: error?.code ?? error?.type ?? 'STREAM_ERROR', status: error?.status ?? error?.status_code, requestId: error?.request_id ?? data?.request_id, details: data,
    })
  }
}
