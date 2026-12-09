import { NanoGPTAPI } from '../src/api.ts'

const api = new NanoGPTAPI({ apiKey: process.env.NANOGPT_API_KEY })
const model = process.env.NANOGPT_VIDEO_MODEL
if (!model) throw new Error('Set NANOGPT_VIDEO_MODEL to a current video model ID.')
// Choose model-specific dimensions, duration, and inputs using the model catalog.
const job = await api.call('post_generate_video', { body: { model, prompt: 'A slow camera move across a sunlit mountain lake.' } })
console.log(JSON.stringify(job)) // Preserve all ticket fields for later polling/recovery.
// Poll get_generate_video_status with the returned runId and modelSlug.
// Do not resubmit generation if a request or polling attempt times out.
