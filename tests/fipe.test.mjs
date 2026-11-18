// Roda python/fipe.py e node/fipe.mjs contra um servidor local que imita
// POST /v1/vehicle/plate da Simples API. Não chama a API de verdade nem gasta saldo.
//
// O Python precisa de httpx (pip install -r python/requirements.txt). Use a variável
// PYTHON para apontar outro interpretador; o padrão é python3.
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ROOT = path.join(import.meta.dirname, '..')
const PYTHON = process.env.PYTHON ?? 'python3'

let server
let baseUrl
let replies = []
let seen = []

before(async () => {
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      seen.push({ authorization: request.headers.authorization, body })
      const reply = replies.shift() ?? { status: 500, body: 'no reply queued' }
      response.writeHead(reply.status, reply.headers ?? { 'Content-Type': 'application/json' })
      response.end(reply.body)
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

const workDir = mkdtempSync(path.join(tmpdir(), 'simples-api-exemplos-'))

after(async () => {
  await new Promise((resolve) => server.close(resolve))
  rmSync(workDir, { recursive: true, force: true })
})

beforeEach(() => {
  replies = []
  seen = []
})

// O corpo JSON sai como o Python da API escreve (112633.0)
const json = (status, body) => ({
  status,
  body: JSON.stringify(body).replace(/"price":(\d+)(?=[,}])/g, '"price":$1.0'),
  headers: { 'Content-Type': 'application/json' },
})
const apiError = (status, code) => json(status, { error: true, code, message: code })

// Bloco fipe real do Jeep Compass Longitude T270 2022 (resumido)
const COMPASS = {
  level: 'exact',
  code: '017071-2',
  brand: 'Jeep',
  name: 'COMPASS LONG. T270 1.3 TB 4x2 Flex Aut.',
  model_year: 2022,
  zero_km: false,
  fuel: 'Flex',
  price: 112633,
  price_month: '2026-11',
  specs: { engine: 'T270 1.3 Turbo' },
  price_history: [
    { month: '2024-11', price: 132904 },
    { month: '2025-11', price: 126836 },
    { month: '2026-11', price: 112633 },
  ],
  alternatives: [],
}

// BMW 320i 2021: a placa pode ser três versões (preços reais, códigos ilustrativos)
const BMW_PROBABLE = {
  level: 'probable',
  code: '009214-2',
  brand: 'BMW',
  name: '320iA 2.0 Turbo/ActiveFlex 16V/GP  4p',
  model_year: 2021,
  zero_km: false,
  fuel: 'Flex',
  price: 174337,
  price_month: '2026-11',
  specs: {},
  price_history: [{ month: '2026-11', price: 174337 }],
  alternatives: [
    { code: '009235-5', name: '320iA Modern/Sport TB 2.0/A.Flex/GP 4p', model_year: 2021, fuel: 'Flex', price: 181815, price_month: '2026-11' },
    { code: '009244-4', name: '320iA 2.0 TB M Sport A.Flex/M.Sport 4p', model_year: 2021, fuel: 'Flex', price: 199907, price_month: '2026-11' },
  ],
}

const vehicle = (fipe) => json(200, { plate: 'ABC1D23', vehicle_info: { brand: 'JEEP' }, fipe, battery: null })

const ENV = { ...process.env, SIMPLES_API_KEY: 'sk_test_EXAMPLE' }
const source = (file) => readFileSync(path.join(ROOT, file), 'utf-8')

/** O Python devolve snake_case; os testes comparam as duas linguagens com as mesmas chaves. */
const camel = (s) => ({
  versao: s.versao,
  codigoFipe: s.codigo_fipe,
  preco: s.preco,
  mes: s.mes,
  nivel: s.nivel,
  faixa: s.faixa,
  variacao12Meses: s.variacao_12_meses,
})

const runners = {
  Python: async (plate, env = ENV) => {
    const file = path.join(workDir, 'fipe.py')
    writeFileSync(
      file,
      source('python/fipe.py').replace('"https://api.simplesapi.com.br"', JSON.stringify(baseUrl)) +
        `
import json, sys
try:
    print(json.dumps({"ok": preco_fipe(sys.argv[1])}))
except SimplesApiError as e:
    print(json.dumps({"status": e.status, "code": e.code}))
except Exception as e:
    print(json.dumps({"error": str(e)}))
`
    )
    const { stdout } = await run(PYTHON, [file, plate], { env })
    const result = JSON.parse(stdout)
    return result.ok ? { ok: camel(result.ok) } : result
  },
  'Node.js': async (plate, env = ENV) => {
    const file = path.join(workDir, 'fipe.mjs')
    writeFileSync(
      file,
      source('node/fipe.mjs').replace("'https://api.simplesapi.com.br'", JSON.stringify(baseUrl)) +
        `
const result = await precoFipe(process.argv[2]).then(
  (ok) => ({ ok }),
  (e) => (e instanceof SimplesApiError ? { status: e.status, code: e.code } : { error: e.message })
)
console.log(JSON.stringify(result))
`
    )
    const { stdout } = await run(process.execPath, [file, plate], { env })
    return JSON.parse(stdout)
  },
}

for (const [language, call] of Object.entries(runners)) {
  describe(`exemplo em ${language}`, () => {
    it('devolve o resumo da versão exata e manda a chave', async () => {
      replies = [vehicle(COMPASS)]

      assert.deepEqual(await call('abc-1d23'), {
        ok: {
          versao: 'COMPASS LONG. T270 1.3 TB 4x2 Flex Aut.',
          codigoFipe: '017071-2',
          preco: 112633,
          mes: '2026-11',
          nivel: 'exact',
          faixa: { menor: 112633, maior: 112633 },
          variacao12Meses: -11.2,
        },
      })
      assert.equal(seen.length, 1)
      assert.equal(seen[0].authorization, 'Bearer sk_test_EXAMPLE')
      assert.match(seen[0].body, /"ABC1D23"/)
    })

    it('devolve a faixa da versão provável', async () => {
      replies = [vehicle(BMW_PROBABLE)]

      const { ok } = await call('ABC1D23')
      assert.equal(ok.nivel, 'probable')
      assert.equal(ok.preco, 174337)
      assert.deepEqual(ok.faixa, { menor: 174337, maior: 199907 })
      assert.equal(ok.variacao12Meses, null)
    })

    it('não chama de 12 meses um intervalo maior que um ano', async () => {
      // O histórico só traz os anos que existem; aqui falta 2025-11
      const history = [{ month: '2024-11', price: 132904 }, { month: '2026-11', price: 112633 }]
      replies = [vehicle({ ...COMPASS, price_history: history })]

      assert.equal((await call('ABC1D23')).ok.variacao12Meses, null)
    })

    it('arredonda a variação do mesmo jeito em Python e Node', async () => {
      // -7,05% exato: o round() do Python e o Math.round do JavaScript divergiriam nesse empate
      const history = [{ month: '2025-11', price: 10000 }, { month: '2026-11', price: 9295 }]
      replies = [vehicle({ ...COMPASS, price: 9295, price_history: history })]

      assert.equal((await call('ABC1D23')).ok.variacao12Meses, -7)
    })

    it('avisa quando falta a chave e não chama a API', async () => {
      const withoutKey = { ...ENV }
      delete withoutKey.SIMPLES_API_KEY

      const result = await call('ABC1D23', withoutKey)
      assert.match(result.error, /SIMPLES_API_KEY/)
      assert.equal(seen.length, 0)
    })

    it('devolve nada quando a placa não tem FIPE', async () => {
      replies = [vehicle(null)]

      assert.deepEqual(await call('ABC1D23'), { ok: null })
    })

    it('devolve nada na placa sem dados', async () => {
      replies = [apiError(404, 'VEHICLE_NOT_FOUND')]

      assert.deepEqual(await call('ABC1D23'), { ok: null })
      assert.equal(seen.length, 1)
    })

    it('não confunde um 404 que não é da API com placa sem dados', async () => {
      replies = [{ status: 404, body: '<html>Not found</html>', headers: { 'Content-Type': 'text/html' } }]

      assert.deepEqual(await call('ABC1D23'), { status: 404, code: 'HTTP_ERROR' })
    })

    it('falha com o código da API no saldo insuficiente', async () => {
      replies = [apiError(402, 'INSUFFICIENT_BALANCE')]

      assert.deepEqual(await call('ABC1D23'), { status: 402, code: 'INSUFFICIENT_BALANCE' })
      assert.equal(seen.length, 1)
    })

    it('não quebra com resposta que não é JSON', async () => {
      replies = [{ status: 502, body: '<html>Bad gateway</html>', headers: { 'Content-Type': 'text/html' } }]

      assert.deepEqual(await call('ABC1D23'), { status: 502, code: 'HTTP_ERROR' })
      assert.equal(seen.length, 1)
    })
  })
}
