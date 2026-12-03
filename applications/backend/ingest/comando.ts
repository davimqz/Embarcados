// Comando de ventilação pedido pelo painel (T4.3): o painel chama POST /api/cmd/ventilacao e o servidor publica em
// grupo3/cmd o payload do contrato (docs/topicos-mqtt.md). A placa confirma em grupo3/ventilacao com o cmd_seq.

export const VALORES_VENTILACAO = ['LIGAR', 'DESLIGAR'] as const;
export type ValorVentilacao = (typeof VALORES_VENTILACAO)[number];

export type ComandoVentilacao = {
  device_id: string;
  ts: number;
  seq: number;
  comando: 'VENTILACAO';
  valor: ValorVentilacao;
};

export function ehValorVentilacao(v: unknown): v is ValorVentilacao {
  return (VALORES_VENTILACAO as readonly unknown[]).includes(v);
}

// Payload de grupo3/cmd, com os campos na ordem do contrato. ts em segundos UTC.
export function montarComando(deviceId: string, seq: number, valor: ValorVentilacao, agoraMs = Date.now()): ComandoVentilacao {
  return { device_id: deviceId, ts: Math.floor(agoraMs / 1000), seq, comando: 'VENTILACAO', valor };
}

// Numeração dos comandos: continua de onde parou (maior cmd_seq já confirmado pela placa), para que um servidor
// reiniciado não repita um seq que o painel já viu voltar.
export class SequenciaComandos {
  private ultimo: number;

  constructor(maiorConhecido: number | null) {
    this.ultimo = maiorConhecido ?? 0;
  }

  proximo(): number {
    return ++this.ultimo;
  }
}
