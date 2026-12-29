import 'server-only'

import { z } from 'zod'

import { getApiEnv } from './env'
import { ApiRefusedError, ApiUnavailableError } from './errors'
import { unstable_rethrow } from 'next/navigation'

const ABORT_SIGNAL_TIMEOUT_MS = 5000

const errorBodySchema = z.object({
  errorCode: z.string(),
  details: z.record(z.string(), z.unknown()),
})

export async function request<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const { API_URL } = getApiEnv()
  const url = new URL(path, API_URL)

  let response
  try {
    response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(ABORT_SIGNAL_TIMEOUT_MS),
    })
  } catch (error) {
    unstable_rethrow(error)
    throw new ApiUnavailableError(`Server Unavailable, path: ${path}`, error)
  }

  let result: unknown
  try {
    result = await response.json()
  } catch (error) {
    throw new ApiUnavailableError(
      `Could not read the response: ${response.status}, path: ${path}`,
      error,
    )
  }

  if ([400, 404, 409].includes(response.status)) {
    const res = errorBodySchema.safeParse(result)
    if (res.success) {
      throw new ApiRefusedError(response.status, res.data.errorCode, res.data.details)
    } else {
      throw new ApiUnavailableError(
        `Unknown error body: ${response.status}, path: ${path}`,
        res.error,
      )
    }
  }

  if (!response.ok) {
    throw new ApiUnavailableError(`Unexpected status: ${response.status}, path: ${path}`, result)
  }

  const res = schema.safeParse(result)
  if (!res.success) {
    throw new ApiUnavailableError(
      `Response data error: ${response.status}, path: ${path}`,
      res.error,
    )
  }

  return res.data
}
