import type { SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { load, save } from '../lib/store';
import { SITE } from '../site';
import { DEFAULTS } from '../data/sample';
import { checkConfig, explain, planSync, type CloudConfig, type ErrKind, type Plan, type Row } from '../domain/cloud';
import { upgradeStamps } from '../domain/share';
import { getGone, getMe, readState, writeState } from '../components/local';

// 팀 공유 저장 — 우리 팀(수강생 본인)의 Supabase 프로젝트에 붙는다(2026-12-09).
// 주소 · 공개 키는 이 브라우저에만 저장하고, 소스에는 어떤 주소 · 키도 넣지 않는다.
// 연결하지 않으면 이 모듈은 아무 일도 하지 않고, Supabase 라이브러리도 내려받지 않는다.

export type Member = { email: string; role: 'owner' | 'member'; added_at: string };
export type Last = { at: string; by: string; up: number; down: number };
export type Status = {
  connected: boolean;                 // 주소 · 키가 저장돼 있다
  email: string;                      // 로그인한 이메일('' = 로그인하지 않음)
  role: '' | 'owner' | 'member';      // 팀원 목록에서의 내 역할('' = 아직 모름 · 목록에 없음)
  busy: boolean;
  error: { kind: ErrKind; text: string } | null;
  note: string;                       // 방금 한 일
  last: Last | null;                  // 마지막으로 맞춘 때
  pending: number;                    // 팀 쪽에서 들어올 것이 있다(자동 올리기에서는 내 자료를 바꾸지 않는다)
};

let status: Status = { connected: false, email: '', role: '', busy: false, error: null, note: '', last: null, pending: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<Status>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
export const useCloud = (): Status => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => status);
export const cloudStatus = () => status;

export const getConfig = (): CloudConfig | null => {
  const c = load<CloudConfig | null>('cloud', null);
  return c && typeof c.url === 'string' && typeof c.key === 'string' && c.url && c.key ? c : null;
};

let client: SupabaseClient | null = null;
let clientFor = '';
async function getClient(): Promise<SupabaseClient> {
  const c = getConfig();
  if (!c) throw new Error('연결 정보가 없습니다.');
  const sig = c.url + '|' + c.key;
  if (client && clientFor === sig) return client;
  const { createClient } = await import('@supabase/supabase-js');       // 연결을 켰을 때만 내려받는다
  client = createClient(c.url, c.key, {
    auth: { storageKey: SITE.prefix + 'auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });
  clientFor = sig;
  client.auth.onAuthStateChange((_e, session) => {
    const email = (session?.user?.email ?? '').toLowerCase();
    if (email !== status.email) set({ email, role: email ? status.role : '' });
  });
  return client;
}

const fail = (e: unknown) => { set({ busy: false, error: explain(e) }); return false; };

/** 앱이 뜰 때 한 번 — 연결이 저장돼 있으면 로그인 상태를 되살린다. */
export async function cloudInit(): Promise<void> {
  const c = getConfig();
  set({ connected: !!c, last: load<Last | null>('cloud_last', null) });
  if (!c) return;
  try {
    const sb = await getClient();
    const { data } = await sb.auth.getSession();
    const email = (data.session?.user?.email ?? '').toLowerCase();
    set({ email });
    if (email) await whoami();
  } catch (e) { fail(e); }
}

/** 주소 · 공개 키 저장. 비밀 키처럼 보이면 저장하지 않는다. */
export function connect(url: string, key: string): { ok: true } | { ok: false; why: string } {
  const r = checkConfig(url, key);
  if (!r.ok) return r;
  save('cloud', r.config);
  client = null; clientFor = '';
  set({ connected: true, email: '', role: '', error: null, note: '연결 정보를 이 브라우저에 저장했습니다. 가입하거나 로그인해 주세요.', pending: 0 });
  void cloudInit();
  return { ok: true };
}

/** 연결 끊기 — 이 브라우저의 로그인과 연결 정보만 지운다. 팀 저장의 자료와 내 자료는 그대로다. */
export async function disconnect(): Promise<void> {
  try { if (client) await client.auth.signOut({ scope: 'local' }); } catch { /* 로그인이 없어도 끊는다 */ }
  for (const k of Object.keys(localStorage)) if (k === SITE.prefix + 'cloud' || k.startsWith(SITE.prefix + 'auth')) localStorage.removeItem(k);
  client = null; clientFor = '';
  set({ connected: false, email: '', role: '', error: null, note: '연결을 끊었습니다. 지금부터는 이 브라우저에만 저장합니다.', pending: 0 });
}

async function whoami(): Promise<'owner' | 'member' | ''> {
  const sb = await getClient();
  const { data, error } = await sb.rpc('ahp04_whoami');
  if (error) throw error;
  const role = data === 'owner' || data === 'member' ? data : '';
  set({ role, error: role ? null : { kind: 'not-member', text: '이 이메일은 팀원 허용 목록에 없습니다. 팀 관리자에게 「팀원」 표에 이메일을 더해 달라고 요청해 주세요.' } });
  return role;
}

export async function signUp(email: string, password: string): Promise<boolean> {
  set({ busy: true, error: null, note: '' });
  try {
    const sb = await getClient();
    const { data, error } = await sb.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('User already registered');
    if (data.session) { set({ busy: false, email: (data.user?.email ?? '').toLowerCase(), note: '가입하고 로그인했습니다.' }); await whoami(); }
    else set({ busy: false, note: '확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 이 화면에서 「로그인」을 눌러 주세요.' });
    return true;
  } catch (e) { return fail(e); }
}

export async function signIn(email: string, password: string): Promise<boolean> {
  set({ busy: true, error: null, note: '' });
  try {
    const sb = await getClient();
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw error;
    set({ busy: false, email: (data.user?.email ?? '').toLowerCase(), note: '로그인했습니다.' });
    await whoami();
    return true;
  } catch (e) { return fail(e); }
}

/** 이 브라우저에서만 로그아웃한다(scope: local) — 같은 계정의 다른 기기 로그인은 그대로 둔다. */
export async function signOut(): Promise<void> {
  try { const sb = await getClient(); await sb.auth.signOut({ scope: 'local' }); } catch { /* 이미 풀려 있어도 된다 */ }
  set({ email: '', role: '', error: null, note: '로그아웃했습니다. 자료는 이 브라우저에 그대로 있습니다.', pending: 0 });
}

const PAGE = 1000;
/** 한 번에 1,000줄까지만 오므로 끝까지 쪽을 넘겨 읽는다(정렬 고정). */
async function fetchRows(sb: SupabaseClient): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from('ahp04_items').select('kind,id,data,updated_at,updated_by,deleted').order('kind', { ascending: true }).order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) return out;
  }
}

async function makePlan(sb: SupabaseClient): Promise<Plan> {
  const role = await whoami();
  if (!role) throw { code: '42501', message: 'not a member' };
  const rows = await fetchRows(sb);
  return planSync(readState(), getGone(), rows, getMe() || status.email, new Date().toISOString(), DEFAULTS);
}

async function upload(sb: SupabaseClient, rows: Row[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from('ahp04_items').upsert(rows.slice(i, i + 200), { onConflict: 'kind,id' });
    if (error) throw error;
  }
}

const done = (up: number, down: number, note: string, pending: number) => {
  const last: Last = { at: new Date().toISOString(), by: getMe() || status.email, up, down };
  save('cloud_last', last);
  set({ busy: false, error: null, last, pending, note });
};

/** 「지금 맞추기」의 앞 절반 — 무엇이 바뀔지 미리 본다(아무것도 쓰지 않는다). */
export async function previewSync(): Promise<Plan | null> {
  set({ busy: true, error: null, note: '' });
  try { const plan = await makePlan(await getClient()); set({ busy: false }); return plan; } catch (e) { fail(e); return null; }
}

/** 내려받아 합치고 올린다. 내 자료가 바뀐다. */
export async function syncNow(): Promise<boolean> {
  set({ busy: true, error: null, note: '' });
  try {
    const sb = await getClient();
    const plan = await makePlan(sb);
    await upload(sb, plan.upserts);
    writeState(plan.next);
    save('gone', []);
    done(plan.upserts.length, plan.incoming, `맞췄습니다 — 올린 것 ${plan.upserts.length}건, 내려받아 바뀐 것 ${plan.incoming}건.`, 0);
    return true;
  } catch (e) { return fail(e); }
}

/** 저장할 때 자동 올리기 — 내 쪽이 더 나중이거나 팀 저장에 없는 것만 올린다. 내 자료는 바꾸지 않는다. */
async function autoPush(): Promise<void> {
  if (!status.connected || !status.email || status.busy) return;
  set({ busy: true });
  try {
    const sb = await getClient();
    const plan = await makePlan(sb);
    await upload(sb, plan.upserts);
    if (Object.keys(plan.seeded).length) save('stamps', { ...upgradeStamps(load<unknown>('stamps', {})), ...plan.seeded });
    done(plan.upserts.length, 0, plan.upserts.length ? `자동으로 올렸습니다 — ${plan.upserts.length}건.` : status.note, plan.incoming);
  } catch (e) { fail(e); }
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** 화면에서 값을 고치거나 보관할 때 부른다. 연결 · 로그인이 없으면 아무 일도 하지 않는다. */
export function pushSoon(): void {
  if (!status.connected || !status.email) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void autoPush(); }, 2500);
}

// ── 팀원 ──
export async function listMembers(): Promise<Member[] | null> {
  try {
    const sb = await getClient();
    const { data, error } = await sb.from('ahp04_members').select('email,role,added_at').order('email', { ascending: true }).range(0, PAGE - 1);
    if (error) throw error;
    return (data ?? []) as Member[];
  } catch (e) { fail(e); return null; }
}

export async function addMember(email: string, role: 'owner' | 'member'): Promise<boolean> {
  set({ error: null, note: '' });
  try {
    const sb = await getClient();
    const { error } = await sb.from('ahp04_members').insert({ email: email.trim().toLowerCase(), role });
    if (error) throw (error.code === '23505' ? new Error('이미 목록에 있는 이메일입니다.') : error);
    set({ note: `${email.trim().toLowerCase()} 을 팀원 목록에 더했습니다. 이 이메일로 가입 · 로그인하면 같은 자료를 봅니다.` });
    return true;
  } catch (e) { return fail(e); }
}

export async function removeMember(email: string): Promise<boolean> {
  set({ error: null, note: '' });
  try {
    const sb = await getClient();
    const { data, error } = await sb.from('ahp04_members').delete().eq('email', email).select('email');
    if (error) throw error;
    if (!data?.length) throw new Error('빼지 못했습니다. 관리자만 뺄 수 있고, 자기 자신은 뺄 수 없습니다.');
    set({ note: `${email} 을 팀원 목록에서 뺐습니다.` });
    return true;
  } catch (e) { return fail(e); }
}
