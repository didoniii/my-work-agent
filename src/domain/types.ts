export type AgentId = 'market' | 'grant' | 'feature';

export const AGENTS: { id: AgentId; name: string; short: string }[] = [
  { id: 'market', name: '시장조사 에이전트', short: '시장조사' },
  { id: 'grant', name: '정부지원사업 조사 에이전트', short: '정부지원사업 조사' },
  { id: 'feature', name: 'AI 기능 기획 에이전트', short: 'AI 기능 기획' },
];
export const agentName = (id: AgentId) => AGENTS.find((a) => a.id === id)?.name ?? id;

export type Competitor = { id: string; name: string; url: string };

/**
 * 영업 단계 — 이름은 바꿀 수 있고, 옛 이름은 was 에 남아 지난 결과와 이어 준다.
 * 3차(2026-12-09): 단계를 더하고 빼고 순서를 바꿀 수 있다. 뺀 단계는 목록에서 지우지 않고 gone 표시만 한다 —
 * 그 단계로 적힌 보관 결과를 「지금은 없는 단계」로 읽으려면 이름이 남아 있어야 한다. 순서는 배열 순서(gone 은 건너뛴다).
 */
export type Stage = { id: string; name: string; was: string[]; gone?: true };
/** 쓰는 단계 수의 범위 */
export const STAGE_MIN = 2;
export const STAGE_MAX = 10;

/** 보유 여부(기업부설연구소 · 인증 세 가지가 함께 쓴다): '' = 알려 주지 않음 */
export type Lab = '' | '있음' | '없음';
export const LAB_LABEL: Record<Lab, string> = { '': '알려 주지 않음', 있음: '보유', 없음: '미보유' };

/**
 * 4차(2026-12-10, 요청자 답) — 지원사업 공고에서 보는 인증 세 가지. 보유 여부만 다룬다(인증의 요건 · 혜택 · 기관은 싣지 않는다).
 * name = 화면 · 지시문의 이름, short = 표의 「인증 조건」 칸에 적는 이름.
 */
export type CertId = 'inno' | 'main' | 'venture';
export const CERTS: { id: CertId; name: string; short: string }[] = [
  { id: 'inno', name: '이노비즈 인증', short: '이노비즈' },
  { id: 'main', name: '메인비즈 인증', short: '메인비즈' },
  { id: 'venture', name: '벤처기업 확인서', short: '벤처기업' },
];
/** 공고에 걸린 인증 조건의 세기: '' = 없음, 필수 = 없으면 신청할 수 없다, 우대 = 「우대 · 가점」(없어도 신청할 수 있다) */
export type CertNeed = '' | '필수' | '우대';
export const NEED_LABEL: Record<CertNeed, string> = { '': '없음', 필수: '필수', 우대: '우대 · 가점' };

/** 세 에이전트가 함께 쓰는 맥락 */
export type Company = {
  intro: string;
  industries: string[];
  headcount: string;
  years: string;
  region: string;
  revenue: string;
  lab: Lab;                 // 2차(2026-12-09) — 지원사업 자격 판단에 쓴다
  inno: Lab;                // 3차 — 이노비즈 인증 보유 여부(보유 여부만 다룬다. 인증의 요건 · 혜택은 싣지 않는다)
  main: Lab;                // 4차 — 메인비즈 인증 보유 여부
  venture: Lab;             // 4차 — 벤처기업 확인서 보유 여부
  competitors: Competitor[];
  features: string[];
  stages: Stage[];          // 2차 — 영업 단계 이름. 3차 — 뺀 단계도 gone 표시로 함께 들어 있다(쓰는 단계는 liveStages)
};

export type Level = 'AUTO' | 'ASK' | 'DENY';
export type Permission = { id: string; action: string; level: Level };

/** Harness 설정 — 지시문(규칙 · 권한)과 검증(기준 · 다시 쓰기 횟수)에 함께 쓰인다 */
export type Harness = {
  ban: string[];      // 금지
  mark: string[];     // 추정 표시
  source: string[];   // 출처
  permissions: Permission[];
  maxRetry: number;
  off: Record<AgentId, string[]>;   // 꺼 둔 검증 기준 id
  web: boolean;       // 3차 — 팀이 쓰는 AI 가 웹 검색 · 페이지 열람을 직접 한다(처음 값 켬)
  openDays: number;   // 4차 — 「열어 본 날」이 조사하는 날부터 며칠 안이어야 하는가(처음 값 7, 요청자 답). 5차 — 시장조사의 「확인일」도 같은 범위를 쓴다
};

/**
 * by = 보관한 사람(「팀 공유」의 내 이름). 1차 자료에는 없다.
 * human = 보관할 때 사람이 확인한 기록(3차부터) — urls 는 열어 본 출처 수. 그 전에 보관한 결과에는 없다.
 */
export type Saved = { id: string; agent: AgentId; at: string; cond: string; text: string; by?: string; human?: { urls: number } };

export type MarketInput = { picked: string[]; period: string; views: string[]; usePrev: boolean };
export type GrantInput = { keywords: string[]; region: string; minDays: number; usePrev: boolean };
/** stages 에는 단계 id 를 담는다(1차 자료는 이름이 들어 있다 — pickStages 가 둘 다 읽는다). */
export type FeatureInput = { industry: string; stages: string[]; count: number; usePrev: boolean };

/** 시장조사 관점 — 이름과 그 관점에서 찾을 것 */
export const MARKET_VIEW_DEFS: { name: string; look: string }[] = [
  { name: '기능', look: '새로 생기거나 바뀐 기능' },
  { name: '가격', look: '요금제 · 가격표에서 바뀐 것' },
  { name: 'AI 전략', look: 'AI 기능 · 제휴 · 발표' },
  { name: '고객 사례', look: '어느 업종의 고객에게 팔고 있는지(공개된 도입 사례)' },
  { name: '최근 출시 · 공지', look: '새 버전 출시 · 공지 · 보도자료' },
  { name: '연동 대상', look: '연동하는 제품(ERP · 그룹웨어 등)' },
];
export const MARKET_VIEWS = MARKET_VIEW_DEFS.map((v) => v.name);
export const MARKET_PERIODS = ['최근 1주', '최근 1개월', '최근 3개월', '최근 6개월', '최근 1년'];
/** 한 번에 조사하는 경쟁사 수의 기준(요청자 답 2026-12-09: 5~8곳) */
export const MARKET_MIN = 5;
export const MARKET_MAX = 8;
/**
 * 마감까지 최소 일수의 처음 값. 2차(요청자 답 2026-12-09) 한 달(30일) → 5차(요청자 답 2026-12-10) 7일 —
 * 마감 7일 미만은 준비가 어려워 빼고, 7~14일 남은 공고는 「마감 임박」으로 표시한다(NEAR_DAYS).
 * 저장된 값(30 · 14 등)은 그대로 두고 화면에 「7일로 맞추기」 단추만 보여 준다.
 */
export const GRANT_MIN_DAYS = 7;
/** 5차(요청자 답 2026-12-10) — 「마감 임박」으로 보는 범위: 기준일(조사하는 날 · 문서를 만든 날)부터 이 날수 안에 마감하는 공고 */
export const NEAR_DAYS = 14;

export const DEFAULT_STAGES: Stage[] = ['리드', '상담', '견적', '계약', '유지'].map((name, i) => ({ id: 's' + (i + 1), name, was: [] }));

/** 「열어 본 날」(정부지원사업) · 「확인일」(시장조사, 5차부터)을 받는 범위(일)의 처음 값과 고칠 수 있는 범위 */
export const OPEN_DAYS = 7;
export const OPEN_DAYS_MIN = 1;
export const OPEN_DAYS_MAX = 60;

/** 저장 자료의 판 번호. 1차 = 없음, 2차 = 2, 3차 = 3, 4차 = 4. */
export const SCHEMA = 4;
