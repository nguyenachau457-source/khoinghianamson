import { clean } from './chat.js';

async function table(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS ranks (pid TEXT PRIMARY KEY, name TEXT, regions INTEGER, days INTEGER)').run();
}

export async function onRequestGet({ env }) {
  await table(env.DB);
  const { results } = await env.DB.prepare('SELECT name, regions, days FROM ranks ORDER BY regions DESC, days ASC LIMIT 20').all();
  return Response.json(results);
}

export async function onRequestPost({ request, env }) {
  await table(env.DB);
  const b = await request.json().catch(() => ({}));
  const pid = String(b.pid || '').slice(0, 40);
  const regions = Math.floor(Number(b.regions)), days = Math.floor(Number(b.days));
  if (!pid || !(regions >= 1 && regions <= 60) || !(days >= 1 && days <= 1000000)) return new Response('Sai dữ liệu', { status: 400 });
  await env.DB.prepare('INSERT INTO ranks VALUES (?1, ?2, ?3, ?4) ON CONFLICT(pid) DO UPDATE SET name = ?2, regions = ?3, days = ?4 WHERE ?3 > regions')
    .bind(pid, clean(b.name, 20) || 'Ẩn danh', regions, days).run();
  return new Response('ok');
}
