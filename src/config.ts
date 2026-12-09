import type { PluginContext } from '@hivekeep/sdk'

export interface PluginConfig {
  apiKey?: string
  managementToken?: string
  sessionToken?: string
  bridgeToken?: string
  timeoutMs?: number
  maxRetries?: number
  chatDefaultsJSON?: string
  embeddingModel?: string
  imageModel?: string
  ttsModel?: string
  sttModel?: string
  toolsMode?: 'catalog' | 'all' | 'off'
  maxToolResultBytes?: number
  maxStreamEvents?: number
  allowAccountWrites?: boolean
}

export function readJSONOptions(value: string | undefined, label = 'Options'): Record<string, unknown> {
  if (!value?.trim()) return {}
  let parsed: unknown
  try { parsed = JSON.parse(value) } catch { throw new Error(`${label} must be valid JSON.`) }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${label} must be a JSON object.`)
  return parsed as Record<string, unknown>
}

export function resolveConfig(config: PluginConfig = {}): PluginConfig {
  return {
    timeoutMs: 180_000,
    maxRetries: 2,
    toolsMode: 'all',
    maxToolResultBytes: 4_194_304,
    maxStreamEvents: 10_000,
    allowAccountWrites: false,
    ...config,
    apiKey: config.apiKey || process.env.NANOGPT_API_KEY,
    managementToken: config.managementToken || process.env.NANOGPT_MANAGEMENT_TOKEN,
    sessionToken: config.sessionToken || process.env.NANOGPT_SESSION_TOKEN,
    bridgeToken: config.bridgeToken || process.env.NANOGPT_BRIDGE_TOKEN,
  }
}

export function configuredContext(ctx: PluginContext<PluginConfig>): PluginContext<PluginConfig> {
  return { ...ctx, config: resolveConfig(ctx.config) }
}
