// Carregado com `node --import`: manda para o servidor local de teste as chamadas
// que iriam para a Simples API, sem mudar o código do exemplo.
const API_URL = 'https://api.simplesapi.com.br'
const destino = process.env.SIMPLES_API_TEST_URL
const original = globalThis.fetch

if (destino) {
  globalThis.fetch = (url, opcoes) =>
    original(typeof url === 'string' && url.startsWith(API_URL) ? destino + url.slice(API_URL.length) : url, opcoes)
}
