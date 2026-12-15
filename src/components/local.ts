import { load, save } from '../lib/store';
import { DEFAULTS, DEFAULT_FEATURE, DEFAULT_GRANT, DEFAULT_HARNESS, DEFAULT_MARKET, SAMPLE_COMPANY } from '../data/sample';
import { stampAll, upgradeStamps, type State, type Stamps } from '../domain/share';
import { upgradeArchive, upgradeCompany, upgradeFeatureIn, upgradeGrantIn, upgradeHarness, upgradeMarketIn } from '../domain/upgrade';
import { pushSoon } from '../cloud/engine';

// 화면 밖(합치기 · 팀 저장)에서 이 브라우저의 자료를 읽고 쓴다. 열쇠는 화면(useStore)이 쓰는 것과 같다.

export const getMe = () => load<string>('me', '').trim();
export const getGone = () => load<string[]>('gone', []);

export function readState(): State {
  const company = upgradeCompany(load<unknown>('company', SAMPLE_COMPANY));
  return {
    company,
    harness: upgradeHarness(load<unknown>('harness', DEFAULT_HARNESS), DEFAULTS.harness),
    market: upgradeMarketIn(load<unknown>('market_in', DEFAULT_MARKET), DEFAULTS.market),
    grant: upgradeGrantIn(load<unknown>('grant_in', DEFAULT_GRANT), DEFAULTS.grant),
    feature: upgradeFeatureIn(load<unknown>('feature_in', DEFAULT_FEATURE), DEFAULTS.feature, company.stages),
    archive: upgradeArchive(load<unknown>('archive', [])),
    stamps: upgradeStamps(load<unknown>('stamps', {})),
  };
}

export function writeState(s: State): void {
  save('company', s.company);
  save('harness', s.harness);
  save('market_in', s.market);
  save('grant_in', s.grant);
  save('feature_in', s.feature);
  save('archive', s.archive);
  save('stamps', s.stamps);
}

/** 고친 기록 남기기 — 항목 열쇠(예: 'company.lab')마다 지금 시각과 내 이름. 팀 저장이 켜져 있으면 곧 올린다. */
export function touch(keys: string[]): void {
  if (!keys.length) return;
  save<Stamps>('stamps', stampAll(upgradeStamps(load<unknown>('stamps', {})), keys, new Date().toISOString(), getMe()));
  pushSoon();
}

/** 보관함에서 지운 결과 — 팀 저장에 「지운 표시」로 올리고, 다시 내려오지 않게 한다. */
export function markGone(id: string): void {
  const g = getGone();
  if (!g.includes(id)) save('gone', [...g, id]);
  pushSoon();
}
