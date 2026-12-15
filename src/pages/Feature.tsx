import { useMemo } from 'react';
import { useStore } from '../lib/store';
import { Badge, Field, Notice, PageHead, PromptBox } from '../shell/ui';
import { Bench } from '../components/Bench';
import { Chips, goTab } from '../components/inputs';
import { touch } from '../components/local';
import { useAgent } from '../components/useAgent';
import { DEFAULT_FEATURE, sampleFeature } from '../data/sample';
import { activeChecks, featureChecks, HUMAN_CHECKS } from '../domain/checks';
import { PRIORITY_RULE, parseFeatures, sortFeatures } from '../domain/parse';
import { featurePrompt } from '../domain/prompts';
import { goneStages, liveStages, pickStages, stageAliases, stageOf, withCurrentStages } from '../domain/stages';
import { STEPS_TITLE, parseSteps } from '../domain/parse';
import type { FeatureInput } from '../domain/types';

export default function FeaturePage() {
  const { company, harness, prev: rawPrev, saveResult, off } = useAgent('feature');
  const [inp, setInp] = useStore<FeatureInput>('feature_in', DEFAULT_FEATURE);
  const up = (p: Partial<FeatureInput>) => { setInp((v) => ({ ...v, ...p })); touch(['in.feature']); };
  // 단계 목록은 「회사 조건」에서 정한다(더하기 · 빼기 · 순서 · 이름). 고른 단계는 id 로 기억하므로 이름을 바꿔도 그대로 골라져 있고, 뺀 단계는 고른 것에서 빠진다.
  const live = liveStages(company.stages);
  const goneCount = goneStages(company.stages).length;
  const stages = pickStages(inp.stages, company.stages);
  const names = stages.map((s) => s.name);
  const alias = stageAliases(company.stages);
  // 지난 결과에 옛 단계 이름이 적혀 있으면 지금 이름으로 바꿔서 맥락에 넣는다(보관함의 원문은 그대로)
  const prev = rawPrev ? { ...rawPrev, text: withCurrentStages(rawPrev.text, company.stages).text } : null;

  const usePrev = inp.usePrev && !!prev;
  const prompt = featurePrompt(company, inp, harness, usePrev ? prev : null);
  const sig = JSON.stringify([inp.count, names, company.features, usePrev, off]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => activeChecks(featureChecks({ count: inp.count, stages: names, existing: company.features, usePrev }), off), [sig]);
  const cond = `${inp.industry.trim()} · ${names.join('→')} · ${inp.count}개`;
  const picks = company.industries.filter((x) => x.trim());

  return (
    <>
      <PageHead title="AI 기능 기획" lead="산업군별 영업 과정을 단계로 나눠 보고, CRM 에 붙일 AI 기능 아이디어와 우선순위를 제안하는 에이전트입니다. 우선순위 확정은 사람이 합니다." />

      <section className="card">
        <div className="card__head"><h3>1. 기획 조건</h3><button type="button" className="btn btn--sm" onClick={() => goTab('company')}>지금 기능 목록 고치기</button></div>
        <div className="form">
          <Field label="산업군" hint="한 번에 한 산업군씩 봅니다">
            <input className="input" list="ind" value={inp.industry} placeholder="예: 제조" onChange={(e) => up({ industry: e.target.value })} />
            <datalist id="ind">{picks.map((x) => <option key={x} value={x} />)}</datalist>
          </Field>
          <Field label="아이디어 수">
            <input className="input input--num" type="number" min={3} max={12} value={inp.count} onChange={(e) => up({ count: Math.max(3, Math.min(12, Math.round(Number(e.target.value) || 3))) })} />
          </Field>
        </div>
        <Field label="영업 단계">
          <Chips label="영업 단계" options={live.map((s) => ({ id: s.id, label: s.name }))} value={stages.map((s) => s.id)} onChange={(v) => up({ stages: live.filter((x) => v.includes(x.id)).map((x) => x.id) })} />
        </Field>
        <div className="row">
          <span className="hint" data-stagecount>「회사 조건」의 영업 단계 {live.length}개 가운데 {stages.length}개를 골랐습니다. 단계는 우리 회사의 영업 과정대로 더하고 빼고 순서와 이름을 바꿀 수 있습니다.{alias.length > 0 && ` 바꾼 이름: ${alias.map((a) => `「${a.from}」 → 「${a.to}」`).join(', ')}.`}{goneCount > 0 && ` 뺀 단계 ${goneCount}개는 고를 수 없습니다.`}</span>
          <button type="button" className="btn btn--sm" onClick={() => { goTab('company'); setTimeout(() => document.getElementById('stages')?.scrollIntoView(), 0); }}>영업 단계 고치기</button>
        </div>
        <p className="hint">지금 제품의 기능 {company.features.length}개가 지시문에 들어가고, 같은 이름의 제안은 검증에서 걸러집니다. 우선순위 식: {PRIORITY_RULE}</p>
        <label className="checkline">
          <input type="checkbox" checked={inp.usePrev} disabled={!prev} onChange={(e) => up({ usePrev: e.target.checked })} />
          <span>지난 결과를 맥락으로 넣기 {prev ? `(${prev.at} 보관분)` : '(보관한 결과가 아직 없습니다)'}</span>
        </label>
      </section>

      {prompt ? (
        <PromptBox title="2. 지시문" text={prompt} rows={16} note="복사해서 AI 챗봇에 붙여 넣습니다. 규칙 · 권한은 「Harness 설정」에서 바꿉니다." />
      ) : (
        <Notice tone="warn">산업군을 적고 영업 단계를 하나 이상 골라야 지시문이 만들어집니다.</Notice>
      )}

      <h3>3. 실행 결과</h3>
      <Bench
        agent="feature"
        checks={checks}
        max={harness.maxRetry}
        sig={sig}
        human={HUMAN_CHECKS.feature}
        samples={{ ok: () => sampleFeature(names, inp.count, true), bad: () => sampleFeature(names, inp.count, false) }}
        onSave={(t, human) => saveResult(t, cond, human)}
        view={(t) => {
          const raw = parseFeatures(t);
          if (!raw.length) return <p className="hint">표를 읽지 못했습니다. 보관하면 원문 그대로 저장됩니다.</p>;
          const rows = sortFeatures(raw);
          const wrong = rows.filter((r) => r.given != null && r.score != null && r.given !== r.score).length;
          const old = rows.filter((r) => { const h = stageOf(r.stage, company.stages); return h?.old && !h.gone; }).length;
          const goneRows = rows.filter((r) => stageOf(r.stage, company.stages)?.gone).length;
          const steps = parseSteps(t);
          return (
            <>
              {wrong > 0 && <Notice tone="warn">AI 가 적은 점수와 앱이 다시 계산한 점수가 다른 줄이 {wrong}개 있습니다. 아래 순서는 앱이 계산한 점수 기준입니다.</Notice>}
              {old > 0 && <Notice tone="info">영업 단계가 옛 이름으로 적힌 줄이 {old}개 있습니다. 아래 표는 지금 이름으로 이어서 보여 줍니다. 새로 받는 결과는 지금 이름으로 적혀야 검증을 통과합니다.</Notice>}
              {goneRows > 0 && <Notice tone="info">지금은 없는 단계로 적힌 줄이 {goneRows}개 있습니다. 그 줄은 지우지 않고 「지금은 없는 단계」로 표시합니다. 새로 받는 결과는 지금 고른 단계로 적혀야 검증을 통과합니다.</Notice>}
              <p className="hint" data-steps>「{STEPS_TITLE}」에서 읽은 단계 {steps.length}개{steps.length > 0 && ` — ${steps.join(' → ')}`} · 지금 고른 단계 {names.length}개.</p>
              <p className="hint">앱이 「{PRIORITY_RULE}」로 다시 계산해 정렬했습니다.</p>
              <div className="tablewrap">
                <table className="tbl">
                  <thead><tr><th>순위</th><th className="l">기능</th><th className="c">영업 단계</th><th className="l">푸는 문제</th><th className="l">필요한 데이터</th><th>난이도</th><th>효과</th><th>점수</th><th className="l">근거</th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td className="l wrapcell"><strong>{r.name}</strong></td>
                        <td className="c">{(() => {
                          const h = stageOf(r.stage, company.stages);
                          if (!h) return r.stage;
                          if (h.gone) return <>{r.stage} <Badge tone="warn">지금은 없는 단계</Badge></>;
                          return <>{h.stage.name}{h.old && <> <Badge tone="mute">옛 이름 {r.stage}</Badge></>}</>;
                        })()}</td>
                        <td className="l wrapcell">{r.problem}</td>
                        <td className="l wrapcell">{r.data}</td>
                        <td className={r.diff == null || r.diff < 1 || r.diff > 5 ? 'is-neg' : ''}>{r.diff ?? '—'}</td>
                        <td className={r.effect == null || r.effect < 1 || r.effect > 5 ? 'is-neg' : ''}>{r.effect ?? '—'}</td>
                        <td>{r.score ?? '—'}{r.given != null && r.score != null && r.given !== r.score && <> <Badge tone="warn">AI {r.given}</Badge></>}</td>
                        <td className="l wrapcell">{r.reason}</td>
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
