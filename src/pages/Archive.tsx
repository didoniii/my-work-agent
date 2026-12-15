import { useState } from 'react';
import { download } from '../lib/io';
import { useStore } from '../lib/store';
import { SAMPLE_COMPANY } from '../data/sample';
import { markGone } from '../components/local';
import { withCurrentStages } from '../domain/stages';
import { Badge, ConfirmButton, CopyButton, Notice, PageHead } from '../shell/ui';
import { goTab } from '../components/inputs';
import { AGENTS, agentName, type AgentId, type Company, type Saved } from '../domain/types';

export const savedMarkdown = (s: Saved) => `# ${agentName(s.agent)} 결과\n\n- 보관한 때: ${s.at}\n${s.by ? `- 보관한 사람: ${s.by}\n` : ''}- 조건: ${s.cond}\n${s.human ? `- 사람 확인: ${s.human.urls > 0 ? `출처 ${s.human.urls}개를 열어 보고 보관` : '내용을 읽고 보관'}\n` : ''}\n${s.text.trim()}\n`;

export default function ArchivePage() {
  const [arch, setArch] = useStore<Saved[]>('archive', []);
  const [company] = useStore<Company>('company', SAMPLE_COMPANY);
  // 기능 기획 결과에 적힌 옛 영업 단계 이름은 지금 이름으로 이어서 보여 준다(저장된 원문은 그대로)
  // 뺀 단계로 적힌 줄은 그대로 두고 「지금은 없는 단계」라고 알려 준다
  const shown = (s: Saved) => (s.agent === 'feature' ? withCurrentStages(s.text, company.stages) : { text: s.text, changed: [], gone: [] as string[] });
  const [filter, setFilter] = useState<AgentId | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const list = arch.filter((s) => filter === 'all' || s.agent === filter);
  const tone = (a: AgentId) => (a === 'market' ? 'blue' : a === 'grant' ? 'ok' : 'warn');

  return (
    <>
      <PageHead
        title="보관함"
        lead="검증을 통과하고 사람이 확인한 결과만 여기에 쌓입니다. 가장 최근 결과는 다음 지시문의 「지난 결과」로 쓸 수 있습니다."
        right={arch.length > 0 ? <button type="button" className="btn" onClick={() => download('crm-agent-archive.md', arch.map((s) => savedMarkdown({ ...s, text: shown(s).text })).join('\n---\n\n'), 'text/markdown;charset=utf-8')}>전체 Markdown 받기</button> : undefined}
      />
      <div className="seg" role="group" aria-label="에이전트 고르기">
        <button type="button" className={filter === 'all' ? 'is-on' : ''} onClick={() => setFilter('all')}>전체 {arch.length}</button>
        {AGENTS.map((a) => (
          <button key={a.id} type="button" className={filter === a.id ? 'is-on' : ''} onClick={() => setFilter(a.id)}>{a.short} {arch.filter((s) => s.agent === a.id).length}</button>
        ))}
      </div>

      {list.length === 0 && (
        <section className="card">
          <p className="hint">아직 보관한 결과가 없습니다. 에이전트 화면에서 결과를 검증하고 「보관함에 저장」을 눌러 주세요.</p>
          <div className="row">
            {AGENTS.map((a) => <button key={a.id} type="button" className="btn" onClick={() => goTab(a.id)}>{a.short}</button>)}
          </div>
        </section>
      )}

      {list.map((s) => (
        <section className="card" key={s.id}>
          <div className="card__head">
            <div className="row">
              <Badge tone={tone(s.agent)}>{agentName(s.agent)}</Badge>
              <strong>{s.at}</strong>
              {s.by && <span className="hint">{s.by}</span>}
              {s.human && <Badge tone="mute">{s.human.urls > 0 ? `사람 확인 — 출처 ${s.human.urls}개 열어 봄` : '사람 확인 — 내용 읽음'}</Badge>}
            </div>
            <div className="row">
              <button type="button" className="btn btn--sm" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? '접기' : '열어 보기'}</button>
              <CopyButton text={shown(s).text} label="복사" className="btn btn--sm" />
              <button type="button" className="btn btn--sm" onClick={() => download(`${s.agent}-${s.at.slice(0, 10)}.md`, savedMarkdown({ ...s, text: shown(s).text }), 'text/markdown;charset=utf-8')}>Markdown 받기</button>
              <ConfirmButton label="지우기" className="btn btn--sm btn--danger" onConfirm={() => { setArch((a) => a.filter((x) => x.id !== s.id)); markGone(s.id); }} />
            </div>
          </div>
          <p className="hint">조건: {s.cond}</p>
          {shown(s).changed.length > 0 && <Notice tone="info">옛 영업 단계 이름을 지금 이름으로 바꿔 보여 줍니다: {shown(s).changed.map((c) => `「${c.from}」 → 「${c.to}」`).join(', ')}. 저장된 원문은 그대로입니다.</Notice>}
          {shown(s).gone.length > 0 && <Notice tone="info">지금은 없는 단계로 적힌 줄이 있습니다: {shown(s).gone.map((g) => `「${g}」`).join(', ')}. 결과는 지워지지 않았고, 저장된 원문은 그대로입니다.</Notice>}
          {open === s.id && <pre className="pre savedtext">{shown(s).text}</pre>}
        </section>
      ))}
    </>
  );
}
