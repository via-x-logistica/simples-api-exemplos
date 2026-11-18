import math
import os
import re

import httpx

API_URL = "https://api.simplesapi.com.br"
PLACA_RE = re.compile(r"^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$")


class SimplesApiError(Exception):
    def __init__(self, status: int, code: str):
        super().__init__(f"{status} {code}")
        self.status, self.code = status, code


def preco_fipe(placa: str) -> dict | None:
    """Resumo do preço FIPE da placa, ou None quando não há dados ou ligação com a FIPE."""
    # Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
    placa = re.sub(r"[^A-Za-z0-9]", "", placa).upper()
    if not PLACA_RE.match(placa):
        raise ValueError(f"Placa inválida: {placa}")
    chave = os.environ.get("SIMPLES_API_KEY")
    if not chave:
        raise RuntimeError("Defina a variável de ambiente SIMPLES_API_KEY")

    resposta = httpx.post(
        f"{API_URL}/v1/vehicle/plate",
        json={"plate": placa},
        headers={"Authorization": f"Bearer {chave}"},
        timeout=30,
    )
    if resposta.status_code != 200:
        try:
            codigo = resposta.json()["code"]
        except (ValueError, KeyError, TypeError):
            codigo = "HTTP_ERROR"  # corpo que não é JSON, como um 502 de proxy
        if codigo == "VEHICLE_NOT_FOUND":  # placa sem dados (a consulta é cobrada)
            return None
        raise SimplesApiError(resposta.status_code, codigo)

    fipe = resposta.json().get("fipe")
    if fipe is None:  # placa sem ligação com a tabela FIPE
        return None

    precos = [fipe["price"]] + [alt["price"] for alt in fipe["alternatives"]]
    precos = [preco for preco in precos if preco is not None]

    historico = fipe["price_history"]
    variacao = None
    # Só compara com o mesmo mês do ano anterior: o histórico pode pular anos
    if (
        len(historico) >= 2
        and int(historico[-1]["month"][:4]) - int(historico[-2]["month"][:4]) == 1
        and historico[-2]["price"]
        and historico[-1]["price"] is not None
    ):
        # Arredonda como o Math.round do JavaScript, para Python e Node darem o mesmo número
        variacao = math.floor((historico[-1]["price"] / historico[-2]["price"] - 1) * 1000 + 0.5) / 10

    return {
        "versao": fipe["name"],
        "codigo_fipe": fipe["code"],
        "preco": fipe["price"],
        "mes": fipe["price_month"],
        "nivel": fipe["level"],  # "exact" ou "probable"
        # Na versão provável, a faixa vai do menor ao maior preço entre as versões possíveis
        "faixa": {"menor": min(precos), "maior": max(precos)} if precos else None,
        "variacao_12_meses": variacao,  # em %, contra o mesmo mês do ano anterior
    }
