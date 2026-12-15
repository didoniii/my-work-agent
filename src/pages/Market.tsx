import { useMemo, useState } from 'react';
import { today } from '../lib/io';
import { useStore } from '../lib/store';
import { Badge, Field, Notice, PageHead, PromptBox, Stat } from '../shell/ui';
import { Bench } from '../components/Bench';
import { Chips, goTab } from '../components/inputs';
import { touch } from '../components/local';
import { useAgent } from '../components/useAgent';
import { DEFAULT_MARKET, sampleMarket } from '../data/sample';
import { activeChecks, HUMAN_CHECKS, marketChecks } from '../domain/checks';
import { NO_SOURCE, parseMarket } from '../domain/parse';
import { marketPrompt } from '../domain/prompts';
import { MARKET_MAX, MARKET_MIN, MARKET_PERIODS, MARKET_VIEWS, OPEN_DAYS, type MarketInput, type Saved } from '../domain/types';
import { openFrom, openedOk } from '../domain/dates';
import { diffCount, diffMarket, marketRuns, weekStatus } from '../domain/weekly';

const KIND_TONE = { '새로 생김': 'ok', 사라짐: 'mute', 바뀜: 'warn', 같음: 'blue' } as const;

/** 주간 점검 — 이번 주에 점검했는지, 지난 점검과 무엇이 달라졌는지(보관함의 시장조사 결과끼리 비교) */
function Weekly({ archive, day }: { archive: Saved[]; day: string }) {
  const runs = marketRuns(archive);
  const st = weekStatus(archive, day);
  const [a, setA] = useState('');   // 앞(기준)
  const [b, setB] = useState('');   // 뒤(비교)
  const after = runs.find((r) => r.id === b) ?? runs[0] ?? null;
  const before = runs.find((r) => r.id === a) ?? runs.find((r) => r.id !== after?.id) ?? null;
  const rows = before && after ? diffMarket(before.text, after.text) : [];
  const n = diffCount(rows);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.filter((r) => r.kind !== '같음');

  return (
    <section className="card" id="weekly">
      <div className="card__head">
        <h3>주간 점검</h3>
        <Badge tone={st.done ? 'ok' : 'warn'}>{st.done ? '이번 주 점검함' : '이번 주 점검 전'}</Badge>
      </div>
      <div className="stats">
        <Stat label="이번 주" value={`${st.from.slice(5)} ~ ${st.to.slice(5)}`} sub="월요일에 시작합니다" />
        <Stat label="마지막 점검" value={st.last ? st.last.at.slice(0, 10) : '없음'} sub={st.daysAgo == null ? '보관한 시장조사 결과가 없습니다' : st.daysAgo === 0 ? '오늘' : `${st.daysAgo}일 전`} tone={st.daysAgo != null && st.daysAgo > 7 ? 'warn' : undefined} />
        <Stat label="쌓인 점검" value={`${st.count}회`} sub={`${st.weeks}주에 걸쳐`} />
      </div>
      {!st.done && <p className="hint">아래 순서대로 조사하고 「보관함에 저장」까지 마치면 이번 주 점검이 끝난 것으로 표시됩니다.</p>}
      {runs.length < 2 ? (
        <p className="hint">보관한 시장조사 결과가 두 번 이상 쌓이면, 지난 점검과 달라진 점을 여기에 나란히 보여 줍니다.</p>
      ) : (
        <>
          <div className="form">
            <Field label="앞 점검(기준)">
              <select className="input" value={before?.id ?? ''} onChange={(e) => setA(e.target.value)}>
                {runs.filter((r) => r.id !== after?.id).map((r) => <option key={r.id} value={r.id}>{r.at}{r.by ? ` · ${r.by}` : ''}</option>)}
              </select>
            </Field>
            <Field label="뒤 점검(비교)">
              <select className="input" value={after?.id ?? ''} onChange={(e) => { setB(e.target.value); if (e.target.value === before?.id) setA(''); }}>
                {runs.map((r) => <option key={r.id} value={r.id}>{r.at}{r.by ? ` · ${r.by}` : ''}</option>)}
              </select>
            </Field>
          </div>
          <div className="row" data-weekly-count>
            <Badge tone="ok">새로 생김 {n.added}</Badge><Badge tone="warn">바뀜 {n.changed}</Badge><Badge tone="mute">사라짐 {n.gone}</Badge><Badge tone="blue">같음 {n.same}</Badge>
            <label className="checkline"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>같은 줄도 보기</span></label>
          </div>
          {shown.length === 0 ? (
            <p className="hint">{rows.length ? '달라진 것이 없습니다.' : '두 결과의 표를 읽지 못했습니다.'}</p>
          ) : (
            <div className="tablewrap">
              <table className="tbl weekly">
                <thead><tr><th>경쟁사</th><th className="l">관점</th><th className="c">달라진 점</th><th className="l">앞 점검 ({before?.at.slice(0, 10)})</th><th className="l">뒤 점검 ({after?.at.slice(0, 10)})</th></tr></thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr key={i}>
                      <td>{r.name}</td>
                      <td className="l">{r.view}</td>
                      <td className="c"><Badge tone={KIND_TONE[r.kind]}>{r.kind}</Badge></td>
                      <td className="l wrapcell">{r.before || '—'}</td>
                      <td className="l wrapcell">{r.after || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint">경쟁사와 관점이 같은 줄끼리 맞대어 글이 달라졌는지 본 것입니다. 뜻이 같은데 표현만 다른 줄도 「바뀜」으로 나오므로 사람이 읽고 판단합니다.</p>
        </>
      )}
    </section>
  );
}

export default function MarketPage() {
  const { company, harness, archive, prev, saveResult, off } = useAgent('market');
  const [inp, setInp] = useStore<MarketInput>('market_in', DEFAULT_MARKET);
  const up = (p: Partial<MarketInput>) => { setInp((v) => ({ ...v, ...p })); touch(['in.market']); };
  const day = today();

  const named = company.competitors.filter((c) => c.name.trim());
  const picked = named.filter((c) => inp.picked.includes(c.id));
  const names = picked.map((c) => c.name.trim());
  const usePrev = inp.usePrev && !!prev;
  const prompt = marketPrompt(company, inp, harness, day, usePrev ? prev : null);
  // 5차(요청자 답): 확인일도 최근 N일 안 — 「Harness 설정」의 「열어 본 날 · 확인일」 범위를 함께 쓴다
  const openDays = harness.openDays ?? OPEN_DAYS;
  const sig = JSON.stringify([names, inp.period, inp.views, usePrev, off, day, openDays]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => activeChecks(marketChecks({ names, views: inp.views, usePrev, today: day, openDays }), off), [sig]);
  const cond = `${names.join(', ')} · ${inp.period} · ${inp.views.join('/')}`;
  const outOfRange = names.length > 0 && (names.length < MARKET_MIN || names.length > MARKET_MAX);
  const countOn = !off.includes('m_count');

  return (
    <>
      <PageHead title="시장조사" lead="경쟁사의 기능 · 가격 · AI 전략 · 고객 사례 · 최근 출시 · 연동 대상이 어떻게 바뀌었는지 주 1회 조사해 시사점까지 보고하는 에이전트입니다." />

      <Weekly archive={archive} day={day} />

      <section className="card">
        <div className="card__head"><h3>1. 조사 조건</h3><button type="button" className="btn btn--sm" onClick={() => goTab('company')}>경쟁사 목록 고치기</button></div>
        <Field label={`조사할 경쟁사 (${names.length}곳 고름 · 기준 ${MARKET_MIN}~${MARKET_MAX}곳)`}>
          {named.length ? <Chips label="조사할 경쟁사" options={named.map((c) => ({ id: c.id, label: c.name }))} value={inp.picked} onChange={(v) => up({ picked: v })} /> : <span className="hint">「회사 조건」에 경쟁사를 먼저 적어 주세요.</span>}
        </Field>
        {outOfRange && (
          <Notice tone="warn">
            지금 {names.length}곳을 골랐습니다. 한 번에 {MARKET_MIN}~{MARKET_MAX}곳을 보는 것이 기준이라{countOn ? ' 이대로 조사하면 검증의 「조사한 경쟁사 수」 기준에서 「다시」가 뜹니다.' : ' 검증 기준은 꺼 둔 상태입니다.'} 「회사 조건」에서 경쟁사를 더하거나 줄여 주세요. 기준을 끄려면 「Harness 설정」의 검증에서 끕니다.
          </Notice>
        )}
        <div className="form">
          <Field label="기간" hint="주 1회 점검이면 「최근 1주」">
            <select className="input" value={inp.period} onChange={(e) => up({ period: e.target.value })}>
              {MARKET_PERIODS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </Field>
          <Field label={`관점 (${inp.views.length} / ${MARKET_VIEWS.length})`}>
            <Chips label="관점" options={MARKET_VIEWS.map((v) => ({ id: v, label: v }))} value={inp.views} onChange={(v) => up({ views: MARKET_VIEWS.filter((x) => v.includes(x)) })} />
          </Field>
        </div>
        <label className="checkline">
          <input type="checkbox" checked={inp.usePrev} disabled={!prev} onChange={(e) => up({ usePrev: e.target.checked })} />
          <span>지난 결과를 맥락으로 넣기 {prev ? `(${prev.at} 보관분)` : '(보관한 결과가 아직 없습니다)'}</span>
        </label>
      </section>

      {prompt ? (
        <PromptBox title="2. 지시문" text={prompt} rows={16} note={harness.web !== false
          ? '복사해서 팀에서 쓰는, 웹 검색이 되는 AI 에 붙여 넣습니다. 「Harness 설정」의 「AI 가 웹을 직접 열어 봅니다」가 켜져 있어, 줄마다 직접 열어 본 페이지의 주소와 열어 본 날짜를 적게 합니다. 규칙 · 권한도 「Harness 설정」에서 바꿉니다.'
          : '복사해서 웹 검색이 되는 AI 에 붙여 넣습니다. 「AI 챗봇 열기」로 연 도구가 웹 검색 · 페이지 열람을 하지 못하면, 이 조사는 검색이 되는 AI 에서 실행해 주세요. 규칙 · 권한은 「Harness 설정」에서 바꿉니다.'} />
      ) : (
        <Notice tone="warn">경쟁사와 관점을 하나 이상 골라야 지시문이 만들어집니다.</Notice>
      )}

      <h3>3. 실행 결과</h3>
      <Bench
        agent="market"
        checks={checks}
        max={harness.maxRetry}
        sig={sig}
        human={HUMAN_CHECKS.market}
        noSource={(t) => parseMarket(t).filter((r) => !r.url && r.unsure).length}
        samples={{ ok: () => sampleMarket(names.length ? names : ['가상 B사'], inp.views, day, true), bad: () => sampleMarket(names.length ? names : ['가상 B사'], inp.views, day, false) }}
        onSave={(t, human) => saveResult(t, cond, human)}
        view={(t) => {
          const rows = parseMarket(t);
          if (!rows.length) return <p className="hint">표를 읽지 못했습니다. 보관하면 원문 그대로 저장됩니다.</p>;
          const stale = rows.filter((r) => r.date != null && !openedOk(r.date, day, openDays)).length;
          return (
            <>
              {stale > 0 && <Notice tone="bad"><span data-market-stale>확인일이 최근 {openDays}일({openFrom(day, openDays)} ~ {day})을 벗어난 줄이 {stale}개 있습니다. 다시 열어 보게 시켜 주세요.</span></Notice>}
              <div className="row">
                {names.map((n) => {
                  const k = rows.filter((r) => r.name.replace(/\s/g, '') === n.replace(/\s/g, '')).length;
                  return <Badge key={n} tone={k ? 'blue' : 'bad'}>{n} {k}줄</Badge>;
                })}
              </div>
              <div className="tablewrap">
                <table className="tbl">
                  <thead><tr><th>경쟁사</th><th className="l">관점</th><th className="l">바뀐 것</th><th className="l">근거</th><th className="c">확인일</th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.name}</td>
                        <td className="l">{r.view}</td>
                        <td className="l wrapcell">{r.change}</td>
                        <td className="l">{r.url ? <a href={r.url} target="_blank" rel="noreferrer">열기</a> : <Badge tone={r.unsure ? 'warn' : 'bad'}>{r.unsure ? NO_SOURCE : '주소 없음'}</Badge>}</td>
                        <td className="c">{r.date ? (openedOk(r.date, day, openDays) ? r.date : <Badge tone="bad">{r.date}</Badge>) : <Badge tone="bad">적지 않음</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      />
    </>
  );
}
