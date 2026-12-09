const API_URL = 'https://api.simplesapi.com.br'
const PLACA_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/

export class SimplesApiError extends Error {
  constructor(status, code) {
    super(`${status} ${code}`)
    this.status = status
    this.code = code
  }
}

// Dados do veículo pela placa, ou null quando a placa não tem dados
export async function consultarPlaca(placa) {
  // Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
  placa = placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (!PLACA_RE.test(placa)) throw new Error(`Placa inválida: ${placa}`)
  const chave = process.env.SIMPLES_API_KEY
  if (!chave) throw new Error('Defina a variável de ambiente SIMPLES_API_KEY')

  const resposta = await fetch(`${API_URL}/v1/vehicle/plate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${chave}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ plate: placa }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null) // um 502 de proxy não é JSON
    if (corpo?.code === 'VEHICLE_NOT_FOUND') return null // placa sem dados (a consulta é cobrada)
    throw new SimplesApiError(resposta.status, corpo?.code ?? 'HTTP_ERROR')
  }

  // { plate, vehicle_info, fipe, battery }: fipe e battery podem vir null
  return resposta.json()
}
