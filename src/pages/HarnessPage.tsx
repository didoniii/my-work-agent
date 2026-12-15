import { uid, useStore } from '../lib/store';
import { Badge, ConfirmButton, Field, Notice, PageHead } from '../shell/ui';
import { LinesEditor } from '../components/inputs';
import { touch } from '../components/local';
import { DEFAULT_HARNESS, MARK_V1, MARK_V2 } from '../data/sample';
import { CHECK_META } from '../domain/checks';
import { openFrom } from '../domain/dates';
import { today } from '../lib/io';
import { AGENTS, OPEN_DAYS, OPEN_DAYS_MAX, OPEN_DAYS_MIN, type AgentId, type Harness, type Level } from '../domain/types';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'AUTO', label: 'AUTO — 혼자 해도 됨' },
  { id: 'ASK', label: 'ASK — 먼저 물어봄' },
  { id: 'DENY', label: 'DENY — 하지 않음' },
];

export default function HarnessPage() {
  const [h, setH] = useStore<Harness>('harness', DEFAULT_HARNESS);
  const up = (p: Partial<Harness>) => { setH((v) => ({ ...v, ...p })); touch(Object.keys(p).map((k) => 'harness.' + k)); };
  const toggle = (a: AgentId, id: string) => {
    const cur = h.off[a] ?? [];
    up({ off: { ...h.off, [a]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } });
  };
  const offCount = AGENTS.reduce((n, a) => n + (h.off[a.id]?.length ?? 0), 0);
  const web = h.web !== false;
  const openDays = h.openDays ?? OPEN_DAYS;
  const day = today();

  return (
    <>
      <PageHead
        title="Harness 설정"
        lead="세 에이전트가 함께 지키는 규칙 · 권한 · 검증 기준입니다. 여기서 바꾼 값은 바로 지시문과 검증에 반영됩니다."
        right={<ConfirmButton label="처음 값으로 되돌리기" className="btn" onConfirm={() => { setH(DEFAULT_HARNESS); touch(Object.keys(DEFAULT_HARNESS).map((k) => 'harness.' + k)); }} />}
      />

      {h.mark.includes(MARK_V1) && (
        <Notice tone="info">
          「추정 표시」에 예전 문장이 남아 있습니다. 조사 지시문은 이제 찾지 못한 항목을 「확인 불가」로 적게 합니다. 문장을 맞추려면 눌러 주세요(다른 규칙은 그대로 둡니다).
          <span className="row"><button type="button" className="btn btn--sm" onClick={() => up({ mark: h.mark.map((x) => (x === MARK_V1 ? MARK_V2 : x)) })}>이 문장만 새 문장으로 바꾸기</button></span>
        </Notice>
      )}

      <section className="card" id="webmode">
        <div className="card__head"><h3>조사 방식</h3><Badge tone={web ? 'ok' : 'mute'}>{web ? '켬 — AI 가 웹을 직접 엽니다' : '끔 — 웹을 볼 수 없으면 먼저 알립니다'}</Badge></div>
        <label className="checkline">
          <input type="checkbox" checked={web} onChange={(e) => up({ web: e.target.checked })} />
          <span><b>AI 가 웹을 직접 열어 봅니다</b></span>
        </label>
        <p className="hint">
          {web
            ? '켜 두면 「시장조사」 · 「정부지원사업 조사」 지시문이 표의 줄마다 직접 열어 본 페이지의 주소와 열어 본 날짜를 적게 합니다. 「정부지원사업 조사」 표에는 「열어 본 날」 칸이 생기고, 검증이 그 칸을 확인합니다.'
            : '꺼 두면 두 조사 지시문이 「검색 · 열람을 할 수 없는 상태라면 조사를 시작하지 말고 먼저 알려 달라」고 합니다. 「열어 본 날」 칸은 요구하지 않습니다.'}
        </p>
        <div className="form narrow" id="opendays">
          <Field label="「열어 본 날」 · 「확인일」을 받는 범위(일)" hint={`정부지원사업 조사의 「열어 본 날」(웹을 직접 열 때)과 시장조사의 「확인일」이 조사하는 날부터 최근 ${openDays}일 안(오늘이면 ${openFrom(day, openDays)} ~ ${day})이어야 검증을 통과합니다. 그보다 오래됐거나 오늘보다 뒤인 날짜는 다시 열어 보게 시킵니다. 처음 값은 ${OPEN_DAYS}일입니다 (${OPEN_DAYS_MIN}~${OPEN_DAYS_MAX}일).`}>
            <input className="input input--num" type="number" min={OPEN_DAYS_MIN} max={OPEN_DAYS_MAX} value={openDays} data-open-days onChange={(e) => up({ openDays: Math.max(OPEN_DAYS_MIN, Math.min(OPEN_DAYS_MAX, Math.round(Number(e.target.value) || OPEN_DAYS))) })} />
          </Field>
        </div>
        <p className="hint">켜 두어도 보관하기 전에 사람이 출처를 열어 보는 확인은 그대로 합니다. AI 가 열어 봤다고 적은 것과 사람이 직접 확인한 것은 다릅니다.</p>
      </section>

      <section className="card">
        <div className="card__head"><h3>공통 규칙</h3><span className="hint">한 줄에 규칙 하나 — 지시문의 [규칙]에 들어갑니다</span></div>
        <div className="grid grid--3">
          <Field label="금지"><LinesEditor label="금지 규칙" items={h.ban} rows={7} onChange={(v) => up({ ban: v })} /></Field>
          <Field label="추정 표시"><LinesEditor label="추정 표시 규칙" items={h.mark} rows={7} onChange={(v) => up({ mark: v })} /></Field>
          <Field label="출처"><LinesEditor label="출처 규칙" items={h.source} rows={7} onChange={(v) => up({ source: v })} /></Field>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <h3>권한 표</h3>
          <button type="button" className="btn" onClick={() => up({ permissions: [...h.permissions, { id: uid(), action: '', level: 'ASK' }] })}>행동 추가</button>
        </div>
        <p className="hint">지시문의 [권한]에 들어갑니다. ASK 인 일은 에이전트가 멈추고 먼저 묻습니다.</p>
        <div className="tablewrap">
          <table className="tbl">
            <thead><tr><th>행동</th><th className="l">수준</th><th className="c">지우기</th></tr></thead>
            <tbody>
              {h.permissions.map((p, i) => (
                <tr key={p.id}>
                  <td><input className="input permin" value={p.action} placeholder="예: 견적 금액 정하기" aria-label={`행동 ${i + 1}`} onChange={(e) => up({ permissions: h.permissions.map((x) => (x.id === p.id ? { ...x, action: e.target.value } : x)) })} /></td>
                  <td className="l">
                    <select className="input input--auto" value={p.level} aria-label={`행동 ${i + 1} 수준`} onChange={(e) => up({ permissions: h.permissions.map((x) => (x.id === p.id ? { ...x, level: e.target.value as Level } : x)) })}>
                      {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                    </select>
                  </td>
                  <td className="c"><button type="button" className="btn btn--sm btn--danger" aria-label={`행동 ${i + 1} 지우기`} onClick={() => up({ permissions: h.permissions.filter((x) => x.id !== p.id) })}>지우기</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card__head"><h3>검증</h3></div>
        <div className="form narrow">
          <Field label="다시 쓰기 횟수" hint="이 횟수를 넘기면 사람이 직접 고칩니다 (0~5회)">
            <input className="input input--num" type="number" min={0} max={5} value={h.maxRetry} onChange={(e) => up({ maxRetry: Math.max(0, Math.min(5, Math.round(Number(e.target.value) || 0))) })} />
          </Field>
        </div>
        {offCount > 0 && <Notice tone="warn">꺼 둔 검증 기준이 {offCount}개 있습니다. 끈 기준은 결과를 확인하지 않습니다.</Notice>}
        <div className="grid grid--3">
          {AGENTS.map((a) => (
            <div className="stack" key={a.id}>
              <h4>{a.short}</h4>
              {CHECK_META[a.id].map((c) => (
                <label className="checkline" key={c.id}>
                  <input type="checkbox" checked={!(h.off[a.id] ?? []).includes(c.id)} onChange={() => toggle(a.id, c.id)} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
