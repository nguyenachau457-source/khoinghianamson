const BAD = ['địt','đụ','đéo','đĩ','lồn','cặc','buồi','đồ chó','chó đẻ','mẹ mày','má mày','đmm','đcm','đkm','dmm','dcm','dkm','đm','dm','vcl','vkl','vl','clm','cmm','cmn','cc','fuck','shit','bitch'];
const badRe = new RegExp('(?<![\\p{L}\\p{N}])(' + BAD.join('|') + ')(?![\\p{L}\\p{N}])', 'giu');

export function clean(text, max) {
  return String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, max)
    .replace(/(https?:\/\/|www\.)\S+|\S+\.(com|net|vn|dev|org|me|gg)\b\S*/gi, '***')
    .replace(/(\+?\d[\s.\-]?){8,}/g, '***')
    .replace(badRe, '***');
}

async function table(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, text TEXT, ip TEXT, at INTEGER)').run();
}

export async function onRequestGet({ env }) {
  await table(env.DB);
  const { results } = await env.DB.prepare('SELECT id, name, text FROM chat ORDER BY id DESC LIMIT 50').all();
  return Response.json(results.reverse());
}

export async function onRequestPost({ request, env }) {
  await table(env.DB);
  const body = await request.json().catch(() => ({}));
  const name = clean(body.name, 20) || 'Ẩn danh';
  const text = clean(body.text, 200);
  if (!text) return new Response('Tin trống', { status: 400 });
  const raw = new TextEncoder().encode(request.headers.get('CF-Connecting-IP') || '');
  const ip = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))));
  const last = await env.DB.prepare('SELECT at FROM chat WHERE ip = ? ORDER BY id DESC LIMIT 1').bind(ip).first();
  if (last && Date.now() - last.at < 3000) return new Response('Gửi chậm lại', { status: 429 });
  await env.DB.prepare('INSERT INTO chat (name, text, ip, at) VALUES (?, ?, ?, ?)').bind(name, text, ip, Date.now()).run();
  return new Response('ok');
}

export async function onRequestDelete({ request, env }) {
  if (!env.ADMIN_KEY || request.headers.get('x-admin') !== env.ADMIN_KEY) return new Response('Không có quyền', { status: 403 });
  const id = Number(new URL(request.url).searchParams.get('id'));
  await env.DB.prepare('DELETE FROM chat WHERE id = ?').bind(id).run();
  return new Response('ok');
}
