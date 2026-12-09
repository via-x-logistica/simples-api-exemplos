// Servidor Express com uma rota que consulta o veículo pela placa na Simples API.
//
//   npm install
//   SIMPLES_API_KEY="sua_api_key" node server.mjs
//   curl http://localhost:3000/placa/ABC1D23
import express from 'express'

const API_URL = 'https://api.simplesapi.com.br'
const PLACA_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/

const app = express()

app.get('/placa/:placa', async (req, res) => {
  // Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
  const placa = req.params.placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (!PLACA_RE.test(placa)) return res.status(422).json({ code: 'INVALID_PLATE' })
  const chave = process.env.SIMPLES_API_KEY
  if (!chave) return res.status(500).json({ code: 'MISSING_API_KEY' })

  let resposta
  try {
    resposta = await fetch(`${API_URL}/v1/vehicle/plate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ plate: placa }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return res.status(502).json({ code: 'NETWORK_ERROR' })
  }

  const corpo = await resposta.json().catch(() => null) // um 502 de proxy não é JSON
  if (!resposta.ok || !corpo) {
    // 404 VEHICLE_NOT_FOUND é placa sem dados (a consulta é cobrada); 402 é saldo insuficiente
    return res.status(resposta.ok ? 502 : resposta.status).json({ code: corpo?.code ?? 'HTTP_ERROR' })
  }

  // { plate, vehicle_info, fipe, battery }: fipe e battery podem vir null
  res.json(corpo)
})

const porta = Number(process.env.PORT ?? 3000)
app.listen(porta, () => console.log(`http://localhost:${porta}/placa/ABC1D23`))
