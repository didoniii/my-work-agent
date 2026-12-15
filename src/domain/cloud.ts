import { ITEMS, ITEM_KEYS, mergeBundle, toBundle, type Merge, type Stamps, type State } from './share';
import { upgradeArchive, upgradeCompany, upgradeFeatureIn, upgradeGrantIn, upgradeHarness, upgradeMarketIn, type Defaults } from './upgrade';
import type { Saved } from './types';

// 팀 공유 저장 — 우리 팀(수강생 본인)의 Supabase 프로젝트에 붙는다. 여기는 브라우저 · 네트워크를 쓰지 않는 계산만 둔다.
// 합치는 규칙은 「팀 공유 파일」과 같다(mergeBundle): 같은 항목은 더 나중에 고친 쪽, 보관함은 겹치지 않게 더한다.

export type CloudConfig = { url: string; key: string };

const b64 = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return atob(t + '='.repeat((4 - (t.length % 4)) % 4));
};

/** 공개 키인가. secret · service_role 키처럼 보이면 받지 않는다(브라우저에 두면 안 되는 키다). */
export function checkKey(raw: string): { ok: true; key: string } | { ok: false; why: string } {
  const key = raw.trim();
  if (!key) return { ok: false, why: '공개 키를 붙여 넣어 주세요.' };
  if (/\s/.test(key)) return { ok: false, why: '키 안에 빈칸이나 줄바꿈이 들어 있습니다. 다시 복사해 주세요.' };
  if (/^sb_secret_/i.test(key) || /service_role/i.test(key)) return { ok: false, why: '이것은 secret(비밀) 키입니다. 저장하지 않았습니다. 이 키는 어떤 화면에도 붙여 넣지 말고, publishable(또는 anon) 공개 키를 넣어 주세요.' };
  if (/^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(key)) return { ok: true, key };
  const parts = key.split('.');
  if (parts.length === 3 && key.startsWith('eyJ')) {
    let role = '';
    try { role = String((JSON.parse(b64(parts[1])) as { role?: unknown }).role ?? ''); } catch { return { ok: false, why: '키를 읽지 못했습니다. 끝까지 복사됐는지 확인해 주세요.' }; }
    if (role === 'anon') return { ok: true, key };
    if (role === 'service_role') return { ok: false, why: '이것은 service_role(비밀) 키입니다. 저장하지 않았습니다. 이 키는 어떤 화면에도 붙여 넣지 말고, anon(또는 publishable) 공개 키를 넣어 주세요.' };
    return { ok: false, why: '공개 키(anon)가 아닌 키입니다. 저장하지 않았습니다.' };
  }
  return { ok: false, why: '공개 키의 모양이 아닙니다. 「sb_publishable_」로 시작하는 키나 「eyJ」로 시작하는 anon 키를 넣어 주세요.' };
}

export function checkUrl(raw: string): { ok: true; url: string } | { ok: false; why: string } {
  const url = raw.trim().replace(/\/+$/, '');
  if (!url) return { ok: false, why: '프로젝트 주소를 붙여 넣어 주세요.' };
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/i.test(url)) return { ok: false, why: '프로젝트 주소는 「https://…supabase.co」 모양입니다. 뒤에 붙은 경로는 빼 주세요.' };
  return { ok: true, url };
}

export function checkConfig(url: string, key: string): { ok: true; config: CloudConfig } | { ok: false; why: string } {
  const k = checkKey(key);               // 키를 먼저 본다 — 비밀 키는 주소가 틀려도 경고해야 한다
  if (!k.ok) return k;
  const u = checkUrl(url);
  if (!u.ok) return u;
  return { ok: true, config: { url: u.url, key: k.key } };
}

export type ErrKind = 'network' | 'key' | 'no-table' | 'not-member' | 'login' | 'confirm' | 'exists' | 'password' | 'wait' | 'other';

/** 오류를 사람이 읽는 말로. 무엇을 하면 되는지까지 적는다. */
export function explain(e: unknown): { kind: ErrKind; text: string } {
  const o = (typeof e === 'object' && e !== null ? e : {}) as { message?: unknown; code?: unknown; status?: unknown; name?: unknown };
  const msg = String(o.message ?? (typeof e === 'string' ? e : ''));
  const code = String(o.code ?? '');
  const status = Number(o.status ?? 0);
  const m = msg.toLowerCase();
  if (/failed to fetch|networkerror|fetch failed|load failed|err_name_not_resolved/.test(m) || o.name === 'TypeError') return { kind: 'network', text: '프로젝트에 닿지 못했습니다. 프로젝트 주소가 맞는지, 인터넷이 되는지, 프로젝트가 멈춰(paused) 있지 않은지 확인해 주세요.' };
  if (m.includes('invalid api key') || m.includes('no api key')) return { kind: 'key', text: '공개 키가 맞지 않습니다. 이 프로젝트의 publishable(또는 anon) 키를 다시 복사해 넣어 주세요.' };
  if (code === 'PGRST301' || m.includes('jwt expired') || m.includes('session missing') || m.includes('refresh token')) return { kind: 'login', text: '로그인이 풀렸습니다. 다시 로그인해 주세요.' };
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883' || /could not find the (table|function)|does not exist|schema cache/.test(m)) return { kind: 'no-table', text: '프로젝트에 표가 없습니다. 「셋팅 방법」 2번의 SQL 을 아직 실행하지 않았거나 다른 프로젝트의 주소입니다.' };
  if (code === '42501' || m.includes('row-level security') || m.includes('permission denied')) return { kind: 'not-member', text: '이 이메일은 팀원 허용 목록에 없습니다. 팀 관리자에게 「팀원」 표에 이메일을 더해 달라고 요청해 주세요.' };
  if (m.includes('email not confirmed')) return { kind: 'confirm', text: '이메일 확인이 끝나지 않았습니다. 받은 메일의 링크를 누른 뒤 다시 로그인해 주세요.' };
  if (m.includes('invalid login credentials')) return { kind: 'login', text: '이메일 또는 비밀번호가 맞지 않습니다. 처음이면 「가입」을 먼저 눌러 주세요.' };
  if (m.includes('already registered') || m.includes('already been registered')) return { kind: 'exists', text: '이미 가입한 이메일입니다. 「로그인」을 눌러 주세요.' };
  if (m.includes('password')) return { kind: 'password', text: '비밀번호를 받지 않았습니다. 더 길게(6자 이상) 적어 주세요.' };
  if (status === 429 || m.includes('rate limit') || m.includes('security purposes')) return { kind: 'wait', text: '잠시 뒤에 다시 해 주세요. 짧은 시간에 여러 번 요청했습니다.' };
  if (status === 401) return { kind: 'key', text: '공개 키가 맞지 않거나 로그인이 풀렸습니다. 키를 확인하고 다시 로그인해 주세요.' };
  return { kind: 'other', text: `처리하지 못했습니다${msg ? ` — ${msg}` : ''}` };
}

/** ahp04_items 의 한 줄 */
export type Row = { kind: 'item' | 'archive'; id: string; data: unknown; updated_at: string; updated_by: string | null; deleted: boolean };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type Plan = {
  merge: Merge;                 // 내 자료에 들어올 변화(미리 보기용)
  next: State;                  // 합친 뒤의 내 자료
  removed: Saved[];             // 팀에서 지워 내 보관함에서도 빠질 결과
  upserts: Row[];               // 팀 저장에 올릴 줄
  seeded: Stamps;               // 올리면서 새로 붙인 고친 기록(팀 저장에 없던 항목)
  incoming: number;             // 내 자료가 바뀌는 건수(바뀌는 항목 + 더해질 결과 + 빠질 결과)
};

/**
 * 팀 저장에서 읽은 줄(rows)과 내 자료(local)를 맞출 계획을 세운다. 저장도 통신도 하지 않는다.
 * - 항목: 팀 저장에 없으면 내 값을 올린다. 둘 다 있으면 더 나중에 고친 쪽이 남는다(mergeBundle).
 * - 보관함: 서로 없는 것을 더한다. 지운 표시(deleted)가 있는 것은 양쪽에서 뺀다.
 * gone = 내가 이 브라우저에서 지운 보관 결과의 id.
 */
export function planSync(local: State, gone: string[], rows: Row[], me: string, now: string, d: Defaults): Plan {
  const items = new Map(rows.filter((r) => r.kind === 'item' && !r.deleted && ITEM_KEYS.includes(r.id) && isObj(r.data) && 'v' in r.data).map((r) => [r.id, r]));
  const arch = rows.filter((r) => r.kind === 'archive');
  const deadIds = new Set(arch.filter((r) => r.deleted).map((r) => r.id));

  // 팀 쪽 자료: 내 자료에서 출발해 팀 저장에 있는 항목만 그 값으로 바꾼다(없는 항목은 「같음」이 된다)
  let theirs: State = { ...local, stamps: {} };
  for (const it of ITEMS) {
    const r = items.get(it.key);
    if (!r) continue;
    theirs = it.set(theirs, (r.data as { v: unknown }).v);
    theirs.stamps[it.key] = { at: r.updated_at, by: r.updated_by ?? '' };
  }
  const company = upgradeCompany(theirs.company);
  theirs = {
    ...theirs, company, harness: upgradeHarness(theirs.harness, d.harness),
    market: upgradeMarketIn(theirs.market, d.market), grant: upgradeGrantIn(theirs.grant, d.grant), feature: upgradeFeatureIn(theirs.feature, d.feature, company.stages),
    archive: upgradeArchive(arch.filter((r) => !r.deleted && !gone.includes(r.id)).map((r) => ({ ...(isObj(r.data) ? r.data : {}), id: r.id }))),
  };

  const removed = local.archive.filter((s) => deadIds.has(s.id));
  const mine: State = { ...local, archive: local.archive.filter((s) => !deadIds.has(s.id)) };
  const merge = mergeBundle(mine, toBundle(theirs, '', now));
  const next: State = { ...merge.next, stamps: { ...merge.next.stamps } };

  const upserts: Row[] = [];
  const seeded: Stamps = {};
  for (const it of ITEMS) {
    const r = items.get(it.key);
    const v = it.get(next);
    if (r && same(v, it.get(theirs))) continue;                 // 팀 저장과 같다(가져왔거나 원래 같음)
    let st = next.stamps[it.key];
    if (!st) { st = { at: now, by: me }; seeded[it.key] = st; next.stamps[it.key] = st; }
    upserts.push({ kind: 'item', id: it.key, data: { v }, updated_at: st.at, updated_by: st.by || me || null, deleted: false });
  }
  const remoteIds = new Set(arch.map((r) => r.id));
  for (const s of next.archive) {
    if (!remoteIds.has(s.id) && !merge.added.includes(s)) upserts.push({ kind: 'archive', id: s.id, data: s, updated_at: now, updated_by: s.by || me || null, deleted: false });
  }
  for (const r of arch) {
    if (!r.deleted && gone.includes(r.id)) upserts.push({ ...r, deleted: true, updated_at: now, updated_by: me || null });
  }
  return { merge, next, removed, upserts, seeded, incoming: merge.changes.filter((c) => c.take).length + merge.added.length + removed.length };
}
