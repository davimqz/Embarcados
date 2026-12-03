// Cliente mínimo da Bot API do Telegram (T6.7). Usa o fetch nativo do Node: sem dependência nova.
// Documentação: https://core.telegram.org/bots/api#sendmessage e #getupdates

export type Fetch = typeof fetch;

const API = 'https://api.telegram.org';

type Resposta<T> = { ok: boolean; result?: T; description?: string };

async function chamar<T>(token: string, metodo: string, corpo: unknown, f: Fetch): Promise<T> {
  const r = await f(`${API}/bot${token}/${metodo}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(10_000),
  });
  let json: Resposta<T>;
  try {
    json = (await r.json()) as Resposta<T>;
  } catch {
    throw new Error(`Telegram respondeu HTTP ${r.status} sem JSON`);
  }
  // A mensagem de erro nunca inclui a URL, que contém o token.
  if (!json.ok) throw new Error(`Telegram recusou ${metodo} (HTTP ${r.status}): ${json.description ?? 'sem descrição'}`);
  return json.result as T;
}

export async function enviarMensagem(token: string, chatId: string, texto: string, f: Fetch = fetch): Promise<void> {
  await chamar(token, 'sendMessage', { chat_id: chatId, text: texto }, f);
}

export type Chat = { id: number; nome: string };

// Chats que mandaram mensagem ao bot recentemente: serve para descobrir o TELEGRAM_CHAT_ID.
export async function chatsRecentes(token: string, f: Fetch = fetch): Promise<Chat[]> {
  type Update = { message?: { chat: { id: number; title?: string; first_name?: string; username?: string } } };
  const updates = await chamar<Update[]>(token, 'getUpdates', {}, f);
  const vistos = new Map<number, string>();
  for (const u of updates) {
    const c = u.message?.chat;
    if (c) vistos.set(c.id, c.title ?? c.first_name ?? c.username ?? '(sem nome)');
  }
  return [...vistos].map(([id, nome]) => ({ id, nome }));
}
