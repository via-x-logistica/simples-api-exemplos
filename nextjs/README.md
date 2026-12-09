# Como consultar placa de veículo em Next.js

Crie uma rota no servidor que recebe a placa, chama `POST https://api.simplesapi.com.br/v1/vehicle/plate` com a sua API key e devolve o JSON com marca, modelo, ano, cor, município, preço FIPE e bateria indicada. O arquivo [`app/api/placa/[placa]/route.ts`](app/api/placa/%5Bplaca%5D/route.ts) faz isso no App Router, sem nenhuma dependência.

## Passo a passo

1. Crie uma conta em [simplesapi.com.br/register](https://simplesapi.com.br/register) e confirme o e-mail. A conta nova ganha R$ 5 de crédito, sem cartão, o que dá 50 consultas de teste.
2. Copie a API key do [dashboard](https://simplesapi.com.br/dashboard). Ela começa com `sk_live_`.
3. Ponha a key no `.env.local` do projeto:

   ```bash
   SIMPLES_API_KEY=sua_api_key
   ```

4. Copie [`route.ts`](app/api/placa/%5Bplaca%5D/route.ts) para `app/api/placa/[placa]/route.ts`.
5. Rode `npm run dev` e abra `http://localhost:3000/api/placa/ABC1D23`.

Funciona no Next.js 15 ou mais novo, em que `params` é uma `Promise`. A rota roda no servidor, então a API key não vai para o navegador. Não use o prefixo `NEXT_PUBLIC_` nessa variável.

## Na página

```tsx
const resposta = await fetch(`/api/placa/${placa}`)
const veiculo = await resposta.json()
```

## O que volta

```json
{
  "plate": "ABC1D23",
  "vehicle_info": {
    "brand": "VOLKSWAGEN", "model": "GOL", "version": "1.0 MPI TOTALFLEX",
    "year": 2020, "model_year": 2021, "color": "BRANCO", "fuel": "FLEX",
    "city": "SAO PAULO", "state": "SP"
  },
  "fipe": {"level": "exact", "code": "005490-9", "name": "Gol 1.0 Flex 12V 5p", "price": 46837.0, "price_month": "2026-11"},
  "battery": {"options": [{"maker": "moura", "code": "M50ED", "ah": 50, "cca": 390}]}
}
```

A resposta completa traz mais campos em `vehicle_info`, o histórico de preços e a ficha técnica em `fipe`, e as medidas de cada bateria. `fipe` e `battery` podem vir `null`: trate os dois como opcionais.

## Respostas

| Situação | Status | Corpo |
|---|---|---|
| Veículo encontrado | 200 | `plate`, `vehicle_info`, `fipe`, `battery` |
| Placa em formato inválido | 422 | `{"code": "INVALID_PLATE"}`, sem chamar a API |
| Placa sem dados | 404 | `{"code": "VEHICLE_NOT_FOUND"}` |
| Saldo insuficiente | 402 | `{"code": "INSUFFICIENT_BALANCE"}` |
| `SIMPLES_API_KEY` não definida | 500 | `{"code": "MISSING_API_KEY"}` |

Cada consulta custa R$ 0,10. Placa em formato inválido (422) e consulta indisponível (503) não são cobradas; placa sem dados (404) é cobrada. Os outros endpoints e os preços estão na [documentação da API](https://simplesapi.com.br/docs).

A placa pode vir no padrão Mercosul (`ABC1D23`) ou no formato antigo (`ABC-1234`), com ou sem hífen.
