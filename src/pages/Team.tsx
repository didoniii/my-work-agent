import { Fragment, useEffect, useRef, useState } from 'react';
import schemaSql from '../../supabase/schema.sql?raw';
import { download, today } from '../lib/io';
import { useStore } from '../lib/store';
import { SITE } from '../site';
import { Badge, ConfirmButton, CopyButton, Field, Notice, PageHead } from '../shell/ui';
import { getMe, readState, writeState } from '../components/local';
import { addMember, connect, disconnect, getConfig, listMembers, previewSync, pushSoon, removeMember, signIn, signOut, signUp, syncNow, useCloud, type Member } from '../cloud/engine';
import { DEFAULTS } from '../data/sample';
import type { Plan } from '../domain/cloud';
import { buildReport, DATES_LEAD, defaultPick, DOC_FOOT, DOC_TITLE, humanText, NOTE_HEAD, reportHtml, reportMarkdown, SUMMARY_LEAD, type Block, type Report } from '../domain/report';
import { mergeBundle, parseBundle, toBundle, type Bundle, type Merge } from '../domain/share';
import type { Saved } from '../domain/types';
import { AGENTS, agentName } from '../domain/types';
import { goTab } from '../components/inputs';

const when = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** 합치면 무엇이 바뀌는지 — 팀 공유 파일과 팀 공유 저장이 같은 표를 쓴다. */
function MergePreview({ merge, removed = [] }: { merge: Merge; removed?: Saved[] }) {
  const take = merge.changes.filter((c) => c.take);
  const keep = merge.changes.filter((c) => !c.take);
  return (
    <div className="stack" data-preview>
      <div className="row">
        <Badge tone={take.length ? 'warn' : 'mute'}>내 값이 바뀌는 항목 {take.length}</Badge>
        <Badge tone="blue">내 값을 두는 항목 {keep.length}</Badge>
        <Badge tone="ok">보관함에 더해지는 결과 {merge.added.length}</Badge>
        <Badge tone="mute">이미 있는 결과 {merge.dup}</Badge>
        {removed.length > 0 && <Badge tone="warn">팀에서 지워 빠지는 결과 {removed.length}</Badge>}
      </div>
      {merge.changes.length > 0 && (
        <div className="tablewrap">
          <table className="tbl mergetbl">
            <thead><tr><th>항목</th><th className="c">어느 쪽</th><th className="l">내 값</th><th className="l">가져온 값</th><th className="l">까닭</th></tr></thead>
            <tbody>
              {merge.changes.map((c) => (
                <tr key={c.key}>
                  <td>{c.label}</td>
                  <td className="c"><Badge tone={c.take ? 'warn' : 'blue'}>{c.take ? '가져온 값으로' : '내 값 그대로'}</Badge></td>
                  <td className="l wrapcell">{c.mine}{c.myStamp && <span className="hint stampline">{when(c.myStamp.at)}{c.myStamp.by ? ` · ${c.myStamp.by}` : ''}</span>}</td>
                  <td className="l wrapcell">{c.theirs}{c.stamp && <span className="hint stampline">{when(c.stamp.at)}{c.stamp.by ? ` · ${c.stamp.by}` : ''}</span>}</td>
                  <td className="l wrapcell">{c.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {merge.added.length > 0 && (
        <ul className="plainlist">
          {merge.added.map((s) => <li key={s.id}>더해짐 — {agentName(s.agent)} · {s.at}{s.by ? ` · ${s.by}` : ''}</li>)}
        </ul>
      )}
      {removed.length > 0 && (
        <ul className="plainlist">
          {removed.map((s) => <li key={s.id}>빠짐 — {agentName(s.agent)} · {s.at}</li>)}
        </ul>
      )}
      {merge.changes.length === 0 && merge.added.length === 0 && removed.length === 0 && <p className="hint">내 자료와 같습니다. 바뀌는 것이 없습니다.</p>}
    </div>
  );
}

/** 글 속의 주소만 링크로 */
const Linked = ({ text }: { text: string }) => (
  <>{text.split(/(https?:\/\/[^\s)\]>|]+)/g).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer">{x}</a> : <Fragment key={i}>{x}</Fragment>))}</>
);

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === 'h') return <h5 key={i}>{b.text}</h5>;
        if (b.kind === 'list') return <ul key={i}>{b.items.map((x, k) => <li key={k}><Linked text={x} /></li>)}</ul>;
        if (b.kind === 'p') return <p key={i}><Linked text={b.text} /></p>;
        return (
          <div className="tablewrap" key={i}>
            <table className="tbl doctbl">
              <thead><tr>{b.headers.map((h, k) => <th key={k}>{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, k) => <tr key={k}>{b.headers.map((_, j) => <td key={j}><Linked text={r[j] ?? ''} /></td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

/** 공유 문서의 화면 모습 — 받는 파일(MD · HTML)과 같은 차례다. 인쇄할 때는 이 부분만 찍힌다. */
function DocView({ r }: { r: Report }) {
  return (
    <article className="docview" data-doc>
      <h3 className="docview__title">{r.title}</h3>
      <ul className="plainlist docview__meta">
        <li>만든 날: {r.date}</li>
        {r.by && <li>만든 사람: {r.by}</li>}
        <li>담은 결과: {r.parts.length}건 ({AGENTS.map((a) => `${a.short} ${r.count[a.id]}`).join(' · ')})</li>
      </ul>
      <h4>요약</h4>
      <p className="hint">{SUMMARY_LEAD}</p>
      <ul data-doc-summary>{r.summary.map((x) => <li key={x}>{x}</li>)}</ul>
      {r.note && (<><h5>{NOTE_HEAD}</h5><p className="docview__note" data-doc-note>{r.note}</p></>)}
      <h4>조사 기준일</h4>
      <p className="hint">{DATES_LEAD}</p>
      <ul data-doc-dates>{r.dates.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <h4>기준 조건</h4>
      <p className="hint">문서를 만든 때의 「회사 조건」입니다. 결과마다 조사할 때 쓴 조건은 그 결과 아래에 따로 적었습니다.</p>
      <ul data-doc-basis>{r.basis.map((b) => <li key={b}>{b}</li>)}</ul>
      {r.parts.map((p, i) => (
        <section className="docview__part" key={p.id} data-doc-part={p.agent}>
          <h4>{i + 1}. {p.name} 결과 — {p.at}</h4>
          <ul className="plainlist docview__meta">
            <li>조사 조건: {p.cond || '적지 않음'}</li>
            {p.by && <li>보관한 사람: {p.by}</li>}
            <li>사람 확인: {p.human}</li>
            {p.note && <li>알림: {p.note}</li>}
          </ul>
          <Blocks blocks={p.blocks} />
        </section>
      ))}
      <h4>출처 목록</h4>
      {r.sources.length ? (
        <ol className="docview__src" data-doc-sources>{r.sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer">{x.url}</a> — {x.from}{x.note ? ` · ${x.note}` : ''}</li>)}</ol>
      ) : <p>출처 주소가 적힌 결과가 없습니다.</p>}
      <h4>「사람 확인」 여부</h4>
      <div className="tablewrap">
        <table className="tbl doctbl" data-doc-human>
          <thead><tr><th>결과</th><th>보관한 때</th><th>보관한 사람</th><th>사람 확인</th></tr></thead>
          <tbody>{r.parts.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.at}</td><td>{p.by || '—'}</td><td>{p.human}</td></tr>)}</tbody>
        </table>
      </div>
      <h4>확인하지 못한 항목</h4>
      {r.unsure.length ? <ul data-doc-unsure>{r.unsure.map((u, i) => <li key={i}>({u.from}) <Linked text={u.text} /></li>)}</ul> : <p data-doc-unsure>없음</p>}
      <p className="hint docview__foot">{DOC_FOOT}</p>
    </article>
  );
}

/** 보관함에서 고른 결과를 한 문서로 — MD · HTML 로 받거나 인쇄한다. 이 브라우저 밖으로 보내는 것은 없다(받은 파일을 사람이 공유한다). */
function ShareDoc({ me }: { me: string }) {
  const st = readState();
  const [picked, setPicked] = useState<string[]>(() => defaultPick(st.archive));
  const [title, setTitle] = useState(DOC_TITLE);
  const [note, setNote] = useState('');
  const day = today();
  const list = st.archive.filter((x) => picked.includes(x.id));
  const rep = buildReport(list, st.company, { title, today: day, by: me, web: st.harness.web !== false, note });
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const print = () => {
    // 인쇄할 때는 문서만 남긴다(다른 상자 · 단추는 styles/app.css 의 print-doc 규칙이 가린다)
    document.body.classList.add('print-doc');
    const off = () => { document.body.classList.remove('print-doc'); window.removeEventListener('afterprint', off); };
    window.addEventListener('afterprint', off);
    window.print();
    setTimeout(off, 60000);      // afterprint 를 주지 않는 브라우저에서도 화면이 돌아오게
  };
  const tone = (a: Saved['agent']) => (a === 'market' ? 'blue' : a === 'grant' ? 'ok' : 'warn');

  return (
    <section className="card sharedoc" id="sharedoc">
      <div className="card__head no-print"><h3>공유 문서 만들기</h3><span className="hint">보관함에서 고른 결과를 한 문서로</span></div>
      <p className="hint no-print">「시장조사」 · 「정부지원사업 조사」 · 「AI 기능 기획」에서 보관한 결과를 골라 한 문서로 묶습니다. 표지(제목 · 만든 날) 뒤에 요약 · 조사 기준일 · 기준 조건이 오고, 이어서 결과별 표, 출처 목록, 「사람 확인」 여부, 확인하지 못한 항목이 들어갑니다. 요약은 앱이 고른 결과에서 센 값이고, 팀에 전할 말은 「덧붙일 요약」에 직접 적습니다. 받은 파일을 메신저 · 메일 · 공유 폴더로 팀에 전달합니다.</p>
      {st.archive.length === 0 ? (
        <div className="stack no-print">
          <Notice tone="info">아직 보관한 결과가 없습니다. 에이전트 화면에서 결과를 검증하고 「보관함에 저장」을 누르면 여기서 고를 수 있습니다.</Notice>
          <div className="row">{AGENTS.map((a) => <button key={a.id} type="button" className="btn" onClick={() => goTab(a.id)}>{a.short}</button>)}</div>
        </div>
      ) : (
        <>
          <div className="stack no-print">
            <div className="form narrowish">
              <Field label="문서 제목">
                <input className="input" value={title} maxLength={60} placeholder={DOC_TITLE} onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
            <Field label="덧붙일 요약(선택)" hint="적으면 문서의 「요약」 아래에 「덧붙인 요약(사람이 적음)」으로 실립니다. 비워 두면 앱이 센 값만 실립니다.">
              <textarea className="input" rows={3} maxLength={600} value={note} placeholder="예: 이번 주에 먼저 볼 것, 팀에 전할 말" data-doc-note-input onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="card__head">
              <h4>실을 결과 고르기 ({list.length} / {st.archive.length})</h4>
              <div className="row">
                <button type="button" className="btn btn--sm" onClick={() => setPicked(defaultPick(st.archive))}>에이전트마다 최근 것만</button>
                <button type="button" className="btn btn--sm" onClick={() => setPicked(st.archive.map((x) => x.id))}>모두 고르기</button>
                <button type="button" className="btn btn--sm" onClick={() => setPicked([])}>모두 풀기</button>
              </div>
            </div>
            <ul className="plainlist docpick">
              {st.archive.map((x) => (
                <li key={x.id}>
                  <label className="checkline">
                    <input type="checkbox" checked={picked.includes(x.id)} onChange={() => toggle(x.id)} />
                    <span>
                      <Badge tone={tone(x.agent)}>{agentName(x.agent)}</Badge> <b>{x.at}</b>{x.by ? ` · ${x.by}` : ''} · {x.cond || '조건 적지 않음'}
                      <span className="stampline hint">사람 확인: {humanText(x)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="row" data-doc-count>
              <Badge tone="blue">실은 결과 {rep.parts.length}건</Badge>
              <Badge tone="ok">출처 {rep.sources.length}개</Badge>
              <Badge tone={rep.parts.some((p) => !p.checked) ? 'warn' : 'mute'}>사람 확인 기록 없는 결과 {rep.parts.filter((p) => !p.checked).length}건</Badge>
              <Badge tone={rep.unsure.length ? 'warn' : 'mute'}>확인하지 못한 항목 {rep.unsure.length}개</Badge>
            </div>
            <div className="row">
              <button type="button" className="btn btn--pri" disabled={!list.length} onClick={() => download(`crm-agent-share-${day}.md`, reportMarkdown(rep), 'text/markdown;charset=utf-8')}>MD 받기</button>
              <button type="button" className="btn btn--pri" disabled={!list.length} onClick={() => download(`crm-agent-share-${day}.html`, reportHtml(rep), 'text/html;charset=utf-8')}>HTML 받기</button>
              <button type="button" className="btn" disabled={!list.length} onClick={print}>인쇄(PDF 저장)</button>
            </div>
            <p className="hint">MD 는 문서 도구 · 메신저에 붙여 넣기 좋고, HTML 은 브라우저에서 바로 열립니다. 「인쇄(PDF 저장)」을 누르면 아래 문서만 인쇄 창에 나옵니다 — 인쇄 창에서 PDF 로 저장하는 대상을 고르면 PDF 파일이 됩니다(대상 이름은 브라우저마다 다릅니다). 고객 정보나 회사 내부 자료가 결과에 들어 있지 않은지 보내기 전에 읽어 봐 주세요.</p>
          </div>
          {list.length > 0 ? <DocView r={rep} /> : <p className="hint no-print">실을 결과를 하나 이상 골라 주세요.</p>}
        </>
      )}
    </section>
  );
}

function ShareFile({ onChanged }: { onChanged: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const [inc, setInc] = useState<{ bundle: Bundle; merge: Merge; name: string } | null>(null);
  const [done, setDone] = useState('');

  const read = (f: File) => {
    const r = new FileReader();
    r.onload = () => {
      const p = parseBundle(String(r.result ?? ''), DEFAULTS);
      setDone('');
      if (!p.ok) { setErr(p.why); setInc(null); return; }
      setErr('');
      setInc({ bundle: p.bundle, merge: mergeBundle(readState(), p.bundle), name: f.name });
    };
    r.onerror = () => { setErr('파일을 읽지 못했습니다.'); setInc(null); };
    r.readAsText(f);
  };
  const apply = () => {
    if (!inc) return;
    const m = mergeBundle(readState(), inc.bundle);       // 미리 본 뒤에 내 자료가 바뀌었을 수 있으니 다시 합친다
    writeState(m.next);
    setDone(`합쳤습니다 — 바뀐 항목 ${m.changes.filter((c) => c.take).length}개, 보관함에 더해진 결과 ${m.added.length}건.`);
    setInc(null);
    if (file.current) file.current.value = '';
    onChanged();
    pushSoon();
  };

  return (
    <section className="card" id="sharefile">
      <div className="card__head"><h3>팀 공유 파일 받기 / 가져오기</h3><span className="hint">회사 조건 · 설정 · 조사 조건 · 보관함을 한 파일로</span></div>
      <p className="hint">문서가 아니라 <b>설정과 보관함까지</b> 팀원의 이 앱에 그대로 옮기고 싶을 때 씁니다. 가져올 때는 덮어쓰지 않고 합칩니다 — 같은 항목은 더 나중에 고친 쪽이 남고, 보관함은 서로 없는 결과만 더합니다. 연결 정보와 로그인은 파일에 들어가지 않습니다.</p>
      <div className="row">
        <button type="button" className="btn btn--pri" onClick={() => download(`crm-agent-team-${today()}.json`, JSON.stringify(toBundle(readState(), getMe()), null, 2), 'application/json;charset=utf-8')}>팀 공유 파일 받기</button>
        <label className="btn filebtn">
          팀 공유 파일 가져오기
          <input ref={file} type="file" accept=".json,application/json" aria-label="팀 공유 파일 고르기" onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); }} />
        </label>
      </div>
      {err && <Notice tone="bad">{err}</Notice>}
      {done && <Notice tone="ok">{done}</Notice>}
      {inc && (
        <div className="stack">
          <h4>합치기 전에 보기 — {inc.name}</h4>
          <p className="hint">만든 사람: {inc.bundle.by || '(이름 없음)'} · 만든 때: {when(inc.bundle.exportedAt) || '(모름)'} · 보관 결과 {inc.bundle.archive.length}건</p>
          <MergePreview merge={inc.merge} />
          <div className="row">
            <button type="button" className="btn btn--pri" onClick={apply}>합치기</button>
            <button type="button" className="btn" onClick={() => { setInc(null); if (file.current) file.current.value = ''; }}>그만두기</button>
          </div>
          <p className="hint">내 보관함에서 지운 결과가 가져온 파일에 남아 있으면 다시 들어옵니다. 합친 뒤에는 되돌릴 수 없으니, 걱정되면 먼저 「팀 공유 파일 받기」로 지금 자료를 받아 두세요.</p>
        </div>
      )}
    </section>
  );
}

function Members({ owner, me }: { owner: boolean; me: string }) {
  const [list, setList] = useState<Member[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'owner'>('member');
  const reload = () => { void listMembers().then(setList); };
  useEffect(reload, []);
  const okMail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  return (
    <div className="stack" id="members">
      <div className="card__head"><h4>팀원</h4><button type="button" className="btn btn--sm" onClick={reload}>목록 새로 읽기</button></div>
      {list == null ? <p className="hint">팀원 목록을 읽지 못했습니다.</p> : (
        <div className="tablewrap">
          <table className="tbl">
            <thead><tr><th>이메일</th><th className="c">역할</th><th className="c">더한 날</th>{owner && <th className="c">빼기</th>}</tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.email}>
                  <td>{m.email}{m.email === me && <> <Badge tone="blue">나</Badge></>}</td>
                  <td className="c">{m.role === 'owner' ? '관리자(owner)' : '팀원(member)'}</td>
                  <td className="c">{when(m.added_at).slice(0, 10)}</td>
                  {owner && <td className="c">{m.email === me ? <span className="hint">자기 자신은 뺄 수 없습니다</span> : <ConfirmButton label="빼기" className="btn btn--sm btn--danger" onConfirm={() => { void removeMember(m.email).then(reload); }} />}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {owner ? (
        <>
        <div className="form">
          <Field label="더할 팀원 이메일" hint="이 이메일로 가입 · 로그인한 사람만 자료를 봅니다">
            <input className="input" type="email" value={email} placeholder="name@company.example" onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="역할">
            <select className="input" value={role} onChange={(e) => setRole(e.target.value as 'member' | 'owner')}>
              <option value="member">팀원(member) — 자료 보기 · 고치기</option>
              <option value="owner">관리자(owner) — 팀원 더하기 · 빼기까지</option>
            </select>
          </Field>
        </div>
        {/* 4차 — 단추를 입력 칸 줄 밖으로 뺐다(설명글이 있는 칸과 없는 칸 사이에서 단추만 어긋나 보였다) */}
        <div className="row"><button type="button" className="btn btn--pri" disabled={!okMail} onClick={() => { void addMember(email, role).then((ok) => { if (ok) { setEmail(''); reload(); } }); }}>팀원 더하기</button></div>
        </>
      ) : <p className="hint">팀원을 더하거나 빼는 일은 관리자(owner)만 할 수 있습니다.</p>}
    </div>
  );
}

function CloudBox({ onChanged }: { onChanged: () => void }) {
  const st = useCloud();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [bad, setBad] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const cfg = st.connected ? getConfig() : null;

  const save = () => {
    const r = connect(url, key);
    if (!r.ok) { setBad(r.why); setKey(''); return; }      // 받지 않은 키는 칸에서도 지운다
    setBad(''); setUrl(''); setKey('');
  };
  const start = async () => {
    setPlan(null);
    const p = await previewSync();
    if (!p) return;
    if (p.incoming > 0) { setPlan(p); return; }             // 내 자료가 바뀌면 먼저 보여 준다
    if (await syncNow()) onChanged();
  };
  const apply = async () => { setPlan(null); if (await syncNow()) onChanged(); };

  return (
    <section className="card" id="cloud">
      <div className="card__head">
        <h3>팀 공유 저장</h3>
        <Badge tone={!st.connected ? 'mute' : st.error ? 'bad' : st.role ? 'ok' : 'warn'}>
          {!st.connected ? '연결 안 함 — 이 브라우저에만 저장' : !st.email ? '연결됨 · 로그인 전' : st.role ? `연결됨 · ${st.role === 'owner' ? '관리자' : '팀원'}` : '연결됨 · 팀원 확인 전'}
        </Badge>
      </div>
      <p className="hint">팀이 같은 회사 조건 · 설정 · 보관함을 보려면 <b>우리 팀의 Supabase 프로젝트</b>에 연결합니다. 프로젝트는 팀이 직접 만들고, 주소와 공개 키는 이 브라우저에만 저장됩니다. 연결하지 않으면 지금까지처럼 이 브라우저에만 저장합니다.</p>
      <p className="hint">여럿이 같은 순간에 함께 고치는 실시간 편집은 아닙니다. 값을 고치거나 보관하면 곧 자동으로 올리고, 「지금 맞추기」를 누르면 팀 쪽 변화를 내려받아 합칩니다. 같은 항목을 둘이 고쳤으면 더 나중에 고친 쪽이 남습니다.</p>

      {st.error && <Notice tone="bad"><span data-cloud-error={st.error.kind}>{st.error.text}</span></Notice>}
      {st.note && !st.error && <Notice tone="ok">{st.note}</Notice>}

      {!st.connected && (
        <div className="stack">
          <div className="form">
            <Field label="프로젝트 주소" hint="https://…supabase.co 모양">
              <input className="input" value={url} placeholder="https://(프로젝트 주소).supabase.co" autoComplete="off" onChange={(e) => setUrl(e.target.value)} />
            </Field>
            <Field label="공개 키" hint="publishable 또는 anon 키만 넣습니다">
              <input className="input" value={key} placeholder="sb_publishable_… 또는 eyJ…" autoComplete="off" spellCheck={false} onChange={(e) => setKey(e.target.value)} />
            </Field>
          </div>
          {bad && <Notice tone="bad"><span data-key-refused>{bad}</span></Notice>}
          <div className="row">
            <button type="button" className="btn btn--pri" disabled={!url.trim() || !key.trim()} onClick={save}>연결 저장</button>
            <span className="hint">secret · service_role 키는 넣지 않습니다. 그런 키는 저장을 거부합니다.</span>
          </div>
        </div>
      )}

      {st.connected && (
        <div className="stack">
          <p className="hint" data-cloud-url>연결한 프로젝트: {cfg?.url} · 공개 키 끝 4자리 {cfg?.key.slice(-4)}</p>
          {!st.email ? (
            <>
              <div className="form">
                <Field label="이메일" hint="팀원 목록에 있는 이메일"><input className="input" type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} /></Field>
                <Field label="비밀번호" hint="6자 이상"><input className="input" type="password" value={pw} autoComplete="current-password" onChange={(e) => setPw(e.target.value)} /></Field>
              </div>
              <div className="row">
                <button type="button" className="btn btn--pri" disabled={st.busy || !email.trim() || pw.length < 6} onClick={() => { void signIn(email, pw).then((ok) => { if (ok) setPw(''); }); }}>로그인</button>
                <button type="button" className="btn" disabled={st.busy || !email.trim() || pw.length < 6} onClick={() => { void signUp(email, pw); }}>가입</button>
                <ConfirmButton label="연결 끊기" className="btn" onConfirm={() => { void disconnect(); }} />
              </div>
              <p className="hint">처음이면 「가입」을 누르고, 받은 확인 메일의 링크를 누른 뒤 「로그인」합니다. 비밀번호는 이 앱이 아니라 우리 팀 Supabase 프로젝트에 맡겨집니다.</p>
            </>
          ) : (
            <>
              <div className="row">
                <span><b>{st.email}</b> 로 로그인했습니다.</span>
                <button type="button" className="btn btn--pri" disabled={st.busy || !st.role} onClick={() => { void start(); }}>{st.busy ? '맞추는 중…' : '지금 맞추기'}</button>
                <button type="button" className="btn" onClick={() => { void signOut(); }}>로그아웃</button>
                <ConfirmButton label="연결 끊기" className="btn" onConfirm={() => { void disconnect(); }} />
              </div>
              <p className="hint" data-cloud-last>
                {st.last ? `마지막으로 맞춘 때: ${when(st.last.at)} · ${st.last.by || '(이름 없음)'} · 올린 것 ${st.last.up}건 · 내려받아 바뀐 것 ${st.last.down}건` : '아직 맞춘 적이 없습니다.'}
              </p>
              {st.pending > 0 && !plan && <Notice tone="warn">팀 쪽에 내 자료와 다른 것이 {st.pending}건 있습니다. 자동 올리기는 내 자료를 바꾸지 않습니다 — 「지금 맞추기」를 눌러 확인하고 합쳐 주세요.</Notice>}
              {plan && (
                <div className="stack">
                  <h4>맞추기 전에 보기</h4>
                  <MergePreview merge={plan.merge} removed={plan.removed} />
                  <p className="hint">올릴 것 {plan.upserts.length}건. 합친 뒤에는 되돌릴 수 없으니, 걱정되면 먼저 「팀 공유 파일 받기」로 지금 자료를 받아 두세요.</p>
                  <div className="row">
                    <button type="button" className="btn btn--pri" disabled={st.busy} onClick={() => { void apply(); }}>합쳐서 맞추기</button>
                    <button type="button" className="btn" onClick={() => setPlan(null)}>그만두기</button>
                  </div>
                </div>
              )}
              {st.role && <Members owner={st.role === 'owner'} me={st.email} />}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Setup() {
  const site = `https://${SITE.domain}`;
  return (
    <section className="card guide" id="setup">
      <div className="card__head"><h3>셋팅 방법 — 팀 공유 저장을 처음 켤 때</h3><span className="hint">팀에서 한 사람(관리자)이 1~4번을 한 번만 합니다</span></div>
      <Notice tone="info">Supabase 화면의 메뉴 이름과 자리는 자주 바뀝니다. 아래 메뉴 이름은 이 안내를 쓰면서 화면으로 다시 확인하지 못했습니다(확인 필요). 이름이 다르면 「무엇을 찾는지」를 보고 찾아 주세요.</Notice>
      <ol className="steps">
        <li><span><b>프로젝트 만들기.</b> supabase.com 에 가입하고 새 프로젝트를 하나 만듭니다. 데이터베이스 비밀번호는 이 앱에 넣지 않습니다(적어서 따로 보관). 지역은 가까운 곳을 고릅니다.</span></li>
        <li>
          <span>
            <b>SQL 실행.</b> 프로젝트에서 SQL 을 직접 실행하는 화면(이름 예: SQL Editor)을 열고, 아래 SQL 전체를 붙여 넣습니다. <b>맨 아래의 [내 이메일] 을 본인 이메일로 바꾼 뒤</b> 실행합니다. 바꾸지 않으면 멈추고, 고쳐서 전체를 다시 실행하면 됩니다(여러 번 실행해도 자료는 지워지지 않습니다).
            <span className="row setup__sql">
              <CopyButton text={schemaSql} label="SQL 복사" className="btn btn--pri" />
              <span className="hint">표 2개(ahp04_members · ahp04_items)와 접근 규칙을 만듭니다. 이름이 ahp04_ 로 시작하지 않는 것은 만들거나 고치지 않습니다.</span>
            </span>
            <details className="sqlview">
              <summary>SQL 내용 보기</summary>
              <pre className="pre savedtext">{schemaSql}</pre>
            </details>
          </span>
        </li>
        <li><span><b>관리자 · 팀원 등록.</b> 2번에서 넣은 이메일이 첫 관리자(owner)가 됩니다. 팀원은 5번까지 마친 뒤 이 화면의 「팀원」 표에서 관리자가 이메일을 더하고 뺍니다. 목록에 없는 이메일은 가입해도 아무것도 보지 못합니다.</span></li>
        <li><span><b>주소와 공개 키 복사.</b> 프로젝트 설정에서 API 연결 정보를 보여 주는 화면(이름 예: Project Settings → API, 또는 Connect)을 찾아 <b>프로젝트 주소</b>(https://…supabase.co)와 <b>공개 키</b>(publishable 또는 anon)를 복사합니다. <b>secret · service_role 키는 복사하지 않습니다</b> — 그 키는 모든 규칙을 건너뛰므로 어떤 화면에도 붙여 넣지 않습니다.</span></li>
        <li><span><b>앱에 붙여 넣고 가입 · 로그인.</b> 위 「팀 공유 저장」에 주소와 공개 키를 넣고 「연결 저장」을 누른 다음, 2번에서 넣은 이메일로 「가입」합니다. 확인 메일의 링크를 누른 뒤 「로그인」하고 「지금 맞추기」를 누르면 지금 이 브라우저의 자료가 팀 저장에 올라갑니다.</span></li>
        <li><span><b>확인 메일이 돌아올 주소.</b> 로그인(Authentication) 설정에서 주소를 정하는 화면(이름 예: URL Configuration)을 찾아, 사이트 주소(Site URL)와 돌아올 주소 목록(Redirect URLs)에 이 앱의 주소 <code>{site}</code> 를 넣습니다. 넣지 않으면 확인 메일의 링크가 다른 곳으로 갑니다(그래도 이메일 확인은 끝나므로, 이 화면으로 돌아와 「로그인」하면 됩니다). 이메일 확인(Confirm email)은 끄지 않습니다 — 끄면 남이 팀원 이메일로 먼저 가입할 수 있습니다.</span></li>
        <li><span><b>팀원에게 전달.</b> 팀원에게 <b>프로젝트 주소와 공개 키</b>를 알려 주고, 「팀원」 표에 그 사람의 이메일을 더합니다. 팀원은 자기 브라우저에서 5번만 하면 됩니다(1~4번은 하지 않습니다).</span></li>
      </ol>
      <ul>
        <li>공개 키는 이름 그대로 공개돼도 되는 키입니다. 자료를 지키는 것은 2번의 접근 규칙(로그인 + 팀원 목록)입니다.</li>
        <li>무료 프로젝트는 한동안 쓰지 않으면 멈출 수 있습니다(기간 · 조건은 확인 필요). 멈추면 「프로젝트에 닿지 못했습니다」가 뜨고, Supabase 화면에서 다시 켜면 됩니다. 그동안에도 이 브라우저의 자료는 그대로 쓸 수 있습니다.</li>
        <li>확인 메일은 Supabase 가 대신 보내 주는데, 무료 프로젝트는 한 시간에 보낼 수 있는 수가 적습니다(수는 확인 필요). 팀원 가입이 한꺼번에 몰려 메일이 오지 않으면 시간을 두고 다시 가입하거나, 관리자가 Supabase 의 로그인(Authentication) 사용자 목록에서 팀원을 직접 더합니다(이름 예: Add user — 이메일 확인까지 끝난 상태로 만들기).</li>
        <li>고친 때는 각자 PC 의 시계로 적습니다. 시계가 크게 틀린 PC 가 있으면 「더 나중에 고친 쪽」이 어긋날 수 있습니다.</li>
        <li>고객 정보나 회사 내부 자료는 여기에도 올리지 않습니다.</li>
      </ul>
    </section>
  );
}

export default function TeamPage() {
  const [me, setMe] = useStore<string>('me', '');
  const [rev, setRev] = useState(0);
  const cloud = useCloud();
  // 「선택 — 팀이 함께 쓰는 저장」은 접어 둔다. 이미 연결해 쓰는 팀은 펼쳐서 보여 준다.
  const [open, setOpen] = useState(cloud.connected);
  useEffect(() => { if (cloud.connected) setOpen(true); }, [cloud.connected]);
  const s = readState();
  const stamped = Object.values(s.stamps).filter((x) => x.by).length;

  return (
    <>
      <PageHead title="팀 공유" lead="조사 결과를 문서로 만들어 팀에 공유합니다. 설정과 보관함까지 옮기려면 그 아래 「팀 공유 파일 받기 / 가져오기」를 씁니다." />

      <ShareDoc key={'doc' + rev} me={me.trim()} />

      <section className="card no-print" key={'me' + rev}>
        <div className="card__head"><h3>내 이름</h3><span className="hint">문서의 「만든 사람」과, 누가 언제 고쳤는지 남길 때 씁니다</span></div>
        <div className="form narrowish">
          <Field label="내 이름" hint="값을 고치거나 결과를 보관할 때 이 이름이 함께 적힙니다. 실명 대신 팀에서 부르는 이름이면 됩니다.">
            <input className="input" value={me} maxLength={20} placeholder="예: 기획 김" onChange={(e) => setMe(e.target.value)} />
          </Field>
        </div>
        <p className="hint" data-stamps>지금 이 브라우저에는 고친 기록이 {Object.keys(s.stamps).length}개 항목에 있고(이름이 적힌 것 {stamped}개), 보관한 결과는 {s.archive.length}건입니다.</p>
      </section>

      <ShareFile onChanged={() => setRev((n) => n + 1)} />

      <details className="optional no-print" id="teamstore" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>
          <span className="optional__title">선택 — 팀이 함께 쓰는 저장</span>
          <span className="hint">문서나 파일을 주고받지 않고, 팀이 같은 저장소를 보게 하려는 경우에만 씁니다. 쓰지 않아도 위 두 가지로 공유할 수 있습니다.</span>
        </summary>
        <div className="optional__body">
          <CloudBox onChanged={() => setRev((n) => n + 1)} />
          <Setup />
        </div>
      </details>
    </>
  );
}
