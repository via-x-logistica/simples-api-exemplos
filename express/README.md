# Como consultar placa de veículo em Node.js com Express

Crie uma rota `GET /placa/:placa` que chama `POST https://api.simplesapi.com.br/v1/vehicle/plate` com a sua API key e devolve o JSON com marca, modelo, ano, cor, município, preço FIPE e bateria indicada. O arquivo [`server.mjs`](server.mjs) é o servidor completo, com Express 5 e o `fetch` do Node.js.

## Passo a passo

1. Crie uma conta em [simplesapi.com.br/register](https://simplesapi.com.br/register) e confirme o e-mail. A conta nova ganha R$ 5 de crédito, sem cartão, o que dá 50 consultas de teste.
2. Copie a API key do [dashboard](https://simplesapi.com.br/dashboard). Ela começa com `sk_live_`.
3. Instale e rode (Node.js 18 ou mais novo):

   ```bash
   npm install
   export SIMPLES_API_KEY="sua_api_key"
   node server.mjs
   ```

4. Consulte uma placa:

   ```bash
   curl http://localhost:3000/placa/ABC1D23
   ```

A porta muda com a variável `PORT`. A API key fica no servidor: o seu front-end chama `/placa/ABC1D23`, nunca a Simples API direto.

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
