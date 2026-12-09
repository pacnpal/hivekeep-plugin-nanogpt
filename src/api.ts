import { NanoGPTClient, NanoGPTError, type ClientOptions, type RequestOptions, type QueryValue, type SSEEvent } from './client.ts'
import { ENDPOINTS, getEndpoint, type Endpoint, type EndpointId } from './endpoints.ts'

export interface Upload {
  /** Multipart form field, e.g. file, image, image[], audio_file. */
  field: string
  name: string
  mimeType?: string
  /** Use Blob for programmatic callers; dataBase64/text are suitable for tools. */
  data?: Blob
  dataBase64?: string
  text?: string
}

export interface APICall {
  path?: Record<string, string | number>
  query?: Record<string, QueryValue> | URLSearchParams
  /** Sent verbatim as JSON, or as fields when files are attached. */
  body?: unknown
  files?: Upload[]
  /** Binary, URL-encoded, multipart, or streaming body for SDK/bridge callers. */
  rawBody?: BodyInit | null
  headers?: HeadersInit
  signal?: AbortSignal
  responseType?: 'auto' | 'json' | 'text' | 'binary'
}

export interface APIOptions extends ClientOptions {
  allowAccountWrites?: boolean
  client?: NanoGPTClient
}

const accountGroups = new Set(['account', 'management', 'payments', 'teams', 'webhooks', 'auth'])

export function isAccountWrite(endpoint: Endpoint): boolean {
  return endpoint.method !== 'GET' && endpoint.method !== 'HEAD' && accountGroups.has(endpoint.group)
}

/** URL encode each parameter exactly once, respecting documented catch-all paths. */
export function endpointPath(endpoint: Endpoint, params: APICall['path'] = {}): string {
  return endpoint.path.replace(/\{([^}]+)\}/g, (_, key: string) => {
    const value = params[key]
    if (value === undefined || value === null || String(value) === '') throw new Error(`Missing path parameter: ${key}`)
    const segments = endpoint.pathEncoding?.[key] === 'segments' ? String(value).split('/') : [String(value)]
    if (segments.some(part => part === '.' || part === '..' || !part || part.includes('\\'))) throw new Error(`Unsafe path parameter: ${key}`)
    return segments.map(part => encodeURIComponent(part)).join('/')
  })
}

function decodeBase64(input: string): Uint8Array {
  const normalized = input.replace(/\s/g, '')
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalized)) throw new Error('File dataBase64 must be valid padded base64 without a data: URL prefix.')
  return new Uint8Array(Buffer.from(normalized, 'base64'))
}

export function multipartBody(body: unknown, files: Upload[] = []): FormData {
  if (body != null && (typeof body !== 'object' || Array.isArray(body))) throw new Error('Multipart fields must be an object.')
  const form = new FormData()
  for (const [field, value] of Object.entries((body ?? {}) as Record<string, unknown>)) {
    if (value === undefined || value === null) continue
    const values = Array.isArray(value) ? value : [value]
    for (const item of values) form.append(field, typeof item === 'object' ? JSON.stringify(item) : String(item))
  }
  for (const file of files) {
    if (!file.field || !file.name) throw new Error('Each upload requires field and name.')
    const count = Number(file.data !== undefined) + Number(file.dataBase64 !== undefined) + Number(file.text !== undefined)
    if (count !== 1) throw new Error('Each upload must supply exactly one of data, dataBase64, or text.')
    const blob = file.data ?? new Blob([file.dataBase64 !== undefined ? decodeBase64(file.dataBase64) as Uint8Array<ArrayBuffer> : file.text!], { type: file.mimeType ?? 'application/octet-stream' })
    form.append(file.field, blob, file.name)
  }
  return form
}

/** Every catalogued operation shares the same lossless call interface. */
export class NanoGPTAPI {
  readonly client: NanoGPTClient
  private readonly allowAccountWrites: boolean

  constructor(options: APIOptions = {}) {
    this.client = options.client ?? new NanoGPTClient(options)
    this.allowAccountWrites = options.allowAccountWrites ?? false
  }

  catalog(): readonly Endpoint[] { return ENDPOINTS }

  prepare(id: EndpointId | string, call: APICall = {}): { endpoint: Endpoint; path: string; options: RequestOptions } {
    const endpoint = getEndpoint(id)
    if (isAccountWrite(endpoint) && !this.allowAccountWrites) throw new NanoGPTError('Account changes are disabled. Enable allowAccountWrites in NanoGPT plugin settings to use this operation.', { code: 'ACCOUNT_WRITES_DISABLED', status: 403 })
    const headers = new Headers(call.headers)
    for (const header of endpoint.requiredHeaders ?? []) {
      if (!headers.has(header)) throw new Error(`Endpoint ${id} requires the ${header} header.`)
    }
    if (call.rawBody !== undefined && (call.body !== undefined || call.files?.length)) throw new Error('rawBody cannot be combined with body or files.')
    const options: RequestOptions = {
      method: endpoint.method,
      origin: endpoint.origin,
      auth: endpoint.optionalAuth && this.client.hasCredential('apiKey') ? 'apiKey' : endpoint.auth,
      headers,
      query: call.query,
      signal: call.signal,
      responseType: call.responseType ?? 'auto',
    }
    if (call.rawBody !== undefined) options.body = call.rawBody
    else if (call.files?.length || (endpoint.request === 'multipart' && call.body !== undefined && !endpoint.requestContentTypes?.includes('application/json'))) options.body = multipartBody(call.body, call.files)
    else if (call.body !== undefined) options.json = call.body
    return { endpoint, path: endpointPath(endpoint, call.path), options }
  }

  async call<T = any>(id: EndpointId | string, call: APICall = {}): Promise<T> {
    const prepared = this.prepare(id, call)
    return this.client.request<T>(prepared.path, prepared.options)
  }

  async raw(id: EndpointId | string, call: APICall = {}): Promise<Response> {
    const prepared = this.prepare(id, call)
    return this.client.raw(prepared.path, prepared.options)
  }

  async *stream(id: EndpointId | string, call: APICall = {}): AsyncGenerator<SSEEvent> {
    const prepared = this.prepare(id, call)
    // The SDK caller chooses stream:true in the payload when required by that API.
    yield* this.client.stream(prepared.path, prepared.options)
  }

  /** Stop polling on completion, error, abort, or the caller's total deadline. */
  async poll<T = any>(id: EndpointId | string, call: APICall, options: {
    isDone: (value: T) => boolean
    isFailed?: (value: T) => boolean
    intervalMs?: number
    timeoutMs?: number
    signal?: AbortSignal
  }): Promise<T> {
    const endpoint = getEndpoint(id)
    if (endpoint.method !== 'GET' && !(endpoint.method === 'POST' && endpoint.path.endsWith('/status'))) throw new Error('poll() accepts only read endpoints and documented POST status endpoints.')
    const interval = options.intervalMs ?? 2_000
    const timeout = options.timeoutMs ?? 600_000
    if (!Number.isFinite(interval) || interval < 50 || interval > 60_000 || !Number.isFinite(timeout) || timeout <= 0 || timeout > 3_600_000) throw new Error('Invalid poll interval or timeout.')
    const deadline = AbortSignal.timeout(timeout)
    const signals = [deadline, call.signal, options.signal].filter((s): s is AbortSignal => Boolean(s))
    const signal = AbortSignal.any(signals)
    while (true) {
      signal.throwIfAborted()
      const result = await this.call<T>(id, { ...call, signal })
      if (options.isFailed?.(result)) throw new NanoGPTError('NanoGPT job failed.', { code: 'JOB_FAILED', details: this.client.redact(result) })
      if (options.isDone(result)) return result
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => { clearTimeout(timer); reject(signal.reason) }
        const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, interval)
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) onAbort()
      })
    }
  }
}
