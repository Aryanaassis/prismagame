import { NextRequest, NextResponse } from 'next/server';
import { isAllowedPixellabEndpoint, isPixellabProxyEnabled } from '@/lib/api-guards';

// Proxy restrito para a Pixellab v2 (AGENTS.md §6):
// - sem CORS: só a própria origem pode chamar (o navegador bloqueia outras origens);
// - só endpoints da lista usada pelo cliente (`PIXELLAB_ALLOWED_ENDPOINTS`);
// - erros internos não vazam detalhes ao chamador.
const PIXELLAB_BASE_URL = 'https://api.pixellab.ai/v2';
const UPSTREAM_TIMEOUT_MS = 120_000;

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  if (!isPixellabProxyEnabled(process.env.NODE_ENV)) return errorResponse('Não encontrado', 404);
  const apiKey = process.env.PIXELLAB_API_KEY;
  if (!apiKey) return errorResponse('Chave da API Pixellab não configurada', 500);

  let endpoint: unknown;
  let body: unknown;
  try {
    ({ endpoint, body } = await request.json());
  } catch {
    return errorResponse('JSON inválido', 400);
  }
  if (!isAllowedPixellabEndpoint(endpoint)) return errorResponse('Endpoint não permitido', 400);

  try {
    const response = await fetch(`${PIXELLAB_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`Proxy Pixellab: HTTP ${response.status} em ${endpoint}`);
      return errorResponse(`Pixellab respondeu HTTP ${response.status}`, response.status);
    }
    return NextResponse.json(await response.json());
  } catch (error) {
    console.error('Proxy Pixellab: falha na requisição', error);
    return errorResponse('Erro ao contatar a Pixellab', 502);
  }
}
