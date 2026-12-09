import { writeFile } from 'node:fs/promises'
import { NanoGPTAPI } from '../src/api.ts'

const api = new NanoGPTAPI({ apiKey: process.env.NANOGPT_API_KEY })
const model = process.env.NANOGPT_AUDIO_MODEL
if (!model) throw new Error('Set NANOGPT_AUDIO_MODEL to a model from get_v1_audio_models.')
const response = await api.raw('post_v1_audio_speech', { body: { model, input: 'Hello from Hivekeep.', response_format: 'mp3', ...(process.env.NANOGPT_VOICE ? { voice: process.env.NANOGPT_VOICE } : {}) } })
if (!response.ok) throw await api.client.errorFromResponse(response)
if (response.headers.get('content-type')?.includes('json')) {
  console.log(JSON.stringify(await response.json())) // An asynchronous job ticket; poll its documented status endpoint.
} else {
  await writeFile('speech.mp3', new Uint8Array(await response.arrayBuffer()))
  console.log('Wrote speech.mp3')
}
