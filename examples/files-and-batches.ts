import { readFile } from 'node:fs/promises'
import { NanoGPTAPI } from '../src/api.ts'

// This example submits a billable batch only when invoked explicitly.
// Input must follow NanoGPT's current JSONL batch contract; see the official docs.
const input = process.argv[2]
if (!input) throw new Error('Usage: node --import tsx examples/files-and-batches.ts requests.jsonl')
const api = new NanoGPTAPI({ apiKey: process.env.NANOGPT_API_KEY })
const file = await api.call('post_v1_files', {
  body: { purpose: 'batch' },
  files: [{ field: 'file', name: 'requests.jsonl', mimeType: 'application/jsonl', data: new Blob([await readFile(input)]) }],
})
const batch = await api.call('post_v1_batches', { body: { input_file_id: file.id, endpoint: '/v1/chat/completions', completion_window: '24h' } })
console.log(JSON.stringify({ batchId: batch.id, status: batch.status }))
// Resume with get_v1_batches_batch_id; do not submit again after a timeout.
