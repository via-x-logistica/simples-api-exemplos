# Exemplos da Simples API

Código pronto para consultar veículos pela placa com a [Simples API](https://simplesapi.com.br): você manda a placa e recebe marca, modelo, versão, ano, cor, combustível, município e UF, mais o preço FIPE e a bateria indicada. Cada pasta é um exemplo que roda sozinho.

## Consulta de placa por linguagem

| Onde você programa | Arquivo | Como chamar |
|---|---|---|
| [Next.js](nextjs/README.md) (App Router) | [`nextjs/app/api/placa/[placa]/route.ts`](nextjs/app/api/placa/%5Bplaca%5D/route.ts) | `GET /api/placa/ABC1D23` |
| [Supabase](supabase/README.md) (Edge Function; Lovable, Bolt) | [`supabase/functions/consulta-placa/index.ts`](supabase/functions/consulta-placa/index.ts) | `supabase.functions.invoke('consulta-placa', { body: { placa } })` |
| [Express](express/README.md) | [`express/server.mjs`](express/server.mjs) | `GET /placa/ABC1D23` |
| [PHP](php/README.md) (cURL, sem Composer) | [`php/placa.php`](php/placa.php) | `consultar_placa('ABC1D23')` |
| Node.js | [`node/placa.mjs`](node/placa.mjs) | `await consultarPlaca('ABC1D23')` |
| Python | [`python/placa.py`](python/placa.py) | `consultar_placa('ABC1D23')` |

Todos fazem a mesma chamada:

```bash
curl -X POST https://api.simplesapi.com.br/v1/vehicle/plate \
  -H "Authorization: Bearer $SIMPLES_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"plate": "ABC1D23"}'
```

A placa pode vir no padrão Mercosul (`ABC1D23`) ou no formato antigo (`ABC-1234`). A resposta traz `plate`, `vehicle_info`, `fipe` e `battery`; os dois últimos podem vir `null`. Os campos estão na [documentação da API](https://simplesapi.com.br/docs).

### API key

1. Crie uma conta em [simplesapi.com.br/register](https://simplesapi.com.br/register) e confirme o e-mail. A conta nova ganha R$ 5 de crédito, sem cartão, o que dá 50 consultas de teste.
2. Copie a API key do dashboard para a variável de ambiente `SIMPLES_API_KEY` (modelo em [`.env.example`](.env.example)).

Chame a API no seu servidor, nunca no navegador: lá a API key ficaria visível para quem abrisse a página.

### Node.js e Python direto no terminal

```bash
export SIMPLES_API_KEY="sua_api_key"
node --input-type=module -e "import { consultarPlaca } from './node/placa.mjs'; console.log(await consultarPlaca('ABC-1D23'))"
pip install -r python/requirements.txt
cd python && python -c "from placa import consultar_placa; print(consultar_placa('ABC-1D23'))"
```

As duas funções devolvem os dados do veículo, ou `null`/`None` quando a placa não tem dados.

## Tabela FIPE pela placa

[`python/fipe.py`](python/fipe.py) e [`node/fipe.mjs`](node/fipe.mjs) recebem uma placa e devolvem o resumo do preço FIPE do veículo: versão, código FIPE, preço do mês, nível da ligação (`exact` ou `probable`), faixa de preço e variação em 12 meses. É o mesmo código do post [Tabela FIPE pela placa em Python e Node.js](https://simplesapi.com.br/blog/tabela-fipe-pela-placa-python-node), que explica cada campo e cada erro.

Para o Jeep Compass Longitude T270 2022, o resumo sai assim:

```json
{
  "versao": "COMPASS LONG. T270 1.3 TB 4x2 Flex Aut.",
  "codigo_fipe": "017071-2",
  "preco": 112633.0,
  "mes": "2026-11",
  "nivel": "exact",
  "faixa": {"menor": 112633.0, "maior": 112633.0},
  "variacao_12_meses": -11.2
}
```

Quando a placa não tem dados ou não tem ligação com a tabela FIPE, a função devolve `None` (Python) ou `null` (Node.js).

### Antes de rodar

1. Crie uma conta em [simplesapi.com.br/register](https://simplesapi.com.br/register). A conta nova ganha R$ 5, o que dá 50 consultas de teste.
2. Copie a API key do dashboard para uma variável de ambiente:

   ```bash
   export SIMPLES_API_KEY="sua_api_key"
   ```

3. Python 3.10 ou mais novo, com o httpx: `pip install -r python/requirements.txt`.
4. Node.js 18 ou mais novo, que já traz `fetch`.

### Python

```bash
cd python
python -c "from fipe import preco_fipe; print(preco_fipe('ABC-1D23'))"
```

### Node.js

```bash
cd node
node --input-type=module -e "import { precoFipe } from './fipe.mjs'; console.log(await precoFipe('ABC-1D23'))"
```

Chame a API no seu servidor, nunca no navegador: lá a API key ficaria visível para quem abrisse a página.

### Quanto custa

Cada consulta de placa custa R$ 0,10, com ou sem o bloco `fipe` na resposta. Placa em formato inválido (422) e consulta indisponível (503) não são cobradas; placa sem dados (404) é cobrada. Os preços e os outros endpoints estão na [documentação da API](https://simplesapi.com.br/docs).

O preço FIPE é uma média de referência, não o preço de venda de um carro específico. A Simples API não tem vínculo com a FIPE.

## Testes

```bash
pip install -r python/requirements.txt
npm ci --prefix express
node --test tests/fipe.test.mjs tests/placa.test.mjs
```

Os testes rodam todos os exemplos contra um servidor local que imita a API, sem gastar saldo: veículo encontrado, placa no formato antigo, placa inválida, placa sem dados, saldo insuficiente, chave ausente e respostas que não são JSON. Precisam de Node.js 22.18 ou mais novo, Python com httpx e PHP com cURL. Para usar outros interpretadores, defina `PYTHON=/caminho/do/python` e `PHP=/caminho/do/php`.

## Licença

[MIT](LICENSE)
