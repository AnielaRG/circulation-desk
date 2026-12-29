import { z } from 'zod'

const schema = z.object({
  API_URL: z.url({
    protocol: /^https?$/,
    error:
      'API_URL must be an http(s) URL, such as http://localhost:3000. Copy .env.example to .env.local.',
  }),
})

export function getApiEnv() {
  return schema.parse(process.env)
}
