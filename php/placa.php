<?php
// Consulta de veículo pela placa com a Simples API, em PHP puro (cURL), sem Composer.
//
// No terminal:   php placa.php ABC1D23
// No navegador:  php -S localhost:8000   e abra   http://localhost:8000/placa.php?placa=ABC1D23

const API_URL = 'https://api.simplesapi.com.br';

class SimplesApiError extends RuntimeException
{
    public function __construct(public int $status, public string $codigo)
    {
        parent::__construct("$status $codigo");
    }
}

/** Dados do veículo pela placa, ou null quando a placa não tem dados. */
function consultar_placa(string $placa): ?array
{
    // Sem hífen nem espaço, em maiúsculas: "abc-1d23" vira "ABC1D23"
    $placa = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $placa));
    if (!preg_match('/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/', $placa)) {
        throw new InvalidArgumentException("Placa inválida: $placa");
    }
    $chave = getenv('SIMPLES_API_KEY');
    if (!$chave) {
        throw new RuntimeException('Defina a variável de ambiente SIMPLES_API_KEY');
    }

    $curl = curl_init(API_URL . '/v1/vehicle/plate');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode(['plate' => $placa]),
        CURLOPT_HTTPHEADER => ["Authorization: Bearer $chave", 'Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
    ]);
    $corpo = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    if ($corpo === false) {
        throw new SimplesApiError(0, 'NETWORK_ERROR');
    }

    $dados = json_decode($corpo, true); // um 502 de proxy não é JSON: $dados fica null
    if ($status !== 200) {
        $codigo = is_array($dados) && isset($dados['code']) ? $dados['code'] : 'HTTP_ERROR';
        if ($codigo === 'VEHICLE_NOT_FOUND') {
            return null; // placa sem dados (a consulta é cobrada)
        }
        throw new SimplesApiError($status, $codigo);
    }

    // ['plate', 'vehicle_info', 'fipe', 'battery']: fipe e battery podem vir null
    return $dados;
}

function responder(int $status, array $corpo): void
{
    if (PHP_SAPI !== 'cli') {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($corpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), "\n";
}

// Só responde quando este arquivo é o script chamado, não quando é incluído por outro
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $placa = PHP_SAPI === 'cli' ? ($argv[1] ?? '') : ($_GET['placa'] ?? '');
    try {
        $veiculo = consultar_placa($placa);
        $veiculo === null
            ? responder(404, ['code' => 'VEHICLE_NOT_FOUND'])
            : responder(200, $veiculo);
    } catch (InvalidArgumentException $erro) {
        responder(422, ['code' => 'INVALID_PLATE']);
    } catch (SimplesApiError $erro) {
        responder($erro->status ?: 502, ['code' => $erro->codigo]);
    } catch (RuntimeException $erro) {
        responder(500, ['code' => 'MISSING_API_KEY']);
    }
}
