// Roda os exemplos de consulta de placa de cada pilha contra um servidor local que imita
// POST /v1/vehicle/plate da Simples API. Não chama a API de verdade nem gasta saldo.
//
// Precisa de: httpx (pip install -r python/requirements.txt), express (npm ci --prefix express),
// PHP com cURL e Node.js 22.18 ou mais novo (importa os arquivos .ts direto).
// PYTHON e PHP apontam outros interpretadores; os padrões são python3 e php.
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'

const run = promisify(execFile)
const ROOT = path.join(import.meta.dirname, '..')
const PYTHON = process.env.PYTHON ?? 'python3'
const PHP = process.env.PHP ?? 'php'
const API_URL = 'https://api.simplesapi.com.br'
const KEY = 'sk_test_EXAMPLE'

let server
let baseUrl
let replies = []
let seen = []
let expressProcess
let expressUrl
const workDir = mkdtempSync(path.join(tmpdir(), 'simples-api-exemplos-'))
const realFetch = globalThis.fetch

const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer()
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })

before(async () => {
  server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      seen.push({ url: request.url, authorization: request.headers.authorization, body })
      const reply = replies.shift() ?? { status: 500, body: 'no reply queued' }
      response.writeHead(reply.status, reply.headers ?? { 'Content-Type': 'application/json' })
      response.end(reply.body)
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`

  // Os exemplos importados neste processo (Next.js e Supabase) chamam a API pelo fetch global
  globalThis.fetch = (url, options) =>
    realFetch(typeof url === 'string' && url.startsWith(API_URL) ? baseUrl + url.slice(API_URL.length) : url, options)

  const port = await freePort()
  expressUrl = `http://127.0.0.1:${port}`
  expressProcess = spawn(
    process.execPath,
    ['--import', pathToFileURL(path.join(ROOT, 'tests/redirect-fetch.mjs')).href, 'server.mjs'],
    {
      cwd: path.join(ROOT, 'express'),
      env: { ...process.env, PORT: String(port), SIMPLES_API_KEY: KEY, SIMPLES_API_TEST_URL: baseUrl },
      stdio: ['ignore', 'pipe', 'inherit'],
    }
  )
  await new Promise((resolve, reject) => {
    expressProcess.stdout.once('data', resolve)
    expressProcess.once('exit', (code) => reject(new Error(`o servidor Express saiu com código ${code}`)))
  })
})

after(async () => {
  globalThis.fetch = realFetch
  expressProcess?.kill()
  await new Promise((resolve) => server.close(resolve))
  rmSync(workDir, { recursive: true, force: true })
})

beforeEach(() => {
  replies = []
  seen = []
})

const json = (status, body) => ({ status, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
const apiError = (status, code) => json(status, { error: true, code, message: code })

const GOL = {
  plate: 'ABC1D23',
  vehicle_info: { brand: 'VOLKSWAGEN', model: 'GOL', year: 2020, model_year: 2021, color: 'BRANCO', city: 'SAO PAULO', state: 'SP' },
  fipe: null,
  battery: null,
}

const source = (file) => readFileSync(path.join(ROOT, file), 'utf-8')
const envWith = (key) => {
  const env = { ...process.env }
  delete env.SIMPLES_API_KEY
  return key ? { ...env, SIMPLES_API_KEY: key } : env
}

/** Lê a resposta HTTP de um exemplo que é uma rota. */
const fromResponse = async (response) => ({ status: response.status, body: await response.json() })

/** Roda `call` com SIMPLES_API_KEY do processo trocada (os exemplos importados leem a variável a cada chamada). */
const withKey = async (key, call) => {
  const previous = process.env.SIMPLES_API_KEY
  if (key) process.env.SIMPLES_API_KEY = key
  else delete process.env.SIMPLES_API_KEY
  try {
    return await call()
  } finally {
    if (previous === undefined) delete process.env.SIMPLES_API_KEY
    else process.env.SIMPLES_API_KEY = previous
  }
}

// As funções (Node.js, Python e PHP) devolvem os dados, nada ou um erro; as rotas devolvem status e JSON.
// Os testes comparam todas no formato das rotas.
const fromFunction = (result) => {
  if ('ok' in result) return result.ok === null ? { status: 404, body: { code: 'VEHICLE_NOT_FOUND' } } : { status: 200, body: result.ok }
  if ('code' in result) return { status: result.status, body: { code: result.code } }
  if (/SIMPLES_API_KEY/.test(result.error)) return { status: 500, body: { code: 'MISSING_API_KEY' } }
  if (/Placa inválida/.test(result.error)) return { status: 422, body: { code: 'INVALID_PLATE' } }
  throw new Error(`erro inesperado do exemplo: ${result.error}`)
}

let supabaseHandler
let supabaseKey
const loadSupabase = async () => {
  if (supabaseHandler) return supabaseHandler
  globalThis.Deno = {
    env: { get: (name) => (name === 'SIMPLES_API_KEY' ? supabaseKey : undefined) },
    serve: (handler) => (supabaseHandler = handler),
  }
  await import(pathToFileURL(path.join(ROOT, 'supabase/functions/consulta-placa/index.ts')).href)
  return supabaseHandler
}

const stacks = {
  'Node.js': async (plate, key = KEY) => {
    const file = path.join(workDir, 'placa.mjs')
    writeFileSync(
      file,
      source('node/placa.mjs').replace(`'${API_URL}'`, JSON.stringify(baseUrl)) +
        `
const result = await consultarPlaca(process.argv[2]).then(
  (ok) => ({ ok }),
  (e) => (e instanceof SimplesApiError ? { status: e.status, code: e.code } : { error: e.message })
)
console.log(JSON.stringify(result))
`
    )
    const { stdout } = await run(process.execPath, [file, plate], { env: envWith(key) })
    return fromFunction(JSON.parse(stdout))
  },
  Python: async (plate, key = KEY) => {
    const file = path.join(workDir, 'placa.py')
    writeFileSync(
      file,
      source('python/placa.py').replace(`"${API_URL}"`, JSON.stringify(baseUrl)) +
        `
import json, sys
try:
    print(json.dumps({"ok": consultar_placa(sys.argv[1])}))
except SimplesApiError as e:
    print(json.dumps({"status": e.status, "code": e.code}))
except Exception as e:
    print(json.dumps({"error": str(e)}))
`
    )
    const { stdout } = await run(PYTHON, [file, plate], { env: envWith(key) })
    return fromFunction(JSON.parse(stdout))
  },
  PHP: async (plate, key = KEY) => {
    // O próprio arquivo responde no terminal com o JSON da rota; o status HTTP só existe no servidor web
    const file = path.join(workDir, 'placa.php')
    writeFileSync(file, source('php/placa.php').replace(`'${API_URL}'`, `'${baseUrl}'`))
    const { stdout } = await run(PHP, [file, plate], { env: envWith(key) })
    const body = JSON.parse(stdout)
    const status =
      { INVALID_PLATE: 422, MISSING_API_KEY: 500, VEHICLE_NOT_FOUND: 404, INSUFFICIENT_BALANCE: 402, HTTP_ERROR: 502 }[
        body.code
      ] ?? 200
    return { status, body }
  },
  Express: async (plate, key = KEY) => {
    // O servidor já está no ar com a chave; o caso sem chave sobe outro processo
    if (key) return fromResponse(await realFetch(`${expressUrl}/placa/${encodeURIComponent(plate)}`))
    const port = await freePort()
    const child = spawn(process.execPath, ['server.mjs'], {
      cwd: path.join(ROOT, 'express'),
      env: { ...envWith(null), PORT: String(port) },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    try {
      await new Promise((resolve) => child.stdout.once('data', resolve))
      return await fromResponse(await realFetch(`http://127.0.0.1:${port}/placa/${encodeURIComponent(plate)}`))
    } finally {
      child.kill()
    }
  },
  'Next.js': async (plate, key = KEY) => {
    const { GET } = await import(pathToFileURL(path.join(ROOT, 'nextjs/app/api/placa/[placa]/route.ts')).href)
    return withKey(key, async () =>
      fromResponse(await GET(new Request(`http://localhost/api/placa/${plate}`), { params: Promise.resolve({ placa: plate }) }))
    )
  },
  Supabase: async (plate, key = KEY) => {
    const handler = await loadSupabase()
    supabaseKey = key
    const request = new Request('http://localhost/functions/v1/consulta-placa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ placa: plate }),
    })
    return fromResponse(await handler(request))
  },
}

for (const [stack, call] of Object.entries(stacks)) {
  describe(`consulta de placa em ${stack}`, () => {
    it('devolve os dados do veículo e manda a chave e a placa sem hífen', async () => {
      replies = [json(200, GOL)]

      assert.deepEqual(await call('abc-1d23'), { status: 200, body: GOL })
      assert.equal(seen.length, 1)
      assert.equal(seen[0].url, '/v1/vehicle/plate')
      assert.equal(seen[0].authorization, `Bearer ${KEY}`)
      assert.deepEqual(JSON.parse(seen[0].body), { plate: 'ABC1D23' })
    })

    it('aceita a placa no formato antigo', async () => {
      replies = [json(200, { ...GOL, plate: 'ABC1234' })]

      assert.equal((await call('ABC-1234')).status, 200)
      assert.deepEqual(JSON.parse(seen[0].body), { plate: 'ABC1234' })
    })

    it('recusa a placa inválida sem chamar a API', async () => {
      assert.deepEqual(await call('ABC12'), { status: 422, body: { code: 'INVALID_PLATE' } })
      assert.equal(seen.length, 0)
    })

    it('avisa quando falta a chave e não chama a API', async () => {
      assert.deepEqual(await call('ABC1D23', null), { status: 500, body: { code: 'MISSING_API_KEY' } })
      assert.equal(seen.length, 0)
    })

    it('responde 404 na placa sem dados', async () => {
      replies = [apiError(404, 'VEHICLE_NOT_FOUND')]

      assert.deepEqual(await call('ABC1D23'), { status: 404, body: { code: 'VEHICLE_NOT_FOUND' } })
      assert.equal(seen.length, 1)
    })

    it('repassa o código da API no saldo insuficiente', async () => {
      replies = [apiError(402, 'INSUFFICIENT_BALANCE')]

      assert.deepEqual(await call('ABC1D23'), { status: 402, body: { code: 'INSUFFICIENT_BALANCE' } })
    })

    it('não quebra com resposta que não é JSON', async () => {
      replies = [{ status: 502, body: '<html>Bad gateway</html>', headers: { 'Content-Type': 'text/html' } }]

      assert.deepEqual(await call('ABC1D23'), { status: 502, body: { code: 'HTTP_ERROR' } })
      assert.equal(seen.length, 1)
    })
  })
}

describe('rotas no navegador', () => {
  it('a função do Supabase responde ao preflight de CORS sem chamar a API', async () => {
    const handler = await loadSupabase()
    const response = await handler(new Request('http://localhost/functions/v1/consulta-placa', { method: 'OPTIONS' }))

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*')
    assert.equal(seen.length, 0)
  })
})
