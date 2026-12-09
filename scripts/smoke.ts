import { NanoGPTClient } from '../src/client.ts'

// Read-only live checks. No generation, deposits, uploads, or account writes.
const client = new NanoGPTClient({ apiKey: process.env.NANOGPT_API_KEY, timeoutMs: 30_000, maxRetries: 1 })
const checks = [
  ['/api/v1/models', { detailed: true }],
  ['/api/v1/image-models', { detailed: true }],
  ['/api/v1/audio-models', { detailed: true }],
  ['/api/v1/embedding-models', {}],
] as const
let failures = 0
for (const [path, query] of checks) {
  try {
    const result = await client.request(path, { auth: 'none', query })
    if (!Array.isArray(result.data)) throw new Error('Expected model data array.')
    console.log(`PASS ${path}: ${result.data.length} catalog entries`)
  } catch (error) { failures++; console.error(`FAIL ${path}: ${error instanceof Error ? error.message : 'request failed'}`) }
}
if (process.env.NANOGPT_API_KEY) {
  try { await client.request('/api/check-balance', { method: 'POST', json: {} }); console.log('PASS credential validation (balance details omitted)') }
  catch (error) { failures++; console.error(`FAIL credential validation: ${error instanceof Error ? error.message : 'request failed'}`) }
} else console.log('SKIP credential validation: NANOGPT_API_KEY is not set')
process.exitCode = failures ? 1 : 0
