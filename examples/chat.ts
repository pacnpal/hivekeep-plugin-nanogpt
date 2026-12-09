import { NanoGPTAPI } from '../src/api.ts'

const api = new NanoGPTAPI({ apiKey: process.env.NANOGPT_API_KEY })
const model = process.env.NANOGPT_MODEL
if (!model) throw new Error('Set NANOGPT_MODEL to a current model ID from the catalog.')
for await (const event of api.stream('post_v1_chat_completions', {
  body: {
    model,
    messages: [{ role: 'user', content: 'Hello!' }],
    stream: true,
    stream_options: { include_usage: true },
    // Add any NanoGPT-supported routing, caching, reasoning or tool fields here.
  },
})) {
  const text = event.data?.choices?.[0]?.delta?.content
  if (typeof text === 'string') process.stdout.write(text)
  if (event.data?.usage) console.error('\nUsage:', event.data.usage)
}
process.stdout.write('\n')
