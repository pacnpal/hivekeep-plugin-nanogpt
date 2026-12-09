import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import Ajv2020 from 'ajv/dist/2020.js'
import { asSchema, type PluginContext } from '@hivekeep/sdk'
import plugin from '../index.ts'
import { ENDPOINTS } from '../src/endpoints.ts'
import type { PluginConfig } from '../src/config.ts'

const manifest = JSON.parse(await readFile(new URL('../plugin.json', import.meta.url), 'utf8'))
const packageJSON = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const schema = JSON.parse(await readFile(new URL('../vendor/hivekeep-sdk/schemas/plugin-manifest.schema.json', import.meta.url), 'utf8'))
const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false })
assert.ok(ajv.validate<Record<string, any>>(schema, manifest), JSON.stringify(ajv.errors, null, 2))
assert.equal(manifest.version, packageJSON.version)
assert.equal(new Set(ENDPOINTS.map(e => e.id)).size, ENDPOINTS.length)
assert.equal(new Set(ENDPOINTS.map(e => `${e.method} ${e.path}`)).size, ENDPOINTS.length)
assert.equal(new Set(ENDPOINTS.map(e => e.toolName)).size, ENDPOINTS.length)
const noop = () => {}
const ctx = {
  config: { toolsMode: 'all', bridgeToken: 'validation-fixture-token-at-least-32-characters' },
  manifest: { name: manifest.name, version: manifest.version },
  log: { debug: noop, info: noop, warn: noop, error: noop },
  http: { fetch: async () => { throw new Error('Validation must never contact the network.') } },
  storage: { get: async () => null, set: async () => {}, delete: async () => {}, list: async () => [], clear: async () => {} },
  vault: { getSecret: async () => null, setSecret: async () => {}, deleteSecret: async () => {}, listKeys: async () => [] },
  cards: {}, oauth: {}, agents: {}, routes: {},
} as unknown as PluginContext<PluginConfig>
const result = plugin(ctx)
assert.equal(result.providers?.length, 6)
const families = ['chat', 'embed', 'generate', 'speak', 'transcribe', 'search']
for (const family of families) assert.equal(result.providers?.filter(provider => typeof (provider as any)[family] === 'function').length, 1, `Missing or duplicate native ${family} provider`)
for (const provider of result.providers!) {
  assert.equal(provider.type, 'nanogpt')
  assert.equal(typeof provider.authenticate, 'function')
}
assert.equal(Object.keys(result.tools!).length, ENDPOINTS.length + 2)
for (const [name, registration] of Object.entries(result.tools!)) {
  assert.match(name, /^[a-z0-9_]+$/)
  assert.ok(`plugin_${manifest.name}_${name}`.length <= 64, `Tool name exceeds model limit: ${name}`)
  const definition = registration.create({ agentId: 'validation', isSubAgent: false })
  assert.equal(typeof definition.execute, 'function')
  const normalized = asSchema(definition.inputSchema).jsonSchema
  assert.equal(normalized.type, 'object')
  assert.ok(normalized.properties)
}
assert.equal(result.routes?.length, ENDPOINTS.length + 1)
assert.equal(new Set(result.routes!.map(route => `${route.method} ${route.path}`)).size, result.routes!.length)
console.log(`PASS official manifest schema, SDK activation, ${families.length} providers, ${Object.keys(result.tools!).length} tool schemas, ${result.routes!.length} authenticated routes, ${ENDPOINTS.length} unique API operations`)
