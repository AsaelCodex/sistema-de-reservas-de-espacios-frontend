import { apiConfig, resolveApiUrl, type ApiConfig } from '../config/env.ts'
import { ApiError, createHttpApiError } from './apiError.ts'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface HttpBinaryResponse {
  readonly blob: Blob
  readonly status: number
  readonly contentType: string | null
  readonly contentDisposition: string | null
}

export interface HttpRequestOptions {
  readonly method?: HttpMethod
  readonly body?: unknown
  readonly auth?: boolean
  readonly signal?: AbortSignal
  readonly headers?: Record<string, string>
  readonly config?: ApiConfig
  readonly fetchImpl?: typeof fetch
  readonly expectedStatus?: number
}

type SessionInvalidatedListener = (invalidatedToken: string) => void

let inMemoryToken: string | null = null
const sessionInvalidatedListeners = new Set<SessionInvalidatedListener>()

export function setSessionToken(token: string | null): void {
  const normalized = token?.trim() ?? ''
  inMemoryToken = normalized !== '' ? normalized : null
}

export function getSessionToken(): string | null {
  return inMemoryToken
}

export function clearSessionTokenIfMatches(expectedToken: string): boolean {
  if (inMemoryToken === null || inMemoryToken !== expectedToken) {
    return false
  }
  inMemoryToken = null
  for (const listener of sessionInvalidatedListeners) {
    listener(expectedToken)
  }
  return true
}

export function onSessionInvalidated(listener: SessionInvalidatedListener): () => void {
  sessionInvalidatedListeners.add(listener)
  return () => {
    sessionInvalidatedListeners.delete(listener)
  }
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) {
    return true
  }
  return error instanceof Error && error.name === 'AbortError'
}

function isApiAuthenticatedPath(path: string): boolean {
  return path === '/api' || path.startsWith('/api/') || path.startsWith('/api?')
}

function isFormDataBody(body: unknown): body is FormData {
  return typeof FormData !== 'undefined' && body instanceof FormData
}

function removeContentTypeHeaders(headers: Record<string, string>): void {
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'content-type') {
      delete headers[key]
    }
  }
}

interface PreparedFetchCall {
  readonly url: string
  readonly requestToken: string | null
  readonly requestHeaders: Record<string, string>
  readonly requestBody: string | FormData | undefined
}

function prepareFetchCall(
  path: string,
  options: HttpRequestOptions
): PreparedFetchCall {
  const {
    body,
    auth = false,
    headers: customHeaders,
    config = apiConfig,
  } = options

  const url = resolveApiUrl(path, config)

  if (auth && !isApiAuthenticatedPath(path)) {
    throw new Error('El token de sesión solo puede enviarse a rutas autenticadas bajo /api.')
  }

  const requestToken = auth ? inMemoryToken : null
  if (auth && !requestToken) {
    throw new ApiError({
      kind: 'unauthorized',
      status: 401,
      message: 'No hay una sesión activa. Inicia sesión nuevamente.',
    })
  }

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    ...customHeaders,
  }

  let requestBody: string | FormData | undefined
  if (isFormDataBody(body)) {
    // Nunca serializar FormData como JSON ni fijar manualmente Content-Type:
    // el navegador o fetch genera automáticamente multipart/form-data con boundary.
    removeContentTypeHeaders(requestHeaders)
    requestBody = body
  } else if (body !== undefined) {
    requestHeaders['Content-Type'] = requestHeaders['Content-Type'] ?? 'application/json'
    requestBody = typeof body === 'string' ? body : JSON.stringify(body)
  }

  if (auth && requestToken) {
    requestHeaders.Authorization = `Bearer ${requestToken}`
  }

  return {
    url,
    requestToken,
    requestHeaders,
    requestBody,
  }
}

async function executeRawFetch(
  url: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch
): Promise<Response> {
  try {
    return await fetchImpl(url, init)
  } catch (error) {
    if (isAbortError(error, signal)) {
      throw new ApiError({
        kind: 'aborted',
        status: null,
        message: 'La solicitud fue cancelada.',
      })
    }
    throw new ApiError({
      kind: 'network',
      status: null,
      message: 'No se pudo conectar con el servidor. Verifica tu conexión e intenta nuevamente.',
    })
  }
}

async function readResponseText(
  response: Response,
  signal?: AbortSignal
): Promise<string> {
  if (response.status === 204 || response.status === 205) {
    return ''
  }
  try {
    return await response.text()
  } catch (error) {
    if (isAbortError(error, signal)) {
      throw new ApiError({
        kind: 'aborted',
        status: null,
        message: 'La solicitud fue cancelada.',
      })
    }
    throw new ApiError({
      kind: 'network',
      status: response.status,
      message: 'Ocurrió un fallo de red al leer la respuesta del servidor.',
    })
  }
}

export async function httpRequest<T = unknown>(
  path: string,
  options: HttpRequestOptions = {}
): Promise<T> {
  const {
    method = 'GET',
    auth = false,
    signal,
    fetchImpl = globalThis.fetch,
  } = options

  const { url, requestToken, requestHeaders, requestBody } = prepareFetchCall(
    path,
    options
  )

  const response = await executeRawFetch(
    url,
    {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal,
    },
    signal,
    fetchImpl
  )

  if (response.status === 401 && auth && requestToken) {
    clearSessionTokenIfMatches(requestToken)
  }

  if (response.ok && options.expectedStatus !== undefined &&
      response.status !== options.expectedStatus) {
    throw new ApiError({
      kind: 'http',
      status: response.status,
      message: 'El servidor devolvió una respuesta inesperada.',
    })
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
  const isJsonContent = contentType.includes('application/json') || contentType.includes('+json')

  const rawText = await readResponseText(response, signal)
  const hasBody = rawText.trim() !== ''
  let parsedBody: unknown = undefined

  if (hasBody) {
    if (isJsonContent) {
      try {
        parsedBody = JSON.parse(rawText)
      } catch {
        if (response.ok) {
          throw new ApiError({
            kind: 'http',
            status: response.status,
            message: 'El servidor devolvió una respuesta JSON inválida.',
          })
        }
        parsedBody = rawText
      }
    } else {
      parsedBody = rawText
    }
  }

  if (!response.ok) {
    throw createHttpApiError(response.status, parsedBody, {
      isAuthenticatedRequest: auth,
    })
  }

  return parsedBody as T
}

/**
 * Ejecuta una petición HTTP cuyo éxito se interpreta como respuesta binaria (`Blob`).
 * - Conserva Bearer, cancelación, protección de sesión ante `401` y sanitización de errores.
 * - Procesa siempre los errores HTTP (`!response.ok`) como JSON o texto ANTES de leer `Blob`,
 *   de modo que un rechazo `401`/`403`/`404`/`5xx` nunca se descargue como si fuera un archivo.
 */
export async function httpRequestBinary(
  path: string,
  options: HttpRequestOptions = {}
): Promise<HttpBinaryResponse> {
  const {
    method = 'GET',
    auth = false,
    signal,
    fetchImpl = globalThis.fetch,
  } = options

  const { url, requestToken, requestHeaders, requestBody } = prepareFetchCall(
    path,
    options
  )

  const response = await executeRawFetch(
    url,
    {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal,
    },
    signal,
    fetchImpl
  )

  if (!response.ok) {
    if (response.status === 401 && auth && requestToken) {
      clearSessionTokenIfMatches(requestToken)
    }
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
    const isJsonContent =
      contentType.includes('application/json') || contentType.includes('+json')

    const rawText = await readResponseText(response, signal)
    const hasBody = rawText.trim() !== ''
    let parsedErrorBody: unknown = undefined

    if (hasBody) {
      if (isJsonContent) {
        try {
          parsedErrorBody = JSON.parse(rawText)
        } catch {
          parsedErrorBody = rawText
        }
      } else {
        parsedErrorBody = rawText
      }
    }

    throw createHttpApiError(response.status, parsedErrorBody, {
      isAuthenticatedRequest: auth,
    })
  }

  let blob: Blob
  try {
    blob = await response.blob()
  } catch (error) {
    if (isAbortError(error, signal)) {
      throw new ApiError({
        kind: 'aborted',
        status: null,
        message: 'La solicitud fue cancelada.',
      })
    }
    throw new ApiError({
      kind: 'network',
      status: response.status,
      message: 'Ocurrió un fallo de red al descargar el contenido del archivo.',
    })
  }

  return {
    blob,
    status: response.status,
    contentType: response.headers.get('content-type'),
    contentDisposition: response.headers.get('content-disposition'),
  }
}
