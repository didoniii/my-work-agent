import { useMemo } from 'react';
import { today } from '../lib/io';
import { useStore } from '../lib/store';
import { Badge, Field, Notice, PageHead, PromptBox } from '../shell/ui';
import { Bench } from '../components/Bench';
import { ListEditor, goTab } from '../components/inputs';
import { touch } from '../components/local';
import { useAgent } from '../components/useAgent';
import { DEFAULT_GRANT, OFFICIAL_SITES, sampleGrant } from '../data/sample';
import { activeChecks, certConflicts, grantChecks, HUMAN_CHECKS, noBonus, type Own } from '../domain/checks';
import { openFrom, openedOk } from '../domain/dates';
import { isNoSource, NO_POINTS, parseGrants, VAGUE_CERT } from '../domain/parse';
import { grantPrompt } from '../domain/prompts';
import { CERTS, GRANT_MIN_DAYS, LAB_LABEL, NEAR_DAYS, NEED_LABEL, OPEN_DAYS, type GrantInput } from '../domain/types';

export default function GrantPage() {
  const { company, harness, prev, saveResult, off } = useAgent('grant');
  const [inp, setInp] = useStore<GrantInput>('grant_in', DEFAULT_GRANT);
  const up = (p: Partial<GrantInput>) => { setInp((v) => ({ ...v, ...p })); touch(['in.grant']); };
  const day = today();

  const usePrev = inp.usePrev && !!prev;
  const prompt = grantPrompt(company, inp, harness, day, usePrev ? prev : null);
  const web = harness.web !== false;
  const own: Own = { lab: company.lab, inno: company.inno ?? '', main: company.main ?? '', venture: company.venture ?? '' };
  const openDays = harness.openDays ?? OPEN_DAYS;
  const sig = JSON.stringify([day, inp.minDays, own, web, openDays, usePrev, off]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => activeChecks(grantChecks({ today: day, minDays: inp.minDays, ...own, web, openDays, usePrev }), off), [sig]);
  const unset = [...(own.lab === '' ? ['기업부설연구소'] : []), ...CERTS.filter((x) => own[x.id] === '').map((x) => x.name)];
  const cond = `${inp.keywords.join(', ')} · ${inp.region.trim() || '전국'} · 마감까지 ${inp.minDays}일 이상`;
  const noCond = !company.headcount.trim() && !company.years.trim() && !company.region.trim() && !company.revenue.trim();

  return (
    <>
      <PageHead title="정부지원사업 조사" lead="지원할 수 있는 정부지원사업 · R&D 과제 · 공공 입찰 공고를 찾아 자격과 마감일을 정리하는 에이전트입니다. 신청 여부는 사람이 정합니다." />

      <section className="card">
        <div className="card__head"><h3>1. 조사 조건</h3><button type="button" className="btn btn--sm" onClick={() => goTab('company')}>우리 회사 조건 고치기</button></div>
        {noCond && <Notice tone="info">「회사 조건」에 직원 수 · 업력 · 소재지 · 매출 구간이 비어 있습니다. 비워 두면 맞는지 판단이 모두 「확인 필요」로 나옵니다.</Notice>}
        <p className="hint" data-lab>자격 판단에 쓰는 우리 회사 조건: 직원 수 {company.headcount.trim() || '—'} · 업력 {company.years.trim() || '—'} · 소재지 {company.region.trim() || '—'} · 매출 구간 {company.revenue.trim() || '—'} · 기업부설연구소 {LAB_LABEL[own.lab]} · {CERTS.map((x) => `${x.name} ${LAB_LABEL[own[x.id]]}`).join(' · ')}</p>
        {unset.length > 0 && <Notice tone="info"><span data-unset>보유 여부를 고르지 않은 것: {unset.join(' · ')}. 이것이 「필수」로 걸린 공고는 판단이 「확인 필요」로 나옵니다. 「회사 조건」에서 고를 수 있습니다.</span></Notice>}
        <Field label="분야 낱말" hint="공고 제목 · 내용에서 찾을 낱말">
          <ListEditor label="분야 낱말" items={inp.keywords} placeholder="예: AI, 데이터 (쉼표로 여러 개)" onChange={(v) => up({ keywords: v })} />
        </Field>
        <div className="form">
          <Field label="지역" hint="비워 두면 전국">
            <input className="input" value={inp.region} placeholder="예: 서울" onChange={(e) => up({ region: e.target.value })} />
          </Field>
          <Field label="마감까지 최소 일수" hint={`이보다 적게 남은 공고는 뺍니다(준비가 어려워서). 처음 값은 ${GRANT_MIN_DAYS}일이고, 마감까지 ${NEAR_DAYS}일 안 남은 공고는 「마감 임박」으로 표시합니다`}>
            <input className="input input--num" type="number" min={0} max={365} value={inp.minDays} onChange={(e) => up({ minDays: Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))) })} />
          </Field>
        </div>
        {inp.minDays !== GRANT_MIN_DAYS && (
          <div className="row">
            <span className="hint">지금 {inp.minDays}일로 되어 있습니다.</span>
            <button type="button" className="btn btn--sm" onClick={() => up({ minDays: GRANT_MIN_DAYS })} data-min-reset>{GRANT_MIN_DAYS}일로 맞추기</button>
          </div>
        )}
        <label className="checkline">
          <input type="checkbox" checked={inp.usePrev} disabled={!prev} onChange={(e) => up({ usePrev: e.target.checked })} />
          <span>지난 결과를 맥락으로 넣기 {prev ? `(${prev.at} 보관분)` : '(보관한 결과가 아직 없습니다)'}</span>
        </label>
      </section>

      {prompt ? (
        <PromptBox title="2. 지시문" text={prompt} rows={16} note={web
          ? `복사해서 팀에서 쓰는, 웹 검색이 되는 AI 에 붙여 넣습니다. 「Harness 설정」의 「AI 가 웹을 직접 열어 봅니다」가 켜져 있어, 공고마다 직접 열어 본 원문 주소와 열어 본 날(최근 ${openDays}일 안)을 적게 합니다. 오늘 날짜가 지시문에 들어가므로 조사하는 날에 새로 복사합니다.`
          : '복사해서 웹 검색이 되는 AI 에 붙여 넣습니다. 「AI 챗봇 열기」로 연 도구가 웹 검색 · 페이지 열람을 하지 못하면, 이 조사는 검색이 되는 AI 에서 실행해 주세요. 오늘 날짜가 지시문에 들어가므로 조사하는 날에 새로 복사합니다.'} />
      ) : (
        <Notice tone="warn">분야 낱말을 하나 이상 적어야 지시문이 만들어집니다.</Notice>
      )}

      <h3>3. 실행 결과</h3>
      <Bench
        agent="grant"
        checks={checks}
        max={harness.maxRetry}
        sig={sig}
        human={HUMAN_CHECKS.grant}
        noSource={(t) => parseGrants(t, day).filter((r) => isNoSource(r.quote) && !/["“”「『']/.test(r.quote)).length}
        samples={{ ok: () => sampleGrant(day, inp.minDays, own.lab, true, { ...own, web }), bad: () => sampleGrant(day, inp.minDays, own.lab, false, { ...own, web }) }}
        onSave={(t, human) => saveResult(t, cond, human)}
        view={(t) => {
          const rows = parseGrants(t, day);
          if (!rows.length) return <p className="hint">표를 읽지 못했습니다. 보관하면 원문 그대로 저장됩니다.</p>;
          const late = rows.filter((r) => r.left != null && r.left < 0).length;
          const bad = rows.map((r) => certConflicts(r, own));
          const labBad = bad.filter((k) => k.includes('lab')).length;
          const certBad = bad.filter((k) => k.some((x) => x !== 'lab')).length;
          const must = rows.filter((r) => CERTS.some((x) => r.certs[x.id] === '필수')).length;
          const soft = rows.filter((r) => CERTS.some((x) => r.certs[x.id] === '우대')).length;
          const noCol = rows.some((r) => r.certRaw == null);
          const stale = web ? rows.filter((r) => r.opened != null && !openedOk(r.opened, day, openDays)).length : 0;
          const showOpened = web || rows.some((r) => r.openedRaw);
          // 5차(요청자 답): 이번 점검 건수 — 신청 가능(「맞음」) · 확인 필요 · 마감 임박(조사하는 날부터 NEAR_DAYS 일 안) · 상시 접수는 따로
          const near = rows.filter((r) => r.left != null && r.left >= 0 && r.left <= NEAR_DAYS).length;
          const always = rows.filter((r) => r.always).length;
          const vague = rows.filter((r) => r.vague.length);
          return (
            <>
              <p className="hint" data-run-count>이번 점검: 신청 가능(「맞음」) <b>{rows.filter((r) => r.fit === '맞음').length}건</b> · 확인 필요 <b>{rows.filter((r) => r.fit === '확인 필요').length}건</b> · 마감 임박({NEAR_DAYS}일 안) <b>{near}건</b> · 상시 접수 <b>{always}건</b></p>
              {vague.length > 0 && <Notice tone="info"><span data-vague>「혁신형 중소기업」처럼 어느 인증인지 알 수 없게 줄여 적힌 공고가 {vague.length}건 있습니다({vague.map((r) => r.name).join(', ')}). 이노비즈 · 메인비즈로 읽지 않고 「확인하지 못한 항목」에 「{VAGUE_CERT}」로 올립니다. 공고 원문이나 주관 기관에서 확인해 주세요.</span></Notice>}
              {late > 0 && <Notice tone="bad">마감이 이미 지난 공고가 {late}건 있습니다. 다시 시켜서 빼 주세요.</Notice>}
              {labBad > 0 && <Notice tone="bad">기업부설연구소 보유가 걸린 공고인데 「맞음」으로 나온 줄이 {labBad}건 있습니다. 우리 회사 조건은 「{LAB_LABEL[own.lab]}」입니다.</Notice>}
              {certBad > 0 && <Notice tone="bad"><span data-cert-bad>인증 보유가 「필수」로 걸린 공고인데 「맞음」으로 나온 줄이 {certBad}건 있습니다. 우리 회사 조건은 {CERTS.map((x) => `${x.name} 「${LAB_LABEL[own[x.id]]}」`).join(' · ')}입니다.</span></Notice>}
              {stale > 0 && <Notice tone="bad"><span data-stale>「열어 본 날」이 최근 {openDays}일({openFrom(day, openDays)} ~ {day})을 벗어난 공고가 {stale}건 있습니다. 다시 열어 보게 시켜 주세요.</span></Notice>}
              {(must > 0 || soft > 0) && <p className="hint" data-cert-rows>인증이 걸린 공고: 「필수」 {must}건 · 「우대 · 가점」 {soft}건. 「필수」는 없으면 신청할 수 없는 조건이고, 「우대 · 가점」은 없어도 신청할 수 있습니다. 공고에 「기술혁신형 중소기업」이라고 적힌 것은 이노비즈로, 「경영혁신형 중소기업」이라고 적힌 것은 메인비즈로 읽습니다.</p>}
              {noCol && <p className="hint" data-cert-nocol>이 결과에는 「인증 조건」 칸이 없어, 지원 자격 문장에서 읽은 값으로 표시했습니다.</p>}
              <p className="hint">마감이 가까운 순서입니다. 남은 날 수는 오늘({day}) 기준으로 앱이 계산했습니다.</p>
              <div className="tablewrap">
                <table className="tbl">
                  <thead><tr><th>사업명</th><th className="l">주관 기관</th><th className="c">마감일</th><th className="c">남은 날</th><th className="c">맞는지</th><th className="l">인증 조건</th><th className="l">지원 자격</th><th className="c">공고</th>{showOpened && <th className="c">열어 본 날</th>}</tr></thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const no = noBonus(r, own);
                      const needs = CERTS.filter((x) => r.certs[x.id] !== '');
                      return (
                      <tr key={i}>
                        <td className="wrapcell">{r.name}</td>
                        <td className="l">{r.org}</td>
                        <td className="c">{r.deadline ?? (r.always ? '상시' : r.deadlineRaw || '—')}</td>
                        <td className="c">
                          {r.left == null ? (r.always ? <Badge tone="blue">상시 접수</Badge> : <Badge tone="bad">날짜 없음</Badge>)
                            : r.left < 0 ? <Badge tone="bad">{-r.left}일 지남</Badge>
                            : r.left < inp.minDays ? <Badge tone="bad">D-{r.left}</Badge>
                            : r.left <= NEAR_DAYS ? <span data-near><Badge tone="warn">마감 임박 D-{r.left}</Badge></span>
                            : <Badge tone="mute">D-{r.left}</Badge>}
                        </td>
                        <td className="c"><Badge tone={bad[i].length ? 'bad' : r.fit === '맞음' ? 'ok' : r.fit === '안 맞음' ? 'mute' : 'warn'}>{r.fit || '—'}</Badge></td>
                        <td className="l certcell" data-cert-cell>
                          {needs.length === 0 ? (r.certRaw != null && !r.certOk ? <Badge tone="bad">{r.certRaw || '적지 않음'}</Badge> : <span className="hint">없음</span>) : needs.map((x) => (
                            <Badge key={x.id} tone={r.certs[x.id] === '필수' ? (bad[i].includes(x.id) ? 'bad' : 'blue') : 'mute'}>{x.short} {NEED_LABEL[r.certs[x.id]]}{r.points[x.id] ? (r.points[x.id] === NO_POINTS ? ` (${NO_POINTS})` : ` ${r.points[x.id]}`) : ''}</Badge>
                          ))}
                          {r.na.length > 0 && <span className="hint certcell__note" data-cert-na>{r.na.map((id) => `${CERTS.find((x) => x.id === id)?.short} 인증 조건 없음`).join(' · ')}</span>}
                          {r.pointsMiss.length > 0 && <Badge tone="bad">가점 점수 빠짐: {r.pointsMiss.map((id) => CERTS.find((x) => x.id === id)?.short).join(' · ')}</Badge>}
                          {r.vague.length > 0 && <Badge tone={r.guessed.length ? 'bad' : 'warn'}>{r.guessed.length ? `줄인 표기를 ${r.guessed.map((id) => CERTS.find((x) => x.id === id)?.short).join(' · ')}로 읽음` : VAGUE_CERT}</Badge>}
                          {no.length > 0 && <span className="hint certcell__note">{no.map((id) => CERTS.find((x) => x.id === id)?.short).join(' · ')} {no.some((id) => own[id] === '') ? '보유 여부를 알려 주지 않아 가점을 알 수 없음' : '미보유 — 가점 없음'}</span>}
                          {r.certMiss.length > 0 && <Badge tone="bad">칸에 빠짐: {r.certMiss.map((id) => CERTS.find((x) => x.id === id)?.short).join(' · ')}</Badge>}
                        </td>
                        <td className="l wrapcell">{r.quote}{r.lab && <> <Badge tone="blue">연구소 조건</Badge></>}</td>
                        <td className="c">{r.url ? <a href={r.url} target="_blank" rel="noreferrer">열기</a> : <Badge tone="bad">주소 없음</Badge>}</td>
                        {showOpened && <td className="c">{r.opened ? (web && !openedOk(r.opened, day, openDays) ? <Badge tone="bad">{r.opened}</Badge> : r.opened) : <Badge tone={web ? 'bad' : 'mute'}>{r.openedRaw || '적지 않음'}</Badge>}</td>}
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      />

      <section className="card">
        <div className="card__head"><h3>공식 사이트 바로가기</h3><span className="hint">에이전트가 찾은 공고는 여기서 원문을 다시 확인합니다</span></div>
        <ul className="sites">
          {OFFICIAL_SITES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>
              <span className="hint">{s.note}</span>
            </li>
          ))}
        </ul>
        <p className="hint">사업 내용 · 일정 · 자격은 회차마다 달라지므로 이 화면에 적어 두지 않습니다. 공고 원문이 기준입니다.</p>
      </section>
    </>
  );
}
