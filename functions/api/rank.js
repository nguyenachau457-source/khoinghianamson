import { clean } from './chat.js';

function getDatabase(env) {
  if (!env?.DB) {
    throw new Error('Thiếu D1 binding tên DB trong cấu hình Cloudflare Pages.');
  }
  return env.DB;
}

async function ensureRanksTable(db) {
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS ranks (pid TEXT PRIMARY KEY, name TEXT, regions INTEGER DEFAULT 0, days INTEGER DEFAULT 0, coins REAL DEFAULT 0, avatar TEXT DEFAULT \'\')'
  ).run();

  // Tương thích bảng ranks cũ (pid, name, regions, days).
  try {
    await db.prepare('SELECT coins FROM ranks LIMIT 0').all();
  } catch (_) {
    try {
      await db.prepare('ALTER TABLE ranks ADD COLUMN coins REAL DEFAULT 0').run();
    } catch (migrationError) {
      await db.prepare('SELECT coins FROM ranks LIMIT 0').all().catch(() => {
        throw migrationError;
      });
    }
  }
  try {
    await db.prepare('SELECT avatar FROM ranks LIMIT 0').all();
  } catch (_) {
    try {
      await db.prepare("ALTER TABLE ranks ADD COLUMN avatar TEXT DEFAULT ''").run();
    } catch (migrationError) {
      await db.prepare('SELECT avatar FROM ranks LIMIT 0').all().catch(() => {
        throw migrationError;
      });
    }
  }
}

function errorResponse(error) {
  console.error('Leaderboard API error:', error);
  const message = error?.message || String(error);
  return Response.json(
    { error: message.includes('Thiếu D1 binding')
        ? message
        : 'Không truy cập được cơ sở dữ liệu bảng xếp hạng. Chi tiết: ' + message.slice(0, 180) },
    { status: 503, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function onRequestGet({ env }) {
  try {
    const db = getDatabase(env);
    await ensureRanksTable(db);
    const { results } = await db.prepare(
      'SELECT name, coins, avatar FROM ranks ORDER BY coins DESC, name COLLATE NOCASE ASC LIMIT 50'
    ).all();
    return Response.json(results, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const db = getDatabase(env);
    await ensureRanksTable(db);
    const body = await request.json().catch(() => ({}));
    const pid = String(body.pid || '').slice(0, 40);
    const parsedCoins = Number(body.coins);
    if (!pid || !Number.isFinite(parsedCoins) || parsedCoins < 0 || parsedCoins > 100000000) {
      return Response.json({ error: 'Dữ liệu người chơi hoặc số xu không hợp lệ.' }, { status: 400 });
    }
    const coins = Number(parsedCoins.toFixed(1));
    const avatar = typeof body.avatar === 'string' && body.avatar.startsWith('data:image/jpeg;base64,') && body.avatar.length <= 30000
      ? body.avatar
      : '';
    await db.prepare(
      'INSERT INTO ranks (pid, name, regions, days, coins, avatar) VALUES (?1, ?2, 0, 0, ?3, ?4) ' +
      'ON CONFLICT(pid) DO UPDATE SET name = ?2, coins = ?3, avatar = CASE WHEN ?4 = \'\' THEN avatar ELSE ?4 END'
    ).bind(pid, clean(body.name, 20) || 'Ẩn danh', coins, avatar).run();
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
