import { NextRequest, NextResponse } from 'next/server'
import { getSessionFromRequest } from '@/lib/auth'

const API_BASE = process.env.API_BASE_URL || 'http://localhost:8000'

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params
  const session = await getSessionFromRequest(request)

  const target = `${API_BASE}/api/${path.join('/')}${request.nextUrl.search}`

  const headers: Record<string, string> = {}
  if (request.headers.get('content-type')) {
    headers['content-type'] = request.headers.get('content-type')!
  }
  if (session?.access_token) {
    headers.authorization = `Bearer ${session.access_token}`
  }

  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer()

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
    cache: 'no-store',
  })

  const responseBody = await upstream.arrayBuffer()
  const response = new NextResponse(responseBody, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') || 'application/json' },
  })
  return response
}

export const GET = forward
export const POST = forward
export const PATCH = forward
export const DELETE = forward