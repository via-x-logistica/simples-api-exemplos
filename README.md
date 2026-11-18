# Exemplos da Simples API

Código pronto para usar a [Simples API](https://simplesapi.com.br), em Python e Node.js.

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
node --test tests/fipe.test.mjs
```

Os testes rodam os dois exemplos contra um servidor local que imita a API, sem gastar saldo: versão exata e provável, placa sem FIPE, placa sem dados, saldo insuficiente, chave ausente e respostas que não são JSON. Para usar outro Python, defina `PYTHON=/caminho/do/python`.

## Licença

[MIT](LICENSE)
