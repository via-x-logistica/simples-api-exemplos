// Edge Function do Supabase que consulta o veículo pela placa na Simples API.
// A API key fica nos segredos do projeto (SIMPLES_API_KEY) e não vai para o navegador.
//
//   supabase secrets set SIMPLES_API_KEY=sua_api_key
//   supabase functions deploy consulta-placa
//
// No app:  supabase.functions.invoke('consulta-placa', { body: { placa: 'ABC1D23' } })

const API_URL = 'https://api.simplesapi.com.br'
const PLACA_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const entrada = await req.json().catch(() => null)
  // Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
  const placa = String(entrada?.placa ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (!PLACA_RE.test(placa)) return json({ code: 'INVALID_PLATE' }, 422)
  const chave = Deno.env.get('SIMPLES_API_KEY')
  if (!chave) return json({ code: 'MISSING_API_KEY' }, 500)

  let resposta: Response
  try {
    resposta = await fetch(`${API_URL}/v1/vehicle/plate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ plate: placa }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return json({ code: 'NETWORK_ERROR' }, 502)
  }

  const corpo = await resposta.json().catch(() => null) // um 502 de proxy não é JSON
  if (!resposta.ok || !corpo) {
    // 404 VEHICLE_NOT_FOUND é placa sem dados (a consulta é cobrada); 402 é saldo insuficiente
    return json({ code: corpo?.code ?? 'HTTP_ERROR' }, resposta.ok ? 502 : resposta.status)
  }

  // { plate, vehicle_info, fipe, battery }: fipe e battery podem vir null
  return json(corpo)
})
