import { Shell } from './shell/Shell';
import CompanyPage from './pages/Company';
import MarketPage from './pages/Market';
import GrantPage from './pages/Grant';
import FeaturePage from './pages/Feature';
import ArchivePage from './pages/Archive';
import HarnessPage from './pages/HarnessPage';
import GuidePage from './pages/Guide';
import TeamPage from './pages/Team';
import { useEffect } from 'react';
import { cloudInit, useCloud } from './cloud/engine';

/** 팀 공유 저장이 켜져 있을 때만 보이는 한 줄 — 어느 화면에서든 올리기가 됐는지 알 수 있게. */
function CloudChip() {
  const st = useCloud();
  if (!st.connected || !st.email) return null;
  const t = st.error ? '팀 공유 저장: 올리지 못했습니다 — 「팀 공유」에서 확인' : st.busy ? '팀 공유 저장: 맞추는 중…' : st.pending > 0 ? `팀 공유 저장: 팀 쪽에 다른 것 ${st.pending}건 — 「팀 공유」에서 맞추기` : st.last ? `팀 공유 저장: ${new Date(st.last.at).toTimeString().slice(0, 5)} 에 맞춤` : '팀 공유 저장: 켜짐';
  return <a className={'cloudchip no-print' + (st.error ? ' is-bad' : st.pending > 0 ? ' is-warn' : '')} href="#/team">{t}</a>;
}

export default function App() {
  useEffect(() => { void cloudInit(); }, []);
  return (
    <>
    <Shell
      tabs={[
        { id: 'company', label: '회사 조건', el: <CompanyPage /> },
        { id: 'market', label: '시장조사', el: <MarketPage /> },
        { id: 'grant', label: '정부지원사업 조사', el: <GrantPage /> },
        { id: 'feature', label: 'AI 기능 기획', el: <FeaturePage /> },
        { id: 'archive', label: '보관함', el: <ArchivePage /> },
        { id: 'team', label: '팀 공유', el: <TeamPage /> },
        { id: 'harness', label: 'Harness 설정', el: <HarnessPage /> },
        { id: 'guide', label: '사용 안내', el: <GuidePage /> },
      ]}
    />
    <CloudChip />
    </>
  );
}
