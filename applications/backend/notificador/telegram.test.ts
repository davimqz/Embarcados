import { test } from 'node:test';
import assert from 'node:assert/strict';

import { type Fetch, chatsRecentes, enviarMensagem } from './telegram.ts';

function falso(resposta: unknown, status = 200): { f: Fetch; chamadas: { url: string; corpo: unknown }[] } {
  const chamadas: { url: string; corpo: unknown }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, corpo: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(resposta), { status });
  }) as unknown as Fetch;
  return { f, chamadas };
}

test('sendMessage vai para a URL do bot com chat_id e texto', async () => {
  const { f, chamadas } = falso({ ok: true, result: {} });
  await enviarMensagem('123:ABC', '-100', 'oi', f);
  assert.equal(chamadas[0].url, 'https://api.telegram.org/bot123:ABC/sendMessage');
  assert.deepEqual(chamadas[0].corpo, { chat_id: '-100', text: 'oi' });
});

test('erro do Telegram vira exceção com a descrição, sem vazar o token', async () => {
  const { f } = falso({ ok: false, description: 'Bad Request: chat not found' }, 400);
  await assert.rejects(enviarMensagem('123:SEGREDO', '1', 'oi', f), (e: Error) => {
    assert.match(e.message, /chat not found/);
    assert.doesNotMatch(e.message, /SEGREDO/);
    return true;
  });
});

test('getUpdates vira lista de chats sem repetição', async () => {
  const { f } = falso({
    ok: true,
    result: [
      { message: { chat: { id: 7, first_name: 'Davi' } } },
      { message: { chat: { id: 7, first_name: 'Davi' } } },
      { message: { chat: { id: -100, title: 'Grupo 3' } } },
      { edited_message: {} },
    ],
  });
  assert.deepEqual(await chatsRecentes('t', f), [
    { id: 7, nome: 'Davi' },
    { id: -100, nome: 'Grupo 3' },
  ]);
});
