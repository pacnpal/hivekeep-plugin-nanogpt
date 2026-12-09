import { timingSafeEqual } from 'node:crypto'
import type { PluginContext, PluginRoute } from '@hivekeep/sdk'
import { NanoGPTAPI, type APICall } from './api.ts'
import { NanoGPTError } from './client.ts'
import { type PluginConfig } from './config.ts'
import { ENDPOINTS, type Endpoint } from './endpoints.ts'

const dropRequest = new Set(['authorization', 'x-api-key', 'cookie', 'host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'te', 'trailer', 'upgrade', 'proxy-authorization', 'proxy-connection', 'origin', 'referer', 'accept-encoding'])
const dropResponse = new Set(['set-cookie', 'connection', 'keep-alive', 'transfer-encoding', 'content-length', 'content-encoding', 'proxy-authenticate', 'proxy-authorization', 'trailer', 'upgrade'])

export function clientOptions(ctx: PluginContext<PluginConfig>) {
  return {
    apiKey: ctx.config.apiKey,
    managementToken: ctx.config.managementToken,
    sessionToken: ctx.config.sessionToken,
    timeoutMs: ctx.config.timeoutMs,
    maxRetries: ctx.config.maxRetries,
    allowAccountWrites: ctx.config.allowAccountWrites,
    fetch: ctx.http.fetch.bind(ctx.http) as typeof fetch,
  }
}

function authorized(request: Request, token: string): boolean {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer ([^\s]+)$/i.exec(header)
  if (!match) return false
  const supplied = Buffer.from(match[1])
  const expected = Buffer.from(token)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export function forwardedRequestHeaders(request: Request): Headers {
  const result = new Headers()
  const connectionTokens = (request.headers.get('connection') ?? '').toLowerCase().split(',').map(x => x.trim())
  request.headers.forEach((value, name) => {
    if (!dropRequest.has(name) && !name.startsWith('sec-') && !name.startsWith('x-forwarded-') && !connectionTokens.includes(name)) result.set(name, value)
  })
  return result
}

function forwardedResponseHeaders(response: Response): Headers {
  const result = new Headers()
  const connectionTokens = (response.headers.get('connection') ?? '').toLowerCase().split(',').map(x => x.trim())
  response.headers.forEach((value, name) => {
    if (!dropResponse.has(name) && !name.startsWith('access-control-') && !connectionTokens.includes(name)) result.set(name, value)
  })
  result.set('Cache-Control', 'no-store')
  result.set('X-Content-Type-Options', 'nosniff')
  result.set('X-Accel-Buffering', 'no')
  return result
}

/** Public Hivekeep hook routes must enforce their own authentication. */
export function createBridgeRoutes(ctx: PluginContext<PluginConfig>, api = new NanoGPTAPI(clientOptions(ctx))): PluginRoute[] {
  const token = ctx.config.bridgeToken?.trim()
  if (!token) return []
  if (token.length < 32 || /\s/.test(token)) throw new Error('bridgeToken must contain at least 32 characters and no whitespace.')
  const rejectAuth = () => Response.json({ error: { message: 'Invalid NanoGPT bridge credential.', code: 'invalid_bridge_token' } }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  const routes: PluginRoute[] = ENDPOINTS.map(endpoint => ({
    method: endpoint.method as PluginRoute['method'],
    path: endpoint.path.replace(/\{([^}]+)\}/g, ':$1'),
    handler: async (request, params) => {
      if (!authorized(request, token)) return rejectAuth()
      try {
        const call: APICall = {
          path: params,
          query: new URL(request.url).searchParams,
          headers: forwardedRequestHeaders(request),
          signal: request.signal,
          // Preserve compressed JSON, multipart boundaries and binary request bytes.
          rawBody: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
        }
        const response = await api.raw(endpoint.id, call)
        const headers = forwardedResponseHeaders(response)
        if (response.status >= 300 && response.status < 400) {
          await response.body?.cancel()
          return Response.json({ error: { message: 'Upstream redirects are not followed. Use the documented NanoGPT endpoint directly for interactive browser authorization.', code: 'upstream_redirect' } }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
        }
        if (!response.ok) {
          const error = await api.client.errorFromResponse(response)
          headers.set('Content-Type', 'application/json')
          const data = typeof error.details === 'object' && error.details !== null ? error.details : { error: { message: error.message, code: error.code } }
          return new Response(JSON.stringify(data), { status: response.status, headers })
        }
        // No buffering, SSE parsing, reserialization or model-field filtering here.
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
      } catch (error) {
        const known = error instanceof NanoGPTError
        const status = known && error.status && error.status >= 400 && error.status < 600 ? error.status
          : error instanceof Error && error.name === 'AbortError' ? 499
          : known && error.code === 'TIMEOUT' ? 504
          : known && error.code === 'MISSING_CREDENTIAL' ? 503
          : known && error.code === 'NETWORK_ERROR' ? 502 : 400
        return Response.json({ error: { message: api.client.redact(error instanceof Error ? error.message : 'NanoGPT bridge failed.'), code: known ? error.code : 'bridge_error' } }, { status, headers: { 'Cache-Control': 'no-store' } })
      }
    },
  }))
  // Hivekeep uses first-match dispatch: /characters/mine must precede /characters/:id.
  routes.sort((a, b) => routeSpecificity(b.path) - routeSpecificity(a.path) || b.path.length - a.path.length)
  routes.unshift({ method: 'GET', path: '/catalog', handler: request => authorized(request, token) ? Response.json({ endpoints: ENDPOINTS }, { headers: { 'Cache-Control': 'no-store' } }) : rejectAuth() })
  return routes
}

function routeSpecificity(path: string): number {
  return path.split('/').reduce((total, segment) => total + (segment.startsWith(':') ? 0 : 100), 0)
}
