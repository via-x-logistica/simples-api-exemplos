import os
import re

import httpx

API_URL = "https://api.simplesapi.com.br"
PLACA_RE = re.compile(r"^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$")


class SimplesApiError(Exception):
    def __init__(self, status: int, code: str):
        super().__init__(f"{status} {code}")
        self.status, self.code = status, code


def consultar_placa(placa: str) -> dict | None:
    """Dados do veículo pela placa, ou None quando a placa não tem dados."""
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

    # {"plate", "vehicle_info", "fipe", "battery"}: fipe e battery podem vir None
    return resposta.json()
