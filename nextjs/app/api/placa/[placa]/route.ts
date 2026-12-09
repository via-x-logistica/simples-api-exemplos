// Rota do Next.js (App Router) que consulta o veículo pela placa na Simples API.
// Copie para app/api/placa/[placa]/route.ts e chame GET /api/placa/ABC1D23.
// A API key fica em SIMPLES_API_KEY no .env.local: a rota roda no servidor e a key não vai para o navegador.

const API_URL = 'https://api.simplesapi.com.br'
const PLACA_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/

export async function GET(_request: Request, { params }: { params: Promise<{ placa: string }> }) {
  // Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
  const placa = (await params).placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (!PLACA_RE.test(placa)) return Response.json({ code: 'INVALID_PLATE' }, { status: 422 })
  const chave = process.env.SIMPLES_API_KEY
  if (!chave) return Response.json({ code: 'MISSING_API_KEY' }, { status: 500 })

  let resposta: Response
  try {
    resposta = await fetch(`${API_URL}/v1/vehicle/plate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ plate: placa }),
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store',
    })
  } catch {
    return Response.json({ code: 'NETWORK_ERROR' }, { status: 502 })
  }

  const corpo = await resposta.json().catch(() => null) // um 502 de proxy não é JSON
  if (!resposta.ok || !corpo) {
    // 404 VEHICLE_NOT_FOUND é placa sem dados (a consulta é cobrada); 402 é saldo insuficiente
    return Response.json({ code: corpo?.code ?? 'HTTP_ERROR' }, { status: resposta.ok ? 502 : resposta.status })
  }

  // { plate, vehicle_info, fipe, battery }: fipe e battery podem vir null
  return Response.json(corpo)
}
