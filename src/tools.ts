import { tool, z, type PluginContext, type ToolRegistration } from '@hivekeep/sdk'
import { NanoGPTAPI, type APICall } from './api.ts'
import { clientOptions } from './bridge.ts'
import { NanoGPTError } from './client.ts'
import { ENDPOINTS, getEndpoint, type Endpoint } from './endpoints.ts'
import type { PluginConfig } from './config.ts'

const queryValue = z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.union([z.string(), z.number(), z.boolean()]))])
const requestFields = {
  path: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('Values for {pathParameters} from the catalog. Do not pre-encode them.'),
  query: z.record(z.string(), queryValue).optional().describe('Query parameters. Arrays become repeated query keys.'),
  body: z.unknown().optional().describe('Exact NanoGPT JSON payload, preserving every documented/model-specific field. With files, these are multipart form fields.'),
  files: z.array(z.object({ field: z.string(), name: z.string(), mimeType: z.string().optional(), dataBase64: z.string().optional(), text: z.string().optional() })).optional().describe('Multipart uploads; each file supplies exactly one of dataBase64 or text.'),
  headers: z.record(z.string(), z.string()).optional().describe('Vendor headers, e.g. anthropic-version, Idempotency-Key. Credentials come from plugin settings.'),
  rawText: z.string().optional().describe('Exact URL-encoded or other text request body; mutually exclusive with body/files/rawBase64. Set Content-Type in headers.'),
  rawBase64: z.string().optional().describe('Exact binary or compressed request bytes encoded as base64; mutually exclusive with body/files/rawText.'),
  resultMode: z.enum(['auto', 'json', 'text', 'binary', 'events']).optional().describe('auto follows content type; binary returns base64; events parses SSE. Set body.stream=true when the API requires it.'),
}
const requestSchema = z.object({ endpoint: z.string().describe('Exact endpoint id from catalog.'), ...requestFields })
const endpointSchema = z.object(requestFields)
type ToolRequest = z.infer<typeof requestSchema>

async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array()
  const reader = response.body.getReader()
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) throw new NanoGPTError(`Tool output exceeds ${maxBytes} bytes. Use the streaming bridge or SDK to retrieve large output.`, { code: 'TOOL_OUTPUT_TOO_LARGE' })
      chunks.push(value)
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  const output = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength }
  return output
}

function toolError(error: unknown, api: NanoGPTAPI) {
  const known = error instanceof NanoGPTError
  return {
    ok: false,
    error: {
      message: api.client.redact(error instanceof Error ? error.message : 'NanoGPT request failed.'),
      code: known ? error.code : error instanceof Error && error.name === 'AbortError' ? 'ABORTED' : 'PLUGIN_ERROR',
      ...(known && error.status !== undefined ? { status: error.status } : {}),
      ...(known && error.requestId ? { requestId: error.requestId } : {}),
      ...(known && error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}),
      ...(known && error.details !== undefined ? { details: api.client.redact(error.details) } : {}),
    },
  }
}

export function createTools(ctx: PluginContext<PluginConfig>, api = new NanoGPTAPI(clientOptions(ctx))): Record<string, ToolRegistration> {
  if (ctx.config.toolsMode === 'off') return {}
  const limit = ctx.config.maxToolResultBytes ?? 4_194_304
  const maxEvents = ctx.config.maxStreamEvents ?? 10_000
  if (!Number.isInteger(limit) || limit < 1024 || limit > 268_435_456) throw new Error('maxToolResultBytes must be 1024–268435456.')
  if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 1_000_000) throw new Error('maxStreamEvents must be 1–1000000.')

  const execute = async (input: ToolRequest, signal?: AbortSignal) => {
    try {
      const endpoint = getEndpoint(input.endpoint)
      if (input.rawText !== undefined && input.rawBase64 !== undefined) throw new Error('Provide rawText or rawBase64, not both.')
      const call: APICall = { path: input.path, query: input.query, body: input.body, files: input.files, headers: input.headers, signal }
      if (input.rawText !== undefined) call.rawBody = input.rawText
      if (input.rawBase64 !== undefined) {
        if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.rawBase64)) throw new Error('rawBase64 must be valid padded base64.')
        call.rawBody = Buffer.from(input.rawBase64, 'base64')
      }
      const bodyStreams = input.body !== null && typeof input.body === 'object' && (input.body as Record<string, unknown>).stream === true
      const events = input.resultMode === 'events' || ((!input.resultMode || input.resultMode === 'auto') && (endpoint.response === 'stream' || bodyStreams) && endpoint.response !== 'binary')
      if (events) {
        const items = []
        let bytes = 0
        for await (const event of api.stream(input.endpoint, call)) {
          const nextBytes = Buffer.byteLength(JSON.stringify(event))
          if (items.length >= maxEvents || bytes + nextBytes > limit) return { ok: true, endpoint: endpoint.id, events: items, truncated: true, reason: 'Tool stream output limit reached; upstream was cancelled. Use the streaming bridge or SDK for unbounded output.' }
          items.push(event)
          bytes += nextBytes
        }
        return { ok: true, endpoint: endpoint.id, events: items, truncated: false }
      }
      const response = await api.raw(input.endpoint, call)
      if (!response.ok) throw await api.client.errorFromResponse(response)
      const contentType = response.headers.get('content-type') ?? 'application/octet-stream'
      const resultMode = input.resultMode ?? 'auto'
      const bytes = await readBounded(response, limit)
      const base = { ok: true, endpoint: endpoint.id, status: response.status, contentType, requestId: response.headers.get('x-request-id') ?? response.headers.get('request-id') ?? undefined }
      if (!bytes.length) return { ...base, data: null }
      const isJSON = resultMode === 'json' || (resultMode === 'auto' && /json/i.test(contentType) && !/jsonl|ndjson/i.test(contentType))
      const isText = resultMode === 'text' || (resultMode === 'auto' && (/^text\//i.test(contentType) || /jsonl|ndjson/i.test(contentType)))
      if (isJSON) {
        try { return { ...base, data: JSON.parse(new TextDecoder().decode(bytes)) } }
        catch { throw new NanoGPTError('NanoGPT returned invalid JSON.', { code: 'INVALID_JSON', status: response.status, requestId: base.requestId }) }
      }
      if (isText) return { ...base, data: new TextDecoder().decode(bytes) }
      return { ...base, encoding: 'base64', data: Buffer.from(bytes).toString('base64'), byteLength: bytes.length }
    } catch (error) { return toolError(error, api) }
  }

  const tools: Record<string, ToolRegistration> = {
    catalog: {
      availability: ['main', 'sub-agent'], defaultDisabled: true, readOnly: true, concurrencySafe: true,
      create: () => tool({
        description: 'Find NanoGPT API operations and their exact endpoint IDs, paths, auth, and documentation. Use request to call any returned operation.',
        inputSchema: z.object({ search: z.string().optional(), group: z.string().optional(), endpoint: z.string().optional(), offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(100).optional() }),
        execute: ({ search, group, endpoint, offset = 0, limit: pageSize = 30 }) => {
          if (endpoint) return { endpoint: getEndpoint(endpoint) }
          const needle = search?.toLowerCase()
          const matches = ENDPOINTS.filter(entry => (!group || entry.group === group) && (!needle || `${entry.id} ${entry.path} ${entry.description} ${entry.group}`.toLowerCase().includes(needle)))
          return { total: matches.length, groups: [...new Set(ENDPOINTS.map(e => e.group))], endpoints: matches.slice(offset, offset + pageSize), nextOffset: offset + pageSize < matches.length ? offset + pageSize : null }
        },
      }),
    },
    request: {
      availability: ['main', 'sub-agent'], defaultDisabled: true,
      // Dynamic dispatch can include destructive account operations; let the host gate it.
      destructive: true, expandsSecrets: true,
      create: () => tool({ description: 'Call any documented NanoGPT endpoint. Discover its exact id and fields with catalog; unknown JSON/model options pass through. Credentials come from settings. Account mutations require allowAccountWrites. May spend balance or change account data.', inputSchema: requestSchema, execute: (input, options) => execute(input, options?.abortSignal) }),
    },
  }
  if (ctx.config.toolsMode !== 'catalog') for (const endpoint of ENDPOINTS) {
    tools[endpoint.toolName] = {
      availability: ['main', 'sub-agent'], defaultDisabled: true,
      destructive: endpoint.method === 'DELETE' || endpoint.method === 'PATCH' || endpoint.method === 'PUT',
      expandsSecrets: true,
      create: () => tool({ description: toolDescription(endpoint), inputSchema: endpointSchema, execute: (input, options) => execute({ ...input, endpoint: endpoint.id }, options?.abortSignal) }),
    }
  }
  return tools
}

function toolDescription(endpoint: Endpoint): string {
  return `${endpoint.description} [${endpoint.method} ${endpoint.path}] Auth: ${endpoint.auth}. Pass exact vendor JSON in body, URL values in path/query. ${endpoint.notes ?? ''} Reference: ${endpoint.source}`.slice(0, 2400)
}
