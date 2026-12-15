import { today } from '../lib/io';
import { uid, useStore } from '../lib/store';
import { DEFAULT_HARNESS, SAMPLE_COMPANY } from '../data/sample';
import type { AgentId, Company, Harness, Saved } from '../domain/types';
import { pushSoon } from '../cloud/engine';
import { getMe } from './local';

/** 에이전트 화면이 함께 쓰는 것: 회사 조건 · Harness 설정 · 보관함 · 가장 최근 보관 결과 */
export function useAgent(agent: AgentId) {
  const [company] = useStore<Company>('company', SAMPLE_COMPANY);
  const [harness] = useStore<Harness>('harness', DEFAULT_HARNESS);
  const [archive, setArchive] = useStore<Saved[]>('archive', []);
  const prev = archive.find((s) => s.agent === agent) ?? null;
  // human = 보관할 때 사람이 열어 본 출처 수 — 「공유 문서 만들기」가 「사람 확인」 여부를 적을 때 쓴다
  const saveResult = (text: string, cond: string, human?: { urls: number }) => {
    const d = new Date();
    const at = `${today()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const by = getMe();
    setArchive((a) => [{ id: uid(), agent, at, cond, text, ...(by ? { by } : {}), ...(human ? { human } : {}) }, ...a]);
    pushSoon();      // 팀 공유 저장이 켜져 있으면 곧 올린다
  };
  return { company, harness, archive, prev, saveResult, off: harness.off?.[agent] ?? [] };
}
