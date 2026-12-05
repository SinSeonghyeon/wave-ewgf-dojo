import { blank, fields, importProfile, merge, requireValue, validateDelta } from './progress.js';
const encoder = new TextEncoder(),
  iterations = 100000;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const hash = async (s) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(s)));
async function verifier(password, salt, cost) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: cost },
      key,
      256
    )
  );
}
const validPassword = (value) => typeof value === 'string' && value.length >= 4 && value.length <= 20;
async function matchesPassword(a, password) {
  const value = await verifier(password, a?.salt || 'unregistered', a?.iterations || iterations);
  let diff = 0;
  const expected = a?.verifier || '0'.repeat(64);
  for (let i = 0; i < 64; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i);
  return !!a && !diff;
}
const response = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const error = (name, status) => response({ error: name }, status);
export async function sessionOwner(db, key, token, now) {
  if (typeof token !== 'string' || !/^s1_[0-9a-f]{64}$/.test(token)) return null;
  return db
    .prepare(
      'SELECT n.nick FROM account_sessions s JOIN nicks n ON n.key=s.key WHERE s.digest=? AND s.key=? AND s.expires>?'
    )
    .bind(await hash(token), key, now)
    .first('nick');
}
const snapshot = (r) => ({ profile: JSON.parse(r.profile), generation: r.generation, revision: r.revision });
async function readAccountBody(request) {
  const limit = 24000;
  if (Number(request.headers.get('content-length')) > limit) return { status: 413, error: 'too_large' };
  if (!request.body) return { status: 400, error: 'json' };
  const reader = request.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return { status: 413, error: 'too_large' };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { body: JSON.parse(text + decoder.decode()) };
  } catch {
    return { status: 400, error: 'json' };
  }
}
export async function accountRoute(path, request, env, now, { cleanNick, nickKey, limited, ip, dayKey }) {
  if (request.method !== 'POST') return error('method', 405);
  const { body: b, status, error: bad } = await readAccountBody(request);
  if (bad) return error(bad, status);
  const db = env.DB,
    nick = cleanNick(b?.nick),
    today = dayKey(now);
  if (!nick || b.v !== 1) return error('invalid', 400);
  const key = nickKey(nick),
    load = () =>
      db.prepare('SELECT generation,revision,profile FROM account_progress WHERE key=?').bind(key).first();
  try {
    if (['register', 'link', 'login', 'password'].includes(path)) {
      const allowed = ['v', 'nick', 'password'];
      if (path === 'password' || path === 'link') allowed.push('token');
      if (path === 'register' || path === 'link') allowed.push('profile');
      if (path === 'password') allowed.push('newPassword');
      fields(b, allowed);
      if (
        (await limited(env, 'NICK_LIMIT', 'account:' + ip(request))) ||
        (await limited(env, 'NICK_LIMIT', 'account-name:' + key))
      )
        return error('rate', 429);
      requireValue(validPassword(b.password));
      let verified;
      const reg = await db.prepare('SELECT nick,token FROM nicks WHERE key=?').bind(key).first();
      if (path === 'link' || path === 'register') {
        if (path === 'register' && reg) return error('taken', 409);
        if (path === 'link' && (!reg || reg.token !== b.token)) return error('auth', 403);
        if (await db.prepare('SELECT 1 FROM account_auth WHERE key=?').bind(key).first())
          return error('linked', 409);
        const p = importProfile(b.profile, today, now),
          salt = random(16),
          value = await verifier(b.password, salt, iterations);
        const statements = [
          db.prepare('INSERT INTO account_auth VALUES (?,?,?,?)').bind(key, salt, iterations, value),
          db.prepare('INSERT INTO account_progress(key,profile) VALUES (?,?)').bind(key, JSON.stringify(p))
        ];
        verified = value;
        if (path === 'register')
          statements.unshift(
            db
              .prepare('INSERT INTO nicks(key,nick,token,created_at) VALUES (?,?,?,?)')
              .bind(key, nick, random(24), now)
          );
        for (const day of new Set([p.attendance, p.life.giftDay].filter(Boolean)))
          statements.push(
            db.prepare('INSERT INTO account_days VALUES (?,1,?,?)').bind(key, day, Number(day === p.life.giftDay))
          );
        try {
          await db.batch(statements);
        } catch (e) {
          if (path === 'register' && (await db.prepare('SELECT 1 FROM nicks WHERE key=?').bind(key).first()))
            return error('taken', 409);
          if (await db.prepare('SELECT 1 FROM account_auth WHERE key=?').bind(key).first())
            return error('linked', 409);
          throw e;
        }
      } else {
        if (path === 'password') {
          requireValue(validPassword(b.newPassword));
          if (!(await sessionOwner(db, key, b.token, now))) return error('auth', 403);
        }
        const a = await db
          .prepare('SELECT salt,iterations,verifier FROM account_auth WHERE key=?')
          .bind(key)
          .first();
        if (!(await matchesPassword(a, b.password))) return error('auth', 403);
        verified = a.verifier;
        if (path === 'password') {
          const salt = random(16),
            next = await verifier(b.newPassword, salt, iterations),
            digest = await hash(b.token);
          const [change] = await db.batch([
            db
              .prepare(
                'UPDATE account_auth SET salt=?,iterations=?,verifier=? WHERE key=? AND verifier=? AND EXISTS (SELECT 1 FROM account_sessions WHERE key=? AND digest=? AND expires>?)'
              )
              .bind(salt, iterations, next, key, verified, key, digest, now),
            db
              .prepare(
                'DELETE FROM account_sessions WHERE key=? AND digest<>? AND EXISTS (SELECT 1 FROM account_auth WHERE key=? AND verifier=?)'
              )
              .bind(key, digest, key, next)
          ]);
          return change.meta.changes ? response({ ok: true }) : error('auth', 403);
        }
      }
      const token = 's1_' + random(32);
      const [, session] = await db.batch([
        db.prepare('DELETE FROM account_sessions WHERE expires<=?').bind(now),
        db
          .prepare(
            'INSERT INTO account_sessions(digest,key,expires) SELECT ?,key,? FROM account_auth WHERE key=? AND verifier=?'
          )
          .bind(await hash(token), now + 30 * 86400000, key, verified)
      ]);
      if (!session.meta.changes) return error('auth', 403);
      return response({ ...snapshot(await load()), nick: reg?.nick || nick, token });
    }
    if (!(await sessionOwner(db, key, b.token, now))) return error('auth', 403);
    if (path === 'logout' || path === 'profile') fields(b, ['v', 'nick', 'token']);
    if (path === 'logout') {
      await db
        .prepare('DELETE FROM account_sessions WHERE digest=?')
        .bind(await hash(b.token))
        .run();
      return response({ ok: true });
    }
    if (path === 'profile') return response(snapshot(await load()));
    if (path === 'reset') {
      fields(b, ['v', 'nick', 'token', 'generation', 'confirm', 'requestId']);
      requireValue(b.confirm === true && Number.isSafeInteger(b.generation));
      const p = blank();
      p.attendance = today;
      p.life.days = 1;
      const requestId = b.requestId ?? crypto.randomUUID(); // Older clients have no retry identifier.
      requireValue(typeof requestId === 'string' && /^[0-9a-f-]{36}$/.test(requestId));
      const [, , receipt, currentRow] = await db.batch([
        db
          .prepare(
            'INSERT OR IGNORE INTO account_resets(key,generation,request_id) SELECT key,generation,? FROM account_progress WHERE key=? AND generation=?'
          )
          .bind(requestId, key, b.generation),
        db
          .prepare(
            'UPDATE account_progress SET generation=generation+1,revision=revision+1,profile=?,attendance=?,gift=NULL,device=NULL,seq=NULL WHERE key=? AND generation=?'
          )
          .bind(JSON.stringify(p), today, key, b.generation),
        db.prepare('SELECT request_id FROM account_resets WHERE key=? AND generation=?').bind(key, b.generation),
        db.prepare('SELECT generation,revision,profile FROM account_progress WHERE key=?').bind(key)
      ]);
      const current = snapshot(currentRow.results[0]);
      return receipt.results[0]?.request_id === requestId
        ? response({ ...current, applied: true, resetGeneration: b.generation + 1 })
        : response({ ...current, error: 'generation' }, 409);
    }
    if (path !== 'sync') return error('path', 404);
    fields(b, ['v', 'nick', 'token', 'device', 'seq', 'generation', 'delta', 'giftRequest']);
    requireValue(
      b.giftRequest === undefined ||
        (b.delta?.gift === true && typeof b.giftRequest === 'string' && /^[0-9a-f-]{36}$/.test(b.giftRequest))
    );
    requireValue(
      typeof b.device === 'string' &&
        /^[0-9a-f-]{36}$/.test(b.device) &&
        Number.isSafeInteger(b.seq) &&
        b.seq > 0 &&
        Number.isSafeInteger(b.generation) &&
        b.generation > 0
    );
    const d = validateDelta(b.delta, today);
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await db
        .prepare(
          `SELECT p.profile,p.generation,p.revision,coalesce(dev.seq,0) AS last,days.gift AS gifted
        FROM account_progress p LEFT JOIN account_devices dev ON dev.key=p.key AND dev.generation=p.generation AND dev.device=?
        LEFT JOIN account_days days ON days.key=p.key AND days.generation=p.generation AND days.day=? WHERE p.key=?`
        )
        .bind(b.device, d.day, key)
        .first();
      if (row.generation !== b.generation) return response({ ...snapshot(row), stale: true });
      if (b.seq <= row.last) return response({ ...snapshot(row), ack: b.seq });
      if (b.seq !== row.last + 1) return response({ ...snapshot(row), error: 'gap', expected: row.last + 1 }, 409);
      const attend = !!d.day && row.gifted === null,
        gift = d.gift && !row.gifted;
      const p = merge(JSON.parse(row.profile), d, attend, gift, now, b.giftRequest);
      const result = await db
        .prepare(
          `UPDATE account_progress SET profile=?,revision=revision+1,device=?,seq=?,attendance=?,gift=? WHERE key=? AND revision=? AND generation=?`
        )
        .bind(
          JSON.stringify(p),
          b.device,
          b.seq,
          attend ? d.day : null,
          gift ? d.day : null,
          key,
          row.revision,
          b.generation
        )
        .run();
      if (result.meta.changes)
        return response({ profile: p, generation: b.generation, revision: row.revision + 1, ack: b.seq });
    }
    return error('retry', 503);
  } catch (e) {
    if (e instanceof RangeError) return error('invalid', 400);
    throw e;
  }
}
