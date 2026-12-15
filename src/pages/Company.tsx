import { useState } from 'react';
import { load, save, useStore, uid } from '../lib/store';
import { Badge, ConfirmButton, Field, Notice, PageHead } from '../shell/ui';
import { ListEditor, goTab } from '../components/inputs';
import { touch } from '../components/local';
import { DEFAULT_FEATURE, EMPTY_COMPANY, SAMPLE_COMPANY } from '../data/sample';
import { addStage, goneStages, liveStages, moveStage, removeStage, renameStage, restoreStage } from '../domain/stages';
import { CERTS, LAB_LABEL, MARKET_MAX, MARKET_MIN, STAGE_MAX, STAGE_MIN, type Company, type Lab, type Stage } from '../domain/types';
import { upgradeFeatureIn } from '../domain/upgrade';

const ALL = Object.keys(SAMPLE_COMPANY).map((k) => 'company.' + k);
const LABS: Lab[] = ['', '있음', '없음'];
/** 보유 여부를 고르는 네 가지 — 기업부설연구소와 인증 세 가지(4차: 메인비즈 · 벤처기업 확인서) */
const HOLD: { id: 'lab' | 'inno' | 'main' | 'venture'; name: string }[] = [{ id: 'lab', name: '기업부설연구소' }, ...CERTS.map((x) => ({ id: x.id, name: x.name }))];

export default function CompanyPage() {
  const [c, setC] = useStore<Company>('company', SAMPLE_COMPANY);
  const up = (p: Partial<Company>) => { setC((prev) => ({ ...prev, ...p })); touch(Object.keys(p).map((k) => 'company.' + k)); };
  const replace = (v: Company) => { setC(v); touch(ALL); };
  const isSample = c.competitors.some((x) => x.name.startsWith('가상')) || c.intro.includes('가상');
  const named = c.competitors.filter((x) => x.name.trim()).length;

  const [draft, setDraft] = useState<Record<string, string>>({});
  const [stageErr, setStageErr] = useState('');
  const [fresh, setFresh] = useState('');
  const live = liveStages(c.stages), gone = goneStages(c.stages);
  const done = (r: { ok: true; stages: Stage[] } | { ok: false; why: string }): r is { ok: true; stages: Stage[] } => {
    if (!r.ok) { setStageErr(r.why); return false; }
    setStageErr('');
    up({ stages: r.stages });
    return true;
  };
  const rename = (id: string) => {
    if (done(renameStage(c.stages, id, draft[id] ?? ''))) setDraft((d) => { const n = { ...d }; delete n[id]; return n; });
  };
  /** 더하거나 되살린 단계는 「AI 기능 기획」에서 바로 골라져 있게 한다(고른 단계는 id 로 기억한다). */
  const pickInFeature = (id: string, stages: Stage[]) => {
    const f = upgradeFeatureIn(load<unknown>('feature_in', DEFAULT_FEATURE), DEFAULT_FEATURE, stages);
    if (f.stages.includes(id)) return;
    save('feature_in', { ...f, stages: [...f.stages, id] });
    touch(['in.feature']);
  };
  const add = () => {
    const r = addStage(c.stages, fresh);
    if (done(r)) { setFresh(''); if (r.ok && r.id) pickInFeature(r.id, r.stages); }
  };
  const restore = (id: string) => { const r = restoreStage(c.stages, id); if (done(r) && r.ok) pickInFeature(id, r.stages); };

  return (
    <>
      <PageHead
        title="회사 조건"
        lead="세 에이전트가 함께 쓰는 맥락입니다. 여기에 적은 값이 모든 지시문의 [맥락]에 들어갑니다."
        right={
          <>
            <ConfirmButton label="예시로 되돌리기" className="btn" onConfirm={() => replace(SAMPLE_COMPANY)} />
            <ConfirmButton label="모두 비우기" onConfirm={() => replace(EMPTY_COMPANY)} />
          </>
        }
      />
      {isSample && <Notice tone="info">지금 값은 가상 예시입니다. 우리 회사 소개와 실제 경쟁사 이름 · 공식 사이트 주소로 바꿔 주세요. 고객 정보나 내부 자료는 적지 않습니다.</Notice>}

      <section className="card">
        <h3>우리 회사</h3>
        <Field label="회사 한 줄 소개" hint="무엇을 누구에게 파는 회사인지 한 문장으로">
          <input className="input" value={c.intro} placeholder="예: 중소 제조 기업의 영업팀이 쓰는 B2B SaaS CRM 을 만드는 회사" onChange={(e) => up({ intro: e.target.value })} />
        </Field>
        <Field label="주요 고객 산업군">
          <ListEditor label="주요 고객 산업군" items={c.industries} placeholder="예: 제조 (쉼표로 여러 개)" onChange={(v) => up({ industries: v })} />
        </Field>
        <Field label="지금 제품의 기능" hint="「AI 기능 기획」에서 이미 있는 기능과 겹치는 제안을 걸러 냅니다">
          <ListEditor label="지금 제품의 기능" items={c.features} placeholder="예: 견적서 작성" onChange={(v) => up({ features: v })} />
        </Field>
      </section>

      <section className="card">
        <div className="card__head"><h3>지원사업 자격을 볼 때 쓰는 값</h3><span className="hint">비워 둔 값이 자격에 걸리면 맞는지 판단이 「확인 필요」로 나옵니다</span></div>
        <div className="form">
          <Field label="직원 수"><input className="input" value={c.headcount} placeholder="예: 30명" onChange={(e) => up({ headcount: e.target.value })} /></Field>
          <Field label="업력"><input className="input" value={c.years} placeholder="예: 6년" onChange={(e) => up({ years: e.target.value })} /></Field>
          <Field label="소재지"><input className="input" value={c.region} placeholder="예: 서울" onChange={(e) => up({ region: e.target.value })} /></Field>
          <Field label="매출 구간"><input className="input" value={c.revenue} placeholder="예: 10억 원 이상 50억 원 미만" onChange={(e) => up({ revenue: e.target.value })} /></Field>
        </div>
        <div className="certs" id="certs">
          <h4>연구소 · 인증 보유 여부</h4>
          {HOLD.map((x) => (
            <div className="certrow" key={x.id}>
              <span className="field__label">{x.name}</span>
              <div className="seg" role="group" aria-label={`${x.name} 보유 여부`}>
                {LABS.map((l) => (
                  <button key={l || 'none'} type="button" className={c[x.id] === l ? 'is-on' : ''} aria-pressed={c[x.id] === l} onClick={() => up({ [x.id]: l } as Partial<Company>)}>{LAB_LABEL[l]}</button>
                ))}
              </div>
            </div>
          ))}
          <p className="hint">보유 여부만 적습니다. 「미보유」이거나 「알려 주지 않음」이면, 그 연구소 · 인증이 「필수」로 걸린 공고가 「맞음」으로 나올 때 검증에서 걸러집니다. 「우대 · 가점」으로만 걸린 공고는 걸러지지 않고, 가점이 없다는 표시만 붙습니다.</p>
          <p className="hint">연구개발전담부서만 있는 경우는 공고마다 인정 여부가 다르므로 기업부설연구소를 「알려 주지 않음」으로 두고 공고 원문에서 확인해 주세요. 인증의 요건과 유효기간은 이 화면에서 다루지 않습니다 — 인정서 · 인증서 · 확인서와 공고 원문이 기준입니다.</p>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <h3>경쟁사 목록</h3>
          <button type="button" className="btn" onClick={() => up({ competitors: [...c.competitors, { id: uid(), name: '', url: '' }] })}>경쟁사 추가</button>
        </div>
        <p className="hint">공식 사이트 주소를 적어 두면 에이전트가 그 사이트부터 찾아봅니다. 「시장조사」에서 조사할 곳을 고릅니다. 한 번에 {MARKET_MIN}~{MARKET_MAX}곳을 보는 것이 기준입니다(지금 {named}곳).</p>
        {c.competitors.length === 0 && <p className="hint">아직 없습니다. 「경쟁사 추가」를 눌러 주세요.</p>}
        <div className="stack">
          {c.competitors.map((x, i) => (
            <div className="comprow" key={x.id}>
              <input className="input" value={x.name} placeholder="경쟁사 이름" aria-label={`경쟁사 ${i + 1} 이름`} onChange={(e) => up({ competitors: c.competitors.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)) })} />
              <input className="input" value={x.url} placeholder="https://공식 사이트 주소" aria-label={`경쟁사 ${i + 1} 사이트 주소`} onChange={(e) => up({ competitors: c.competitors.map((y) => (y.id === x.id ? { ...y, url: e.target.value } : y)) })} />
              <button type="button" className="btn btn--danger" aria-label={`경쟁사 ${i + 1} 지우기`} onClick={() => up({ competitors: c.competitors.filter((y) => y.id !== x.id) })}>지우기</button>
            </div>
          ))}
        </div>
      </section>

      <section className="card" id="stages">
        <div className="card__head"><h3>영업 단계</h3><span className="hint">우리 회사의 영업 과정대로 더하고 빼고 순서를 바꿉니다 ({STAGE_MIN}~{STAGE_MAX}단계, 지금 {live.length}단계)</span></div>
        <p className="hint">여기서 바꾸면 「AI 기능 기획」의 지시문 · 검증 · 표가 이 단계 목록을 따라갑니다. 보관해 둔 결과에 적힌 옛 이름은 지금 이름으로 이어서 읽고, 뺀 단계로 적힌 결과는 지우지 않고 「지금은 없는 단계」로 표시합니다(원문은 그대로 둡니다).</p>
        {stageErr && <Notice tone="bad">{stageErr}</Notice>}
        <div className="stack">
          {live.map((s, i) => {
            const v = draft[s.id] ?? s.name;
            const dirty = v.trim() !== s.name;
            return (
              <div className="stagerow" key={s.id}>
                <span className="stagerow__no">{i + 1}단계</span>
                <input className="input" value={v} aria-label={`${i + 1}단계 이름`} onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && dirty) { e.preventDefault(); rename(s.id); } }} />
                <div className="row stagerow__acts">
                  <button type="button" className="btn btn--sm" disabled={!dirty} aria-label={`${i + 1}단계 이름 바꾸기`} onClick={() => rename(s.id)}>이름 바꾸기</button>
                  <button type="button" className="btn btn--sm" disabled={i === 0} aria-label={`${i + 1}단계 앞으로`} onClick={() => done(moveStage(c.stages, s.id, -1))}>앞으로</button>
                  <button type="button" className="btn btn--sm" disabled={i === live.length - 1} aria-label={`${i + 1}단계 뒤로`} onClick={() => done(moveStage(c.stages, s.id, 1))}>뒤로</button>
                  <button type="button" className="btn btn--sm btn--danger" disabled={live.length <= STAGE_MIN} aria-label={`${i + 1}단계 빼기`} onClick={() => done(removeStage(c.stages, s.id))}>빼기</button>
                </div>
                <span className="hint stagerow__was">{s.was.length ? `옛 이름: ${s.was.join(', ')}` : ''}</span>
              </div>
            );
          })}
        </div>
        <div className="stageadd">
          <input className="input" value={fresh} placeholder="예: 시연" aria-label="더할 단계 이름" disabled={live.length >= STAGE_MAX} onChange={(e) => setFresh(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && fresh.trim()) { e.preventDefault(); add(); } }} />
          <button type="button" className="btn btn--pri" disabled={!fresh.trim() || live.length >= STAGE_MAX} onClick={add}>단계 더하기</button>
          <span className="hint">{live.length >= STAGE_MAX ? `${STAGE_MAX}단계까지 둘 수 있습니다. 더하려면 먼저 쓰지 않는 단계를 빼 주세요.` : '맨 뒤에 붙습니다. 「앞으로」 · 「뒤로」로 자리를 옮깁니다. 더한 단계는 「AI 기능 기획」에서 바로 골라져 있습니다.'}</span>
        </div>
        {gone.length > 0 && (
          <div className="stack" id="gonestages">
            <h4>뺀 단계</h4>
            <p className="hint">지금은 쓰지 않는 단계입니다. 이 단계로 적힌 보관 결과는 그대로 남아 있고, 되살리면 맨 뒤 단계로 돌아옵니다.</p>
            <ul className="plainlist">
              {gone.map((s) => (
                <li key={s.id} className="row">
                  <Badge tone="mute">지금은 없는 단계</Badge>
                  <span>{s.name}{s.was.length ? ` (옛 이름: ${s.was.join(', ')})` : ''}</span>
                  <button type="button" className="btn btn--sm" disabled={live.length >= STAGE_MAX} aria-label={`${s.name} 되살리기`} onClick={() => restore(s.id)}>되살리기</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="row">
        <button type="button" className="btn btn--pri" onClick={() => goTab('market')}>시장조사로 가기</button>
        <button type="button" className="btn" onClick={() => goTab('grant')}>정부지원사업 조사로 가기</button>
        <button type="button" className="btn" onClick={() => goTab('feature')}>AI 기능 기획으로 가기</button>
      </div>
    </>
  );
}
