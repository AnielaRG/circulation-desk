export class ApiRefusedError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown>,
  ) {
    super(`status: ${status}, code: ${code}`)
    this.name = 'ApiRefusedError'
  }
}

export class ApiUnavailableError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause })
    this.name = 'ApiUnavailableError'
  }
}
