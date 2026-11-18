const API_URL = 'https://api.simplesapi.com.br'
const PLACA_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/

export class SimplesApiError extends Error {
  constructor(status, code) {
    super(`${status} ${code}`)
    this.status = status
    this.code = code
  }
}

// Resumo do preço FIPE da placa, ou null quando não há dados ou ligação com a FIPE
export async function precoFipe(placa) {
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

  const { fipe } = await resposta.json()
  if (!fipe) return null // placa sem ligação com a tabela FIPE

  const precos = [fipe.price, ...fipe.alternatives.map((alt) => alt.price)].filter((p) => p != null)

  const historico = fipe.price_history
  const [anterior, atual] = historico.slice(-2)
  // Só compara com o mesmo mês do ano anterior: o histórico pode pular anos
  const umAno =
    historico.length >= 2 && Number(atual.month.slice(0, 4)) - Number(anterior.month.slice(0, 4)) === 1
  const variacao =
    umAno && anterior.price && atual.price != null
      ? Math.round((atual.price / anterior.price - 1) * 1000) / 10
      : null

  return {
    versao: fipe.name,
    codigoFipe: fipe.code,
    preco: fipe.price,
    mes: fipe.price_month,
    nivel: fipe.level, // 'exact' ou 'probable'
    // Na versão provável, a faixa vai do menor ao maior preço entre as versões possíveis
    faixa: precos.length ? { menor: Math.min(...precos), maior: Math.max(...precos) } : null,
    variacao12Meses: variacao, // em %, contra o mesmo mês do ano anterior
  }
}
