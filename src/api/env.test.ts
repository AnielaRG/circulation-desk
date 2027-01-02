import { afterEach, describe, expect, it, vi } from 'vitest'

import { getApiEnv } from './env'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getApiEnv', () => {
  it('returns a valid URL', () => {
    vi.stubEnv('API_URL', 'http://localhost:3000')

    expect(getApiEnv()).toEqual({ API_URL: 'http://localhost:3000' })
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['without a protocol', 'localhost:3000'],
    ['not http or https', 'ftp://x'],
  ])('rejects a value that is %s and names API_URL', (_case, value) => {
    vi.stubEnv('API_URL', value)

    expect(() => getApiEnv()).toThrow('API_URL must be an http(s) URL')
  })
})
