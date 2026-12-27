/**
 * ui/career-core.js — 커리어 상태·성장/시즌 평가·오퍼/계약·커뮤니티(데이터)·시즌 결산 결과 카드
 *   · 주요 진입점: newCareer/loadCareer/saveCareer/careerSanitize · careerOvr/careerScoreSeason/careerApplySeasonGrowth ·
 *     careerMakeOffers/careerChooseClub · careerReqs/careerMlbGoals · careerApplyGame · showCareerResult/hideCareerResult
 * · 의존성: data/teams-world.js (CAREER_*), engine/gameplay-sim.js (S).
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 4차: 메인(타이틀) 화면 + 고교야구 → KBO → MLB 커리어
//   · 타이틀: 라이브 챔피언스 필드를 도는 카메라 위 DOM 글래스 메뉴 (새 3D 메시/텍스처 0)
//   · 커리어: 포지션 고정 RTTS(투수 P는 RTTS 투수) · 고교 3경기 → KBO 5경기 심사 → MLB
//   · 못 채우면 잔류·재도전("못하면 못가고") · localStorage 저장
//   · 리그 배율(15차 강화): 고교 구속×0.84·변화구/제구×0.82·타자 파워/컨택×0.85·수비/주력×0.86
//     / KBO ×1.00 / MLB 구속×1.12·변화구/제구×1.14·타자 파워/컨택×1.12·수비/주력×1.10
//     (바로 한 판은 항상 ×1.00 = 기존 밸런스 그대로)
// ═════════════════════════════════════════════════════════════
const CAREER_KEY = "baseball3d_v26_career";
const CAREER_POS = ["SS", "2B", "3B", "1B", "LF", "CF", "RF", "P", "C"];
const CAREER_POS_NAME = { SS: "유격수", "2B": "2루수", "3B": "3루수", "1B": "1루수", LF: "좌익수", CF: "중견수", RF: "우익수", P: "투수", C: "포수" };
const CAREER_LEAGUES = {
  // 15차: 리그별 상대 수준 격차 강화 — pitch(구속) · brk(변화구/제구) · contact(상대 타자 컨택) · power(상대 타자 파워) · field(수비) · run(주력)
  hs:  { key: "hs",  name: "고교야구", short: "고교", next: "kbo", games: 3, pitch: 0.84, brk: 0.82, contact: 0.85, power: 0.85, field: 0.86, run: 0.86, goal: "KBO 드래프트", promo: "KBO 드래프트 지명", fail: "KBO 드래프트 미지명", stay: "고교야구 잔류" },
  kbo: { key: "kbo", name: "KBO 리그", short: "KBO",  next: "mlb", games: 5, pitch: 1.00, brk: 1.00, contact: 1.00, power: 1.00, field: 1.00, run: 1.00, goal: "MLB 포스팅", promo: "MLB 포스팅 진출", fail: "MLB 포스팅 불발", stay: "KBO 리그 잔류" },
  mlb: { key: "mlb", name: "MLB",     short: "MLB",  next: null,  games: 0, pitch: 1.12, brk: 1.14, contact: 1.12, power: 1.12, field: 1.10, run: 1.10, goal: "", promo: "", fail: "", stay: "" }
};
// ── 5차: 선수 스텟 상수 (야수 6대 스텟 · 투수 4대 스텟, 범위 30~99, 기준 60 = ×1.00) ──
const CAREER_STAT_BASE = 60, CAREER_STAT_MIN = 30, CAREER_STAT_MAX = 99;
const CAREER_STAT_KEYS = { P: ["vel", "ctl", "brk", "sta"], DEF: ["con", "pow", "spd", "arm", "fld", "eye"] };
const CAREER_STAT_LABEL = { con: "컨택", pow: "파워", spd: "주력", arm: "어깨", fld: "수비", eye: "선구안", vel: "구속", ctl: "제구", brk: "변화구", sta: "체력" };
const CAREER_STAT_WEIGHTS = { P: { vel: 0.30, ctl: 0.28, brk: 0.24, sta: 0.18 }, DEF: { con: 0.22, pow: 0.20, spd: 0.14, arm: 0.13, fld: 0.19, eye: 0.12 } };
const CAREER_CORE_STATS = { P: ["vel", "ctl"], C: ["fld", "arm"], SS: ["fld", "arm"], "2B": ["fld", "arm"], "3B": ["fld", "arm"], "1B": ["pow", "con"], LF: ["spd", "fld"], CF: ["spd", "fld"], RF: ["spd", "fld"] };
// 고교 신입 시작값 (포지션 특성 반영 · 48~59 · 시작 OVR 54~55 → S등급 성장 시 OVR 60+ 로 KBO 지명 가능)
const CAREER_START_STATS = {
  SS: { con: 56, pow: 51, spd: 57, arm: 58, fld: 58, eye: 53 },
  "2B": { con: 56, pow: 50, spd: 56, arm: 53, fld: 57, eye: 55 },
  "3B": { con: 54, pow: 57, spd: 50, arm: 59, fld: 54, eye: 52 },
  "1B": { con: 56, pow: 58, spd: 48, arm: 54, fld: 54, eye: 53 },
  LF: { con: 54, pow: 57, spd: 56, arm: 54, fld: 54, eye: 52 },
  CF: { con: 53, pow: 52, spd: 59, arm: 54, fld: 56, eye: 52 },
  RF: { con: 55, pow: 56, spd: 53, arm: 58, fld: 53, eye: 52 },
  C: { con: 54, pow: 54, spd: 48, arm: 58, fld: 58, eye: 53 },
  P: { vel: 56, ctl: 54, brk: 52, sta: 55 }
};
const CAREER_GRADE_KEYS = ["S", "A", "B", "C", "D", "E", "F"];
const CAREER_GRADE_GROWTH = { S: 5, A: 4, B: 3, C: 2, D: 1, E: 0, F: 0 };   // 전체 스텟 성장 (S는 핵심 2스텟 추가 +1)
const CAREER_OVR_REQ = { hs: 60, kbo: 82 };                                   // 15차: 승급/영입 필수 실력(OVR) — 고교 60 · KBO→MLB 포스팅 72→82 대폭 상향
const CAREER_MLB_SEASONS = 3;                                                 // 15차: MLB 포스팅 자격 — 최소 KBO 3시즌 이상
const CAREER_MLB_GRADES = ["S", "A"];                                         // 15차: MLB 포스팅 자격 — 시즌 평가 S 또는 최상위 A급
const CAREER_HS_YEARS = 3;                                                    // 9차: 고교 3년제(1학년 → 2학년 → 3학년 졸업 KBO 드래프트) · 고교는 이적 없음
const CAREER_MLB_SEASON = 5;                                                  // MLB는 5경기마다 1년(연차) 결산
const CAREER_MAX_HISTORY = 12;


function careerClub(id) {
  for (const k in CAREER_CLUBS) { const arr = CAREER_CLUBS[k]; for (let i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; }
  return null;
}
function careerClubName(id) { const c = careerClub(id); return c ? c.name : "—"; }
function careerClubShort(id) { const c = careerClub(id); return c ? c.short : "—"; }
function careerClubColor(id) { const c = careerClub(id); return c ? c.color : "#94a3b8"; }
function careerDefaultClub(league) {
  const want = CAREER_DEFAULT_CLUB[league]; const wc = careerClub(want);
  if (wc && wc.league === league) return want;
  const arr = CAREER_CLUBS[league] || []; return arr.length ? arr[0].id : "";
}

let career = null;        // 저장된 커리어 (S.career와 같은 객체)
let careerResult = null;  // 마지막 커리어 경기 심사 결과
let titlePanel = null;    // 열린 타이틀 패널 키
let titleT = 0;           // 타이틀 카메라 회전 시간
let setupPos = "SS";
let setupClub = CAREER_DEFAULT_CLUB.hs;   // 5차: 고교 신입 소속 학교

// 7차: 타격 기록(ab·h·b2·b3·hr·rbi·bb·so) 추가 — 옛 세이브는 careerSanitize.fill이 0으로 자동 마이그레이션
function zeroCareerStats() { return { games: 0, po: 0, a: 0, errors: 0, dp: 0, great: 0, stealsCaught: 0, ofAssist: 0, outs: 0, runs: 0, hits: 0, k: 0, wins: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, bb: 0, so: 0 }; }
function newCareer(name, pos, club) {
  const p = (CAREER_POS.indexOf(pos) >= 0 ? pos : "SS");
  const cb = careerClub(club);
  const cid = (cb && cb.league === "hs") ? club : careerDefaultClub("hs");
  return { v: 2, active: true, name: name || "박선우", pos: p, league: "hs", club: cid, year: 1, ageBase: 16,
    stats: defaultCareerStats(p), history: [], lastGrade: null, lastScore: null, lastYear: null, pending: null,
    games: 0, kboSeasons: 0, season: zeroCareerStats(), total: zeroCareerStats(), badges: [], goals: {}, promos: 0, fails: 0,
    salary: 0, training: null, contract: null, military: { status: "none", seasonsLeft: 0, defer: false, warn: false, forced: false, agTries: 0, agLastYear: 0, log: [] },
    kneelThrowUnlocked: false,   // 13차: 향후 커리어 훈련 '앉아서 송구' 해금 훅 (기본 false — 아직 해금 방법 없음, 기상 중 빠른 송구를 무릎 송구로 잇는 자리)
    community: [], commFlags: [], standings: null, streak: { type: null, n: 0 }, lastGame: null };
}
function careerSanitize(c) {
  if (!c || typeof c !== "object" || !c.active || !CAREER_LEAGUES[c.league]) return null;
  if (CAREER_POS.indexOf(c.pos) < 0) c.pos = "SS";
  c.name = String(c.name == null ? "박선우" : c.name).replace(/[<>"&]/g, "").trim().slice(0, 8) || "박선우";
  const fill = (dst, src) => { const z = zeroCareerStats(); for (const k in z) dst[k] = Math.max(0, Math.floor(Number(src && src[k]) || 0)); dst.games = Math.min(dst.games, 999); return dst; };
  c.season = fill(c.season || {}, c.season); c.total = fill(c.total || {}, c.total);
  c.games = Math.max(0, Math.min(99, Math.floor(Number(c.games) || 0)));
  if (!Array.isArray(c.badges)) c.badges = [];
  if (!c.goals || typeof c.goals !== "object") c.goals = {};
  c.promos = Math.max(0, Math.floor(Number(c.promos) || 0)); c.fails = Math.max(0, Math.floor(Number(c.fails) || 0));
  // ── 5차 마이그레이션: 스텟 없는 옛 세이브 → 포지션 기본 스텟 자동 초기화 · 연차 · 클럽 · 히스토리 ──
  c.stats = normalizeCareerStats(c.pos, c.stats);
  c.year = Math.max(1, Math.min(99, Math.floor(Number(c.year) || 1)));
  // 9차: 나이 기준(새 커리어 고교 1학년 17세 = ageBase 16 + 연차) — 기존 프로 세이브는 옛 기준(18 + 연차) 유지
  if (c.ageBase == null || !isFinite(Number(c.ageBase))) c.ageBase = (c.league === "hs") ? 16 : 18;
  c.ageBase = Number(c.ageBase);
  if (!c.club || !careerClub(c.club) || careerClub(c.club).league !== c.league) c.club = careerDefaultClub(c.league);
  if (!Array.isArray(c.history)) c.history = [];
  c.history = c.history.filter((h) => h && CAREER_LEAGUES[h.league]).slice(-CAREER_MAX_HISTORY).map((h) => ({
    year: Math.max(1, Math.floor(Number(h.year) || 1)), league: h.league,
    club: (h.club && careerClub(h.club)) ? h.club : careerDefaultClub(h.league),
    grade: CAREER_GRADE_KEYS.indexOf(h.grade) >= 0 ? h.grade : "E",
    score: Math.max(0, Math.min(100, Math.floor(Number(h.score) || 0))),
    ovr: Math.max(30, Math.min(99, Math.floor(Number(h.ovr) || 50))),
    delta: Math.max(-9, Math.min(9, Math.floor(Number(h.delta) || 0))),
    verdict: String(h.verdict || ""), ok: !!h.ok, next: h.next || null, nextName: h.nextName || null,
    era: h.era != null ? Number(h.era) : null, k: h.k != null ? Number(h.k) : null, fpct: h.fpct != null ? Number(h.fpct) : null
  }));
  // 15차: KBO 완료 시즌 수(MLB 포스팅 자격) — 옛 세이브는 history의 kbo 시즌 수로 자동 마이그레이션
  c.kboSeasons = Math.max(0, Math.floor(Number(c.kboSeasons) || 0));
  if (c.history.length) c.kboSeasons = Math.max(c.kboSeasons, c.history.filter(function (h) { return h && h.league === "kbo"; }).length);
  const last = c.history.length ? c.history[c.history.length - 1] : null;
  c.lastGrade = CAREER_GRADE_KEYS.indexOf(c.lastGrade) >= 0 ? c.lastGrade : (last ? last.grade : null);
  c.lastScore = c.lastScore == null ? (last ? last.score : null) : Math.max(0, Math.min(100, Math.floor(Number(c.lastScore) || 0)));
  c.lastYear = c.lastYear == null ? (last ? last.year : null) : Math.max(1, Math.floor(Number(c.lastYear) || 1));
  if (!c.pending || typeof c.pending !== "object" || !c.pending.seasonEnd || !Array.isArray(c.pending.offers)) c.pending = null;
  else if (c.pending.chosen === undefined) c.pending.chosen = null;
  // 9차: 고교 3년제 마이그레이션 — 고교 pending은 1·2학년 '진급'만 / 3학년 졸업만 KBO 드래프트 · 다른 고교 이적 오퍼는 제거
  if (c.league === "hs" && c.pending) {
    const p = c.pending;
    p.year = Math.max(1, Math.floor(Number(p.year) || 1));
    const sameSchool = careerStayOption(c);
    if (p.year < CAREER_HS_YEARS) {
      p.verdict = "advance"; p.nextGrade = p.year + 1; p.offers = []; p.stayOption = sameSchool; p.to = null; p.chosen = null;
    } else {
      const keep = (p.verdict === "promoted") ? p.offers.filter(function (x) { return x && x.league === "kbo"; }) : [];
      if (keep.length) { p.verdict = "promoted"; p.offers = keep; p.to = "kbo"; p.stayOption = null; }
      else { p.verdict = "undrafted"; p.offers = []; p.stayOption = sameSchool; p.to = null; }
    }
  }
  // ── 6차 마이그레이션: 연봉·집중 훈련·병역·커뮤니티·순위표·계약·최근 경기 ──
  c.salary = Math.max(0, Math.round(Number(c.salary) || 0));
  c.training = (c.training && careerTrainingOption(c.pos, c.training).key !== "none") ? careerTrainingOption(c.pos, c.training).key : null;
  if (!c.military || typeof c.military !== "object") c.military = { status: "none", seasonsLeft: 0, defer: false, warn: false, forced: false, agTries: 0, agLastYear: 0, log: [] };
  careerMil(c);
  if (!Array.isArray(c.community)) c.community = [];
  c.community = c.community.filter(function (x) { return x && typeof x === "object" && x.title; }).slice(0, 24).map(function (p) {
    return { id: String(p.id || ("c" + Math.floor(Math.random() * 1e9))), src: String(p.src || "엠팍"), srcCls: p.srcCls || careerCommSrcCls(p.src || "엠팍"), tag: String(p.tag || "잡담"),
      title: String(p.title).slice(0, 120), body: String(p.body || "").slice(0, 300), time: String(p.time || "방금 전"), likes: Math.max(0, Math.floor(Number(p.likes) || 0)),
      comments: Array.isArray(p.comments) ? p.comments.map(function (s) { return String(s).slice(0, 120); }).slice(0, 5) : [] };
  });
  if (!Array.isArray(c.commFlags)) c.commFlags = [];
  c.commFlags = c.commFlags.map(String).slice(-80);
  if (!c.standings || typeof c.standings !== "object" || !Array.isArray(c.standings.teams) || !Array.isArray(c.standings.schedule)) c.standings = null;
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  c.contract = (c.contract && typeof c.contract === "object") ? { years: Math.max(1, Math.floor(Number(c.contract.years) || 1)), startYear: Math.max(1, Math.floor(Number(c.contract.startYear) || 1)), salary: Math.max(0, Math.round(Number(c.contract.salary) || 0)) } : null;
  c.lastGame = (c.lastGame && typeof c.lastGame === "object") ? c.lastGame : null;
  c.kneelThrowUnlocked = !!c.kneelThrowUnlocked;   // 13차: 옛 세이브는 false 로 자동 마이그레이션
  c.v = 2;
  return c;
}
function loadCareer() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CAREER_KEY) || "null");
    const wasOld = !!(parsed && (parsed.v !== 2 || !parsed.stats || !parsed.club || !parsed.year || !Array.isArray(parsed.history)));
    const c = careerSanitize(parsed);
    if (c && wasOld) {
      try { localStorage.setItem(CAREER_KEY, JSON.stringify(c)); } catch (e) {}   // 옛 세이브 자동 마이그레이션 저장
    }
    return c;
  } catch (e) { return null; }
}
function saveCareer() {
  try { if (career) localStorage.setItem(CAREER_KEY, JSON.stringify(career)); else localStorage.removeItem(CAREER_KEY); } catch (e) {}
}

// ── 5차: 선수 스텟 · OVR · 플레이 배율 ───────────────────────
function careerStatKeys(pos) { return pos === "P" ? CAREER_STAT_KEYS.P : CAREER_STAT_KEYS.DEF; }
function defaultCareerStats(pos) {
  const src = CAREER_START_STATS[pos] || CAREER_START_STATS.SS;
  const keys = careerStatKeys(pos); const out = {};
  keys.forEach((k) => { out[k] = clamp(Math.floor(Number(src[k]) || 50), CAREER_STAT_MIN, CAREER_STAT_MAX); });
  return out;
}
function normalizeCareerStats(pos, stats) {
  const src = (stats && typeof stats === "object") ? stats : null;
  const base = CAREER_START_STATS[pos] || CAREER_START_STATS.SS;
  const keys = careerStatKeys(pos); const out = {};
  keys.forEach((k) => { const v = (src && src[k] != null) ? Number(src[k]) : Number(base[k]); out[k] = clamp(Math.round(isFinite(v) ? v : 50), CAREER_STAT_MIN, CAREER_STAT_MAX); });
  return out;
}
function careerOvrFor(pos, stats) {
  const w = pos === "P" ? CAREER_STAT_WEIGHTS.P : CAREER_STAT_WEIGHTS.DEF; let sum = 0, ws = 0;
  for (const k in w) { const v = Number(stats && stats[k]); sum += clamp(isFinite(v) ? v : CAREER_STAT_BASE, CAREER_STAT_MIN, CAREER_STAT_MAX) * w[k]; ws += w[k]; }
  return clamp(Math.round(sum / (ws || 1)), CAREER_STAT_MIN, CAREER_STAT_MAX);
}
function careerOvr(c) { return careerOvrFor(c ? c.pos : "SS", c && c.stats); }
function careerOvrGrade(ovr) { return ovr >= 90 ? "S" : ovr >= 80 ? "A" : ovr >= 72 ? "B" : ovr >= 64 ? "C" : ovr >= 56 ? "D" : ovr >= 48 ? "E" : "F"; }
function careerGradeClass(g) { return "g-" + String(g || "F").toLowerCase(); }
// 스텟 → 플레이 배율: 기준 60 = ×1.00 · 1점당 ±0.005 (45→×0.925 · 80→×1.10 · 99→×1.195, 0.85~1.195 범위)
// ★ 커리어 경기(S.careerOn === true)에서만 적용 · '바로 한 판'은 항상 정확히 ×1.000 (기존 밸런스 무변경)
function careerStatVal(k) {
  if (!(S.careerOn && S.career && S.career.stats)) return CAREER_STAT_BASE;
  const v = Number(S.career.stats[k]);
  return isFinite(v) ? clamp(v, CAREER_STAT_MIN, CAREER_STAT_MAX) : CAREER_STAT_BASE;
}
function careerStatMul(k) {
  if (!(S.careerOn && S.career && S.career.stats)) return 1;
  const v = Number(S.career.stats[k]);
  if (!isFinite(v)) return 1;
  return clamp(1 + (clamp(v, CAREER_STAT_MIN, CAREER_STAT_MAX) - CAREER_STAT_BASE) * 0.005, 0.85, 1.195);
}
// 커리어 타석(시뮬레이션) — 내 타석에 컨택·파워·선구안 반영
function careerIsUserBatter(bat) {
  if (!bat || !(S.careerOn && S.career) || S.mode !== "rtts" || S.rttsPos === "P") return false;
  if (battingTeam() !== "home") return false;
  if (S.rttsPos === "C") return bat === TEAMS.home.lineup[8];
  const i = RTTS_FIELD_IDX[S.rttsPos];
  if (!(i >= 0 && i < FIELDER_POS_NAMES.length)) return false;
  return bat === lineupEntry(TEAMS.home, FIELDER_POS_NAMES[i]);
}
function careerBatSimRoll(r) {
  if (!(S.careerOn && S.career && S.career.stats)) return r;
  const con = careerStatVal("con"), eye = careerStatVal("eye"), pow = careerStatVal("pow");
  const hitF = clamp(1 - ((con - 60) * 0.0030 + (eye - 60) * 0.0018), 0.62, 1.40);   // 컨택·선구안↑ → r↓ → 안타·볼넷↑
  let r2 = r * hitF;
  if (r2 > 0.085 && r2 < 0.82) {   // 파워↑ → 장타(2루타·3루타·홈런) 경계 확장
    const pm = clamp(1 - (pow - 60) * 0.0022, 0.84, 1.12);
    r2 = 0.085 + (r2 - 0.085) * pm;
  }
  return clamp(r2, 0.0005, 0.9995);
}

// ── 5차: 시즌(1년) S~F 평가 · 스텟 성장 ───────────────────────
function careerSeasonLen(c) { return c.league === "mlb" ? CAREER_MLB_SEASON : CAREER_LEAGUES[c.league].games; }
function careerGradeOfScore(score) { return score >= 92 ? "S" : score >= 82 ? "A" : score >= 72 ? "B" : score >= 62 ? "C" : score >= 52 ? "D" : score >= 42 ? "E" : "F"; }
// 0~100점: 야수 = 수비율30 + 처리25 + 실책억제15 + 빅플레이20 + 호수비10 (수비 35%) + 타격(타율·장타율·홈런) 65% / 투수 = 방어율35 + 탈삼진25 + 승리15 + 피안타15 + 이닝10
function careerScoreSeason(league, pos, s) {
  const isP = pos === "P"; let score = 0; const detail = [];
  if (isP) {
    const out = Math.max(0, (s && s.outs) || 0), games = Math.max(1, (s && s.games) || 1);
    const era = out > 0 ? (s.runs || 0) * 27 / out : 9.99;
    const eraPts = out > 0 ? clamp((6.0 - era) / 4.5, 0, 1) * 35 : 0;
    const kTarget = league === "hs" ? 5 : league === "kbo" ? 7 : 12;
    const wTarget = league === "mlb" ? 3 : 2;
    const kPts = clamp(((s && s.k) || 0) / kTarget, 0, 1) * 25;
    const wPts = clamp(((s && s.wins) || 0) / wTarget, 0, 1) * 15;
    const hpg = ((s && s.hits) || 0) / Math.max(1, out / 9);
    const hitPts = clamp(1 - (hpg - 1.5) / 2.5, 0, 1) * 15;
    const outsPts = clamp(out / (games * 9), 0, 1) * 10;
    score = eraPts + kPts + wPts + hitPts + outsPts;
    detail.push("방어율 " + (out > 0 ? era.toFixed(2) : "—"), "탈삼진 " + ((s && s.k) || 0), "승 " + ((s && s.wins) || 0), "피안타 " + ((s && s.hits) || 0));
  } else {
    const poA = ((s && s.po) || 0) + ((s && s.a) || 0), err = (s && s.errors) || 0;
    const fp = (poA + err) > 0 ? poA / (poA + err) : 0.75;
    const fpPts = clamp((fp - 0.78) / 0.22, 0, 1) * 30;
    const poTarget = league === "hs" ? 6 : league === "kbo" ? 10 : 15;
    const poPts = clamp(poA / poTarget, 0, 1) * 25;
    const errPts = err === 0 ? 15 : err === 1 ? 9 : err === 2 ? 4 : 0;
    const big = ((s && s.dp) || 0) + ((s && s.ofAssist) || 0) + ((s && s.stealsCaught) || 0);
    const bigTarget = league === "hs" ? 1 : league === "kbo" ? 2 : 3;
    const bigPts = clamp(big / bigTarget, 0, 1) * 20;
    const greatPts = clamp(((s && s.great) || 0) * 4, 0, 10);
    const defScore = fpPts + poPts + errPts + bigPts + greatPts;
    score = defScore;
    detail.push("수비율 " + ((poA + err) > 0 ? fpctText(fp) : "—"), "처리 " + poA, "실책 " + err, "빅플레이 " + big, "호수비 " + ((s && s.great) || 0));
    // 7차→8차: 타격 기록(타율·장타율·홈런) 반영 비중을 수비 35% + 타격 65%로 조정(유진님 지시) — 타석 기록이 없는 옛 세이브·투수는 기존 수비 100% 그대로
    const ab = Math.max(0, (s && s.ab) || 0);
    if (ab > 0) {
      const hh = Math.max(0, (s && s.h) || 0), d2 = Math.max(0, (s && s.b2) || 0), d3 = Math.max(0, (s && s.b3) || 0), hrr = Math.max(0, (s && s.hr) || 0);
      const avg = hh / ab; const slg = ((hh - d2 - d3 - hrr) + 2 * d2 + 3 * d3 + 4 * hrr) / ab;
      const avgPts = clamp((avg - 0.180) / 0.150, 0, 1) * 40;
      const slgPts = clamp((slg - 0.250) / 0.300, 0, 1) * 35;
      const hrTarget = league === "hs" ? 1 : 2;
      const hrPts = clamp(hrr / hrTarget, 0, 1) * 25;
      const batScore = avgPts + slgPts + hrPts;
      score = defScore * 0.35 + batScore * 0.65;
      detail.push("타율 " + avg.toFixed(3).replace(/^0/, "") + " · 장타율 " + slg.toFixed(3).replace(/^0/, "") + " · " + hh + "안타 " + hrr + "홈런");
    }
  }
  score = clamp(Math.round(score), 0, 100);
  return { score: score, grade: careerGradeOfScore(score), detail: detail.join(" · ") };
}
// S: 전체 +5 (핵심 2스텟 +6) · A +4 · B +3 · C +2 · D +1 · E ±0 · F: 핵심 2스텟 -1 (최하 30)
function careerApplySeasonGrowth(c, grade, trainingKey) {
  const keys = careerStatKeys(c.pos), core = CAREER_CORE_STATS[c.pos] || [];
  const base = CAREER_GRADE_GROWTH[grade] || 0;
  const tKey = trainingKey || c.training || "none";
  const tBonus = (typeof careerTrainingBonus === "function") ? careerTrainingBonus(c.pos, tKey) : {};   // 6차: 집중 훈련 보너스 (특화 +2~+3 · 균형 +1씩), 미선택이면 0
  const growth = {};
  keys.forEach((k) => {
    const before = c.stats[k];
    let delta = base;
    if (grade === "S" && core.indexOf(k) >= 0) delta += 1;
    if (grade === "F") delta = core.indexOf(k) >= 0 ? -1 : 0;
    const gradeAfter = clamp(before + delta, CAREER_STAT_MIN, CAREER_STAT_MAX);
    const bonus = Math.max(0, tBonus[k] || 0);
    const after = clamp(gradeAfter + bonus, CAREER_STAT_MIN, CAREER_STAT_MAX);
    c.stats[k] = after;
    growth[k] = { before: before, after: after, delta: after - before, bonus: after - gradeAfter };
  });
  return growth;
}
function careerOvrReqRow(league, ovr) {
  const need = CAREER_OVR_REQ[league]; if (need == null) return null;
  return { label: "실력(OVR)", cur: String(ovr), target: "≥ " + need, ok: ovr >= need, pct: clamp(ovr / need, 0, 1), ovr: true };
}
// 15차: KBO 완료 시즌 수 · 현재 연차(진행 중이거나 방금 끝난 시즌 포함)
function careerKboSeasons(c) { return c ? Math.max(0, Math.floor(Number(c.kboSeasons) || 0)) : 0; }
function careerKboSeasonNo(c) {
  if (!c) return 0;
  const done = careerKboSeasons(c);
  const pendKbo = !!(c.pending && c.pending.seasonEnd && c.pending.from === "kbo");
  return done + (pendKbo ? 0 : 1);
}

// ── 5차: 클럽 오퍼 · 잔류/이적/입단 선택 ───────────────────────
function careerMakeOffers(league, excludeId, n) {
  if (league === "hs") return [];   // 9차: 고등학교는 이적 없음 — 타 학교 오퍼 0개
  const pool = (CAREER_CLUBS[league] || []).filter((x) => x.id !== excludeId);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  const k = Math.max(0, Math.min(n == null ? 3 : n, pool.length));
  return pool.slice(0, k).map((x) => ({ id: x.id, league: x.league, name: x.name, short: x.short, region: x.region, tag: x.tag, color: x.color }));
}
function careerStayOption(c) {
  const cb = careerClub(c.club);
  return { id: c.club, league: c.league, name: careerClubName(c.club), short: careerClubShort(c.club), region: cb ? cb.region : "", tag: "현 소속 잔류", color: careerClubColor(c.club), stay: true };
}
function careerClubTitleText(o) {
  if (!o) return "";
  if (o.verdict === "advance") return "고교 " + (Math.min(CAREER_HS_YEARS, (o.year || 1) + 1)) + "학년 진급 — 현 소속 고교에서 계속 뛰기";
  if (o.verdict === "undrafted") return "드래프트 미지명 — 현 소속 고교에서 재도전";
  if (o.verdict === "promoted") return o.from === "hs" ? "KBO 드래프트 지명 — 입단할 구단을 선택하세요" : "MLB 영입 오퍼 — 입단할 구단을 선택하세요";
  return "1년 계약 만료 — 재계약(잔류) 또는 이적 계약서를 선택하세요";
}
function careerClubOptionsHtml(o) {
  if (!o || !Array.isArray(o.offers)) return "";
  const opts = [];
  const isBig = o.verdict === "promoted";
  const hsGo = (o.verdict === "advance" || o.verdict === "undrafted");   // 9차: 고교 진급·재도전(같은 학교)만 — 타 학교 이적 카드 없음
  const card = (x, kind) => {
    if (hsGo) {
      const nextG = Math.min(CAREER_HS_YEARS, (o.year || 1) + 1);
      const retry = o.verdict === "undrafted";
      const tagTxt = retry ? "재도전" : "진급";
      const mainTxt = retry ? "드래프트 재도전 시즌" : ("고교 " + nextG + "학년");
      const signTxt = retry ? "🔁 드래프트 재도전 시작" : ("🎓 " + nextG + "학년 진급 ▶");
      return `<button class="club-opt contract" data-club="${commEsc(x.id)}" data-kind="advance" type="button">` +
        `<span class="co-top"><i class="co-dot" style="background:${x.color || careerClubColor(x.id)}"></i><b class="co-name">${commEsc(x.name)}</b><span class="co-tag stay">${tagTxt}</span></span>` +
        `<span class="co-terms"><span>현 소속 고교 유지</span><span>다음 <b>${mainTxt}</b></span><span>고교는 이적 없음</span></span>` +
        `<span class="co-eval">“${commEsc(retry ? "졸업 후 재도전 — 다음 시즌 결산 때 다시 KBO 신인 드래프트" : "1·2학년은 진급만 · 3학년 졸업 결산 때 KBO 드래프트")}”</span>` +
        `<span class="co-sign">${signTxt}</span></button>`;
    }
    if (typeof careerDecorateOffer === "function") careerDecorateOffer(o, x, kind);   // 6차: 계약 기간 · 연봉 · 팀 순위 · 구단 평가
    const label = kind === "stay" ? "재계약 서명" : (kind === "promote" ? "영입 계약서 서명" : "계약서 서명 (이적)");
    const tagTxt = kind === "stay" ? "재계약" : (kind === "promote" ? (o.from === "hs" ? "드래프트 지명" : "영입") : "이적");
    const tagCls = kind === "stay" ? " stay" : (kind === "promote" ? " big" : "");
    const sal = (x.salary > 0) ? (careerSalaryText(x.salary) + "원") : "—";
    const rank = x.rank ? (x.rank + "위") : "—";
    return `<button class="club-opt contract" data-club="${commEsc(x.id)}" data-kind="${kind}" type="button">` +
      `<span class="co-top"><i class="co-dot" style="background:${x.color || careerClubColor(x.id)}"></i><b class="co-name">${commEsc(x.name)}</b><span class="co-tag${tagCls}">${tagTxt}</span></span>` +
      `<span class="co-terms"><span>기간 <b>${Math.max(1, Math.floor(Number(x.years) || 1))}년</b></span><span>연봉 <b>${sal}</b></span><span>팀 순위 <b>${rank}</b></span></span>` +
      `<span class="co-eval">“${commEsc(x.evalLine || x.tag || "전통의 명문 구단")}”</span>` +
      `<span class="co-sign">✍️ ${label}</span></button>`;
  };
  o.offers.forEach((x) => opts.push(card(x, isBig ? "promote" : "transfer")));
  if (o.stayOption) opts.push(card(o.stayOption, hsGo ? "advance" : "stay"));
  return opts.join("");
}
function careerChooseClub(clubId) {
  const c = career || S.career; if (!c || !c.pending) return null;
  const out = c.pending;
  if (!out.seasonEnd) return null;   // 9차: 클럽 선택은 1년(시즌 결산) 때만
  let opt = null;
  if (out.stayOption && out.stayOption.id === clubId) opt = out.stayOption;
  if (!opt && Array.isArray(out.offers)) for (let i = 0; i < out.offers.length; i++) if (out.offers[i].id === clubId) opt = out.offers[i];
  if (!opt) return null;
  const fromId = c.club, fromLeague = c.league, fromName = careerClubName(fromId);
  const hsGo = fromLeague === "hs" && (out.verdict === "advance" || out.verdict === "undrafted");   // 9차: 고교 진급·재도전은 같은 학교만
  const promoted = out.verdict === "promoted" && opt.league !== fromLeague;
  // 9차: 고교 3년제 가드 — 고교에서는 같은 학교 진급/재도전 또는(3학년 졸업·조건 충족 시) KBO 드래프트 입단만 허용
  if (fromLeague === "hs") {
    if (hsGo) { if (!opt.stay || opt.id !== fromId || opt.league !== "hs") return null; }
    else if (promoted) { if (opt.league !== "kbo") return null; }
    else return null;
  }
  if (promoted) {
    c.league = opt.league;
    c.promos = (c.promos || 0) + 1;
    const badge = c.league === "kbo" ? "KBO 드래프트 지명" : "MLB 영입 오퍼";
    if (c.badges.indexOf(badge) < 0) c.badges.push(badge);
  } else if (!hsGo && opt.league && opt.league !== c.league) c.league = opt.league;
  if (!hsGo) c.club = opt.id;   // 진급·재도전은 소속 고교 그대로
  // 6차: 계약서 — 연봉 · 계약 기간 · 순위표 새 시즌 준비
  const kind = promoted ? "promote" : (hsGo ? "advance" : (opt.id !== fromId ? "transfer" : "stay"));
  if (typeof careerDecorateOffer === "function" && !hsGo) careerDecorateOffer(out, opt, kind);
  const optSalary = hsGo ? 0 : Math.max(0, Math.round(Number(opt.salary) || 0));
  const optYears = Math.max(1, Math.min(6, Math.floor(Number(opt.years) || 1)));
  if (!hsGo) {
    c.salary = optSalary;
    c.contract = { years: optYears, startYear: c.year || 1, salary: optSalary, club: opt.id };
  }
  c.standings = null;   // 새 소속·새 시즌 순위표/일정 재생성
  const nextG = Math.min(CAREER_HS_YEARS, (out.year || 1) + 1);
  const chosen = { id: opt.id, league: opt.league, name: opt.name, color: opt.color || careerClubColor(opt.id), fromId: fromId, fromName: fromName, fromLeague: fromLeague,
    moved: !hsGo && opt.id !== fromId, promoted: promoted, kind: kind, years: optYears, salary: optSalary, retry: out.verdict === "undrafted",
    text: promoted ? ("입단 완료: " + fromName + " → " + opt.name + " (" + CAREER_LEAGUES[opt.league].name + ")")
      : hsGo ? (out.verdict === "undrafted" ? ("드래프트 재도전: " + opt.name) : ("고교 " + nextG + "학년 진급: " + opt.name))
      : (opt.id !== fromId ? ("이적 완료: " + fromName + " → " + opt.name) : ("잔류: " + opt.name)) };
  out.chosen = chosen;
  if (Array.isArray(c.history) && c.history.length) { const h = c.history[c.history.length - 1]; h.next = opt.id; h.nextName = opt.name; }
  c.pending = null;
  if (S.career) S.career = c;
  // 6차: 계약서 서명 속보를 커뮤니티에 추가 (고교 진급·재도전은 계약서가 아님)
  if (typeof careerCommAdd === "function") {
    if (hsGo) {
      careerCommAdd(c, { src: "뉴스", tag: out.verdict === "undrafted" ? "드래프트" : "진급",
        title: out.verdict === "undrafted" ? (c.name + ", KBO 드래프트 미지명… " + opt.name + "에서 재도전") : (c.name + ", " + opt.name + " 고교 " + nextG + "학년 진급"),
        body: out.verdict === "undrafted" ? "졸업 후에도 야구를 이어간다. 다음 시즌 결산에서 다시 KBO 신인 드래프트에 도전한다." : "고교 " + nextG + "학년 시즌을 시작한다. 고교는 이적 없이 졸업까지 한 학교에서 뛴다.",
        comments: out.verdict === "undrafted" ? ["꼭 다시 도전하자", "내년에 지명 가자"] : ["고교 " + nextG + "학년 기대된다", "졸업 드래프트 가자"] });
    } else {
      careerCommAdd(c, { src: "뉴스", tag: "속보", title: "속보: " + c.name + " " + opt.name + " 계약서 서명!",
        body: (promoted ? (fromName + " → " + opt.name + " " + (opt.league === "kbo" ? "KBO" : "MLB") + " 입단. ") : (opt.id !== fromId ? (fromName + "에서 " + opt.name + "으로 이적. ") : (opt.name + " 잔류. "))) +
          "계약 기간 " + optYears + "년 · 연봉 " + (optSalary > 0 ? careerSalaryText(optSalary) + "원" : "—") + ". " + (opt.evalLine || opt.tag || ""),
        comments: ["계약서 사인 떴다!!", kind === "stay" ? "잔류가 답이었지" : "새 팀에서 잘하자"] });
    }
  }
  saveCareer();
  return chosen;
}
function careerClubPickFromResult(id) {
  const out = careerResult; if (!out || !out.seasonEnd || out.chosen) return null;
  const chosen = careerChooseClub(id); if (!chosen) return null;
  out.chosen = chosen;
  if (typeof playSound === "function") playSound("nice");
  showCareerResult();
  return chosen;
}
function careerClubPickFromStatus(id) {
  const c = career; if (!c || !c.pending) return null;
  const chosen = careerChooseClub(id); if (!chosen) return null;
  if (careerResult && careerResult.seasonEnd) careerResult.chosen = chosen;
  if (typeof playSound === "function") playSound("nice");
  renderCareerStatus(); refreshTitleUI(); updateCareerHUD();
  return chosen;
}
function leagueCfg() { return (S.careerOn && S.career && CAREER_LEAGUES[S.career.league]) ? CAREER_LEAGUES[S.career.league] : null; }
function leaguePitchMul() { const L = leagueCfg(); return L && L.pitch != null ? L.pitch : 1; }
function leagueBrkMul() { const L = leagueCfg(); return L && L.brk != null ? L.brk : 1; }        // 15차: 변화구/제구 배율
function leagueContactMul() { const L = leagueCfg(); return L && L.contact != null ? L.contact : 1; }   // 15차: 상대 타자 컨택
function leaguePowerMul() { const L = leagueCfg(); return L && L.power != null ? L.power : 1; }
function leagueFieldMul() { const L = leagueCfg(); return L && L.field != null ? L.field : 1; }        // 15차: 수비 스피드
function leagueRunMul() { const L = leagueCfg(); return L && L.run != null ? L.run : 1; }

// ── 커리어 기록 계산 ─────────────────────────────────────────
function careerPoA(s) { return ((s && s.po) || 0) + ((s && s.a) || 0); }
function careerFpct(s) { const d = careerPoA(s) + ((s && s.errors) || 0); return d > 0 ? careerPoA(s) / d : 0; }
function fpctText(v) { return v >= 0.9995 ? "1.000" : v.toFixed(3).replace(/^0/, ""); }
function careerEra(s) { const o = (s && s.outs) || 0; return o > 0 ? ((s.runs || 0) * 27) / o : 0; }
function careerIp(s) { const o = Math.max(0, (s && s.outs) || 0); return Math.floor(o / 3) + "." + (o % 3); }
function careerBigPlays(s) { return ((s && s.dp) || 0) + ((s && s.ofAssist) || 0) + ((s && s.stealsCaught) || 0); }
function reqRowHtml(r) {
  const pct = Math.round(clamp(r.pct == null ? (r.ok ? 1 : 0) : r.pct, 0, 1) * 100);
  return `<div class="req-row${r.ok ? "" : " no"}"><span class="rq-label">${r.label}</span><span class="rq-val">${r.cur}<small>${r.target}</small></span><span class="rq-ok">${r.ok ? "✓" : "✗"}</span><span class="rq-bar"><i style="width:${pct}%"></i></span></div>`;
}
// 리그별 승급(지명/포스팅) 조건 — 시즌 누적 기준
function careerReqs(league, pos, s, ovr, extra) {
  const isP = pos === "P"; const rows = []; const g = (v) => Math.max(0, v || 0);
  if (league === "hs") {
    if (isP) {
      const era = careerEra(s), hasOut = g(s.outs) > 0;
      rows.push({ label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ 4.50", ok: hasOut && era <= 4.50, pct: hasOut ? clamp(4.50 / Math.max(0.01, era), 0, 1) : 0 });
      rows.push({ label: "피안타", cur: String(g(s.hits)), target: "≤ 8", ok: g(s.games) > 0 && g(s.hits) <= 8, pct: clamp(1 - g(s.hits) / 9, 0, 1) });
      rows.push({ label: "탈삼진", cur: String(g(s.k)), target: "≥ 5", ok: g(s.k) >= 5, pct: clamp(g(s.k) / 5, 0, 1) });
    } else {
      const d = careerPoA(s) + g(s.errors), fp = careerFpct(s);
      rows.push({ label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .850", ok: d > 0 && fp >= 0.850 - 1e-9, pct: d > 0 ? clamp(fp / 0.850, 0, 1) : 0 });
      rows.push({ label: "실책(E)", cur: String(g(s.errors)), target: "≤ 2", ok: g(s.errors) <= 2, pct: g(s.errors) <= 2 ? 1 : 0 });
      rows.push({ label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 6", ok: careerPoA(s) >= 6, pct: clamp(careerPoA(s) / 6, 0, 1) });
    }
  } else if (league === "kbo") {
    if (isP) {
      const era = careerEra(s), hasOut = g(s.outs) > 0;
      rows.push({ label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ 3.50", ok: hasOut && era <= 3.50, pct: hasOut ? clamp(3.50 / Math.max(0.01, era), 0, 1) : 0 });
      rows.push({ label: "승리", cur: String(g(s.wins)), target: "≥ 1", ok: g(s.wins) >= 1, pct: clamp(g(s.wins), 0, 1) });
      rows.push({ label: "탈삼진", cur: String(g(s.k)), target: "≥ 7", ok: g(s.k) >= 7, pct: clamp(g(s.k) / 7, 0, 1) });
    } else {
      const d = careerPoA(s) + g(s.errors), fp = careerFpct(s);
      rows.push({ label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .920", ok: d > 0 && fp >= 0.920 - 1e-9, pct: d > 0 ? clamp(fp / 0.920, 0, 1) : 0 });
      rows.push({ label: "실책(E)", cur: String(g(s.errors)), target: "≤ 2", ok: g(s.errors) <= 2, pct: g(s.errors) <= 2 ? 1 : 0 });
      rows.push({ label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 10", ok: careerPoA(s) >= 10, pct: clamp(careerPoA(s) / 10, 0, 1) });
      rows.push({ label: "병살·보살·도루저지", cur: String(careerBigPlays(s)), target: "≥ 2", ok: careerBigPlays(s) >= 2, pct: clamp(careerBigPlays(s) / 2, 0, 1) });
    }
  }
  const orow = (ovr != null && CAREER_OVR_REQ[league] != null) ? careerOvrReqRow(league, ovr) : null;
  // 15차: MLB 포스팅(오퍼) 조건 — KBO 연차(3시즌 이상) · 실력(OVR 82+) · 시즌 등급(S/A) · 세부 지표(AND)
  if (league === "kbo" && (ovr != null || extra)) {
    const cRef = (extra && extra.career) ? extra.career : (career || S.career);
    const kboNo = (extra && extra.kboNo != null) ? extra.kboNo : (cRef ? careerKboSeasonNo(cRef) : 0);
    const gr = (extra && extra.grade) ? extra.grade : ((cRef && cRef.lastGrade) || "—");
    const head = [];
    head.push({ label: "KBO 연차", cur: kboNo + "년차", target: "≥ " + CAREER_MLB_SEASONS + "시즌", ok: kboNo >= CAREER_MLB_SEASONS, pct: clamp(kboNo / CAREER_MLB_SEASONS, 0, 1) });
    if (orow) head.push(orow);
    head.push({ label: "시즌 등급", cur: gr, target: "S / A", ok: CAREER_MLB_GRADES.indexOf(gr) >= 0, pct: CAREER_MLB_GRADES.indexOf(gr) >= 0 ? 1 : (gr === "B" ? 0.6 : (gr === "C" ? 0.4 : 0.2)) });
    return head.concat(rows);
  }
  if (orow) rows.unshift(orow);   // 5차: 실력(OVR) 조건은 승급/영입의 필수(AND) 조건
  return rows;
}
// MLB 진입 후 도전 목표
function careerMlbGoals(c) {
  const isP = c.pos === "P";
  const mk = (key, name, gamesMin, build) => { const rows = build(c.season); return { key: key, name: name, gamesMin: gamesMin, reqs: rows, achieved: (c.games || 0) >= gamesMin && rows.every((r) => r.ok), got: !!c.goals[key] }; };
  if (isP) {
    const eraRow = (lim) => { const s = c.season, hasOut = (s.outs || 0) > 0, era = careerEra(s); return { label: "방어율(실점)", cur: hasOut ? era.toFixed(2) : "—", target: "≤ " + lim.toFixed(2), ok: hasOut && era <= lim, pct: hasOut ? clamp(lim / Math.max(0.01, era), 0, 1) : 0 }; };
    return [
      mk("allStar", "MLB 올스타", 5, () => [eraRow(3.00), { label: "탈삼진", cur: String(c.season.k || 0), target: "≥ 12", ok: (c.season.k || 0) >= 12, pct: clamp((c.season.k || 0) / 12, 0, 1) }]),
      mk("goldGlove", "MLB 골드글러브", 5, () => [eraRow(2.50), { label: "승리", cur: String(c.season.wins || 0), target: "≥ 3", ok: (c.season.wins || 0) >= 3, pct: clamp((c.season.wins || 0) / 3, 0, 1) }])
    ];
  }
  return [
    mk("allStar", "MLB 올스타", 5, () => { const s = c.season, d = careerPoA(s) + (s.errors || 0), fp = careerFpct(s); return [ { label: "수비율(FPCT)", cur: d > 0 ? fpctText(fp) : "—", target: "≥ .960", ok: d > 0 && fp >= 0.960 - 1e-9, pct: d > 0 ? clamp(fp / 0.960, 0, 1) : 0 }, { label: "처리(PO+A)", cur: String(careerPoA(s)), target: "≥ 15", ok: careerPoA(s) >= 15, pct: clamp(careerPoA(s) / 15, 0, 1) } ]; }),
    mk("goldGlove", "MLB 골드글러브", 8, () => [ { label: "실책(E)", cur: String(c.season.errors || 0), target: "≤ 1", ok: (c.season.errors || 0) <= 1, pct: (c.season.errors || 0) <= 1 ? 1 : 0 }, { label: "호수비", cur: String(c.season.great || 0), target: "≥ 3", ok: (c.season.great || 0) >= 3, pct: clamp((c.season.great || 0) / 3, 0, 1) } ])
  ];
}
function careerAddStats(dst, src) { for (const k in dst) if (typeof dst[k] === "number" && typeof src[k] === "number") dst[k] += src[k]; }
// 경기 종료 시 호출: 이번 경기 성적을 시즌·통산에 합산 → 시즌(1년)이 끝나면 S~F 평가·스텟 성장·승급 심사(성적 AND OVR)·클럽 선택 대기
function careerApplyGame(result) {
  const c = S.career; if (!c) return null;
  const L = CAREER_LEAGUES[c.league]; const isP = c.pos === "P";
  const gameNo = c.games || 0;   // 6차: 이번 시즌 몇 번째 경기인지(0-기반) — 순위표/일정 기록용
  const gs = zeroCareerStats(); gs.games = 1;
  if (isP) {
    const topInn = (S.lineScore && S.lineScore.away && S.lineScore.away.length) || 0;
    gs.outs = Math.max(0, Math.min(27, topInn * 3));
    gs.runs = Math.max(0, S.runs.away || 0); gs.hits = Math.max(0, S.hits.away || 0);
    gs.k = Math.max(0, (S.st && S.st.kPitch) || 0);
    gs.wins = (result === "win" || result === "walkoff") ? 1 : 0;
  } else {
    const st = S.rttsStats || {};
    gs.po = st.po || 0; gs.a = st.a || 0; gs.errors = st.errors || 0; gs.dp = st.dp || 0; gs.great = st.great || 0; gs.stealsCaught = st.stealsCaught || 0; gs.ofAssist = st.ofAssist || 0;
    // 7차: 하이라이트 경기 내 타격 기록을 시즌·통산에 누적
    const hb = (S.hl && S.hl.bat) ? S.hl.bat : null;
    if (hb) { gs.ab = hb.ab || 0; gs.h = hb.h || 0; gs.b2 = hb.b2 || 0; gs.b3 = hb.b3 || 0; gs.hr = hb.hr || 0; gs.rbi = hb.rbi || 0; gs.bb = hb.bb || 0; gs.so = hb.so || 0; }
  }
  c.games = (c.games || 0) + 1;
  careerAddStats(c.season, gs); careerAddStats(c.total, gs);
  if (typeof careerRecordSeasonResult === "function") careerRecordSeasonResult(c, result, gameNo);   // 6차: 순위표·일정·연승연패 갱신
  const out = { from: c.league, pos: c.pos, name: c.name, club: c.club, isP: isP, gs: gs, result: result, verdict: "pending", goalsNew: [], seasonEnd: false, chosen: null };
  if (!isP && S.hl && S.hl.bat) {   // 7차: 경기 결과 카드용 내 타격 성적 + 하이라이트 요약
    out.bat = { pa: S.hl.bat.pa || 0, ab: gs.ab, h: gs.h, b2: gs.b2, b3: gs.b3, hr: gs.hr, rbi: gs.rbi, bb: gs.bb, so: gs.so };
    out.hl = { innings: S.hl.innings, batPlan: S.hl.batPlan, batDone: S.hl.batDone, fieldPlan: S.hl.fieldPlan, fieldDone: S.hl.fieldDone };
  }
  if (c.league === "mlb") {
    out.games = c.games; out.goals = careerMlbGoals(c);
    for (let i = 0; i < out.goals.length; i++) {
      const gl = out.goals[i];
      if (gl.achieved && !c.goals[gl.key]) { c.goals[gl.key] = true; if (c.badges.indexOf(gl.name) < 0) c.badges.push(gl.name); out.goalsNew.push(gl.name); }
    }
    out.verdict = out.goalsNew.length ? "goal" : "mlb";
  }
  const need = careerSeasonLen(c);
  if (c.league !== "mlb") { out.need = need; out.games = c.games; }
  if (c.games >= need) {
    // ── 1년(시즌) 결산 ────────────────────────────────────────
    out.seasonEnd = true;
    out.snapshot = JSON.parse(JSON.stringify(c.season));
    out.year = c.year || 1;
    out.seasonClub = c.club;
    const ev = careerScoreSeason(c.league, c.pos, out.snapshot);
    out.score = ev.score; out.grade = ev.grade; out.detail = ev.detail;
    out.ovrBefore = careerOvr(c);
    out.training = (typeof careerTrainingKey === "function") ? careerTrainingKey(c) : "none";
    out.trainingName = careerTrainingOption(c.pos, out.training).name;
    out.growth = careerApplySeasonGrowth(c, ev.grade, out.training);   // 6차: 등급 성장 + 집중 훈련 보너스
    out.ovrAfter = careerOvr(c);
    out.ovrReq = CAREER_OVR_REQ[c.league] != null ? CAREER_OVR_REQ[c.league] : null;
    out.ovrGrade = careerOvrGrade(out.ovrAfter);
    if (c.league === "hs") {
      // ── 9차: 고교 3년제 — 1·2학년은 S~F 평가·성장 + 진급만(드래프트·이적 없음), 3학년(졸업) 결산에서만 KBO 신인 드래프트 ──
      out.hsGrade = Math.min(CAREER_HS_YEARS, out.year || 1);
      out.hsGraduation = (out.year || 1) >= CAREER_HS_YEARS;
      out.reqs = careerReqs("hs", c.pos, out.snapshot, out.ovrAfter);
      if (!out.hsGraduation) {
        out.verdict = "advance"; out.to = null; out.nextGrade = out.hsGrade + 1;
        out.offers = [];                                          // 고교 이적 오퍼 0개
        out.stayOption = careerStayOption(c); out.stayOption.tag = "고교 " + out.nextGrade + "학년 진급"; out.stayOption.advance = true;
      } else {
        const statReqs = careerReqs("hs", c.pos, out.snapshot);
        const okStat = statReqs.every((r) => r.ok);
        const okOvr = out.ovrAfter >= out.ovrReq;
        out.okStat = okStat; out.okOvr = okOvr;
        const orow = careerOvrReqRow("hs", out.ovrAfter);
        out.reqs = orow ? [orow].concat(statReqs) : statReqs;
        if (okStat && okOvr) {
          out.verdict = "promoted"; out.to = "kbo";
          out.offers = careerMakeOffers("kbo", null, 3);          // KBO 드래프트 지명 — KBO 구단 선택
          out.stayOption = null;                                  // 고교 이적·잔류 없음
        } else {
          out.verdict = "undrafted"; out.to = null;
          c.fails = (c.fails || 0) + 1;
          out.offers = [];                                        // 타 학교 이적 오퍼 0개
          out.stayOption = careerStayOption(c); out.stayOption.tag = "드래프트 재도전";
        }
      }
    } else if (c.league === "kbo") {
      // 15차: MLB 포스팅은 훨씬 빡세게 — KBO 3시즌 이상 + OVR 82+ + 시즌 등급 S/A + 세부 지표(성적) 모두 충족해야 오퍼
      const statReqs = careerReqs("kbo", c.pos, out.snapshot);
      const okStat = statReqs.every((r) => r.ok);
      const okOvr = out.ovrAfter >= out.ovrReq;
      const kboNo = careerKboSeasons(c) + 1;                     // 이번 시즌 포함 KBO 연차
      const okYears = kboNo >= CAREER_MLB_SEASONS;
      const okGrade = CAREER_MLB_GRADES.indexOf(out.grade) >= 0;
      out.okStat = okStat; out.okOvr = okOvr; out.okYears = okYears; out.okGrade = okGrade; out.kboNo = kboNo;
      out.reqs = careerReqs("kbo", c.pos, out.snapshot, out.ovrAfter, { kboNo: kboNo, grade: out.grade, career: c });
      const reasons = [];
      if (!okYears) reasons.push("KBO " + CAREER_MLB_SEASONS + "시즌 이상 필요 (" + kboNo + "년차)");
      if (!okOvr) reasons.push("OVR " + out.ovrReq + "+ 미달 (OVR " + out.ovrAfter + ")");
      if (!okGrade) reasons.push("시즌 등급 S/A 미달 (" + out.grade + "등급)");
      if (!okStat) reasons.push("시즌 세부 지표 미달");
      out.mlbReasons = reasons;
      if (okStat && okOvr && okYears && okGrade) {
        out.verdict = "promoted"; out.to = L.next;
        out.offers = careerMakeOffers(L.next, null, 3);           // 상위 리그 영입 오퍼 3곳(MLB)
        out.stayOption = careerStayOption(c);                     // 승격을 거절하고 현 소속 잔류
      } else {
        // 미충족 이유를 정확히 구분 (연차/OVR/등급/지표)
        out.verdict = okStat ? "stay-ovr" : ((okOvr && okYears && okGrade) ? "stay-stat" : ((okStat && okOvr && okGrade) ? "stay-years" : ((okStat && okOvr && okYears) ? "stay-grade" : "stay-both")));
        c.fails = (c.fails || 0) + 1;
        out.offers = careerMakeOffers(c.league, c.club, 3);       // 같은 리그 이적 오퍼 3곳
        out.stayOption = careerStayOption(c);
      }
      c.kboSeasons = Math.max(c.kboSeasons || 0, kboNo);          // KBO 완료 시즌 누적
    } else {
      out.offers = careerMakeOffers("mlb", c.club, 3);
      out.stayOption = careerStayOption(c);
    }
    // 6차: 계약서 조건(기간·연봉·팀 순위·구단 평가)을 오퍼마다 확정 (고교 진급·재도전 카드는 계약서가 아니라 생략)
    if (typeof careerDecorateOffer === "function") {
      const _hsGo = out.from === "hs" && out.verdict !== "promoted";
      const _okind = out.verdict === "promoted" ? "promote" : "transfer";
      if (!_hsGo) {
        out.offers.forEach((x) => careerDecorateOffer(out, x, _okind));
        if (out.stayOption) careerDecorateOffer(out, out.stayOption, "stay");
      }
    }
    const h = { year: out.year, league: out.from, club: c.club, grade: out.grade, score: out.score, ovr: out.ovrAfter, delta: out.ovrAfter - out.ovrBefore, verdict: out.verdict, ok: !!out.okStat, next: null, nextName: null, era: null, k: null, fpct: null };
    if (isP) { h.era = (out.snapshot.outs || 0) > 0 ? Number(careerEra(out.snapshot).toFixed(2)) : null; h.k = out.snapshot.k || 0; }
    else { h.fpct = (careerPoA(out.snapshot) + (out.snapshot.errors || 0)) > 0 ? Number(careerFpct(out.snapshot).toFixed(3)) : null; }
    if (!Array.isArray(c.history)) c.history = [];
    c.history.push(h); if (c.history.length > CAREER_MAX_HISTORY) c.history = c.history.slice(-CAREER_MAX_HISTORY);
    c.lastGrade = out.grade; c.lastScore = out.score; c.lastYear = out.year;
    c.year = Math.min(99, (c.year || 1) + 1);
    c.games = 0; c.season = zeroCareerStats();
    c.pending = out;   // 클럽(잔류/이적/입단) 선택 전까지 대기
    out.age = (typeof careerAge === "function") ? careerAge(c) : (18 + c.year);
    out.militaryEvent = (typeof careerMilSeasonCheck === "function") ? careerMilSeasonCheck(c) : null;   // 6차: 만 27세 경고 · 초과 시 강제 입대
  } else {
    out.snapshot = JSON.parse(JSON.stringify(c.season));
    if (c.league !== "mlb") { out.reqs = careerReqs(c.league, c.pos, out.snapshot, careerOvr(c)); out.left = need - c.games; }
  }
  S.career = c;
  if (typeof careerCommAddState === "function") careerCommAddState(c);   // 6차: 평가·연승·실책·이적 루머 커뮤니티 글
  saveCareer();
  careerResult = out;
  return out;
}
function hideCareerResult() { const el = document.getElementById("career-result"); if (el) el.classList.remove("show"); }
function showCareerResult() {
  const o = careerResult; if (!o) return;
  const L = CAREER_LEAGUES[o.from];
  const $cr = (id) => document.getElementById(id);
  if (!$cr("career-result")) return;
  const se = !!o.seasonEnd;
  const clubName = careerClubName(o.seasonClub || o.club || (career && career.club));
  const cardEl = $cr("career-result").querySelector(".cr-card");
  if (cardEl && cardEl.classList) cardEl.classList.toggle("season", se);
  const hsSettled = (typeof careerHsSettledLabel === "function") ? careerHsSettledLabel(o.year || 1) : "";
  $cr("cr-league").textContent = o.from === "hs" ? (se ? hsSettled : ((typeof careerHsLabel === "function") ? careerHsLabel(career || S.career) : "고교")) : L.name;
  $cr("cr-player").textContent = o.pos + " " + o.name + " · " + clubName;
  $cr("cr-season").textContent = se ? (o.from === "hs" ? (hsSettled + " 결산") : ((o.year || 1) + "년차 결산")) : (o.from === "mlb" ? ("MLB " + o.games + "경기") : ((o.verdict === "promoted" || o.verdict === "stayed") ? (o.need + "/" + o.need + "경기 심사") : (o.games + "/" + o.need + "경기")));
  const resTitle = o.result === "walkoff" ? "🏆 끝내기 승리!" : o.result === "win" ? "🏆 경기 승리!" : o.result === "loss" ? "아쉬운 패배" : "무승부";
  let title = resTitle, tip = "", vcls = "", nextLabel = "다음 경기 ▶";
  if (se) {
    nextLabel = "다음 시즌 ▶";
    const stayName = o.from === "hs" ? "고교 3학년 재도전" : "KBO 리그 잔류";
    if (o.from === "hs" && o.verdict === "advance") {
      title = "🎓 고교 " + (o.nextGrade || Math.min(CAREER_HS_YEARS, (o.year || 1) + 1)) + "학년 진급!";
      tip = "고교 " + (o.year || 1) + "학년 시즌 결산 " + o.grade + "등급 · 스텟 성장 완료 — 고교 " + (o.nextGrade || 0) + "학년을 시작하세요. 고교는 이적 없음 · KBO 드래프트는 3학년 졸업 결산 때!";
      vcls = (o.grade === "S" || o.grade === "A") ? " good" : "";
    } else if (o.from === "hs" && o.verdict === "undrafted") {
      title = "😔 KBO 드래프트 미지명";
      const why = (!o.okOvr && !o.okStat) ? ("시즌 성적과 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 모두 기준 미달") : (!o.okOvr ? ("성적은 인상적이지만 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 미달") : ("실력(OVR " + o.ovrAfter + ")은 갖췄지만 시즌 성적 미달"));
      tip = "고교 3학년 졸업 — " + why + ". 현 소속 고교에서 드래프트 재도전 시즌을 뛸 수 있습니다.";
      vcls = " bad";
    } else if (o.verdict === "promoted") {
      if (o.from === "hs") { title = "🎉 KBO 드래프트 지명!"; tip = "고교 3학년 졸업 시즌 — 성적과 실력(OVR " + o.ovrAfter + " ≥ " + o.ovrReq + ")을 모두 인정받았습니다! 아래에서 KBO 입단 구단을 선택하세요."; }
      else { title = "🎉 MLB 영입 오퍼 도착!"; tip = "KBO " + (o.kboNo || 0) + "시즌 · OVR " + o.ovrAfter + " ≥ " + o.ovrReq + " · " + o.grade + "등급 — MLB 구단이 모두 인정했습니다! 아래에서 입단할 MLB 구단을 선택하세요."; }
      vcls = " good";
    } else if (o.verdict === "stay-ovr" || o.verdict === "stay-stat" || o.verdict === "stay-years" || o.verdict === "stay-grade" || o.verdict === "stay-both") {
      title = o.from === "hs" ? "드래프트 미지명" : "MLB 영입 오퍼 없음";
      if (o.from === "hs") {
        tip = (!o.okOvr && !o.okStat) ? ("시즌 성적과 실력(OVR " + o.ovrAfter + " / " + o.ovrReq + ") 모두 기준 미달 — 고교야구 잔류")
          : (!o.okOvr ? ("성적은 인상적이지만 스카우트 평가 실력 부족(OVR " + o.ovrAfter + " / " + o.ovrReq + ") — 고교야구 잔류") : "실력(OVR " + o.ovrAfter + ")은 갖췄지만 시즌 성적 미달 — 고교야구 잔류");
      } else {
        const _why = (o.mlbReasons && o.mlbReasons.length) ? o.mlbReasons.join(" · ") : "포스팅 조건 미달";
        tip = "포스팅 불발 — " + _why + " · KBO 잔류";
      }
      vcls = " bad";
    } else if (o.verdict === "goal") {
      tip = "🏆 " + (o.goalsNew || []).join(" · ") + " 달성! · " + (o.year || 1) + "년차 결산 " + o.grade + "등급"; vcls = " good";
    } else {
      tip = "MLB 도전 계속 — " + (o.year || 1) + "년차 결산 · 목표: MLB 올스타 · 골드글러브";
    }
  } else if (o.verdict === "goal") {
    tip = "🏆 " + o.goalsNew.join(" · ") + " 달성!"; vcls = " good";
  } else if (o.verdict === "mlb") {
    tip = "MLB 도전 계속 — 목표: MLB 올스타 · 골드글러브";
  } else {
    tip = L.goal + " 심사까지 " + o.left + "경기 남음";
  }
  if (se && o.chosen) {
    tip = (o.chosen.promoted ? "🎉 " : (o.chosen.kind === "advance" ? (o.chosen.retry ? "🔁 " : "🎓 ") : (o.chosen.moved ? "🔁 " : "🏠 "))) + o.chosen.text + (o.chosen.promoted ? " — 새 리그에서 다음 시즌을 시작하세요!" : " — 다음 시즌을 시작하세요.");
  }
  $cr("cr-title").textContent = title;
  $cr("cr-score").textContent = (typeof TEAMS !== "undefined" ? (TEAMS.home.name + " " + S.runs.home + " : " + S.runs.away + " " + TEAMS.away.name) : `LIONS ${S.runs.home} : ${S.runs.away} EAGLES`);
  const hbR = (!o.isP && o.bat) ? o.bat : null;   // 7차: 하이라이트 경기 내 타격 성적
  if ($cr("cr-game-cap")) $cr("cr-game-cap").textContent = o.isP ? "이번 경기 투구" : (hbR ? "이번 경기 수비 · 타격" : "이번 경기 수비");
  const gsR = o.gs || zeroCareerStats();   // 6차: 저장된 대기 결과에 경기 기록이 없어도 안전하게
  const items = o.isP
    ? [["이닝", careerIp(gsR)], ["실점", gsR.runs], ["피안타", gsR.hits], ["탈삼진", gsR.k], ["승리", gsR.wins ? "승" : "—"]]
    : [["처리", gsR.po + "/" + gsR.a], ["실책", gsR.errors], ["병살", gsR.dp], ["호수비", gsR.great], ["도루저지", gsR.stealsCaught], ["보살", gsR.ofAssist]];
  const gg = $cr("cr-game-grid");
  gg.style.gridTemplateColumns = "repeat(" + items.length + ", minmax(0, 1fr))";
  gg.innerHTML = items.map((it) => `<div class="cg-item"><span>${it[0]}</span><b>${it[1]}</b></div>`).join("");
  const blEl = $cr("cr-bat-line");   // 7차: 내 타격 스트립 (타수·안타·홈런·타점·볼넷·삼진 + 시즌 타율)
  if (blEl) {
    if (hbR) {
      blEl.classList.remove("hidden");
      const bits = [hbR.ab + "타수 " + hbR.h + "안타"];
      if (hbR.hr) bits.push(hbR.hr + "홈런");
      if (hbR.b2) bits.push("2루타 " + hbR.b2);
      if (hbR.b3) bits.push("3루타 " + hbR.b3);
      if (hbR.rbi) bits.push(hbR.rbi + "타점");
      if (hbR.bb) bits.push(hbR.bb + "볼넷");
      if (hbR.so) bits.push(hbR.so + "삼진");
      const cNow = career || S.career;
      const sNow = (!se && cNow && cNow.season) ? cNow.season : null;
      const sTxt = (sNow && (sNow.ab || 0) > 0) ? `<span class="bl-season">시즌 타율 <b>${((sNow.h || 0) / sNow.ab).toFixed(3).replace(/^0/, "")}</b> · ${sNow.hr || 0}홈런 ${sNow.rbi || 0}타점</span>` : "";
      blEl.innerHTML = `<span class="bl-tag">⚾ 내 타격</span><span class="bl-main">${bits.join(" · ")}</span>${sTxt}`;
    } else { blEl.classList.add("hidden"); blEl.innerHTML = ""; }
  }
  // ── 시즌 결산: 등급 배지 + 스텟 성장 내역 ──
  const evEl = $cr("cr-eval");
  if (evEl) {
    evEl.classList.toggle("hidden", !se);
    if (se) {
      const gEl = $cr("cr-grade");
      if (gEl) { gEl.textContent = o.grade; gEl.className = "cr-grade " + careerGradeClass(o.grade); }
      const et = $cr("cr-eval-title");
      if (et) et.innerHTML = (o.from === "hs" ? (hsSettled + " 결산 평가") : ((o.year || 1) + "년차 결산 평가")) + " <b>" + o.grade + "등급</b> · " + o.score + "점";
      const es = $cr("cr-eval-sub");
      if (es) es.textContent = L.name + " · " + clubName + " · OVR " + o.ovrBefore + " → " + o.ovrAfter + " (" + (o.ovrGrade || careerOvrGrade(o.ovrAfter)) + ") · " + (o.detail || "") + ((o.training && o.training !== "none") ? (" · 집중 훈련 " + (o.trainingName || "") + " 보너스 반영") : "");
      const gr = $cr("cr-growth");
      if (gr) gr.innerHTML = careerStatKeys(o.pos).map((k) => {
        const g = (o.growth && o.growth[k]) || { before: 0, after: 0, delta: 0 };
        const cls = g.delta > 0 ? "up" : g.delta < 0 ? "dn" : "zero";
        const sign = g.delta > 0 ? "+" + g.delta : (g.delta < 0 ? String(g.delta) : "±0");
        const bm = g.bonus ? `<sup class="gb" title="집중 훈련 보너스 +${g.bonus}">★</sup>` : "";
        return `<div class="cr-gcell${g.bonus ? " with-bonus" : ""}"><span class="gk">${CAREER_STAT_LABEL[k]}</span><span class="gv">${g.before}<i>→</i>${g.after}<em class="${cls}">${sign}${bm}</em></span></div>`;
      }).join("");
    }
  }
  // ── 클럽 선택 (잔류 / 이적 / 상위 리그 입단) ──
  const clEl = $cr("cr-club");
  if (clEl) {
    const showClub = !!(se && Array.isArray(o.offers) && (o.offers.length || o.stayOption));
    clEl.classList.toggle("hidden", !showClub);
    if (showClub) {
      const tl = $cr("cr-club-title"), listEl = $cr("cr-club-list");
      if (o.chosen) {
        const cDone = o.chosen.promoted ? "입단 완료" : (o.chosen.kind === "advance" ? (o.chosen.retry ? "재도전 시작" : "진급 완료") : (o.chosen.moved ? "이적 완료" : "재계약(잔류) 확정"));
        if (tl) tl.textContent = cDone;
        if (listEl) listEl.innerHTML = `<div class="club-done">${o.chosen.promoted ? "🎉 " : (o.chosen.kind === "advance" ? (o.chosen.retry ? "🔁 " : "🎓 ") : (o.chosen.moved ? "🔁 " : "🏠 "))}${commEsc(o.chosen.text)}</div>`;
      } else {
        if (tl) tl.textContent = careerClubTitleText(o);
        if (listEl) {
          listEl.innerHTML = careerClubOptionsHtml(o);
          listEl.querySelectorAll(".club-opt").forEach((b) => b.addEventListener("click", (e) => { if (e && e.preventDefault) e.preventDefault(); careerClubPickFromResult(b.dataset.club); }));
        }
      }
    }
  }
  $cr("cr-verdict").textContent = tip; $cr("cr-verdict").className = "cr-verdict" + vcls;
  const rq = $cr("cr-reqs");
  if (o.reqs) rq.innerHTML = o.reqs.map(reqRowHtml).join("");
  else if (o.goals) rq.innerHTML = o.goals.map((gl) => `<div class="cs-goal${gl.got ? " done" : ""}"><div class="cs-goal-head"><span>${gl.name}${gl.got ? " 🏆" : ""}</span><em>${gl.got ? "달성!" : (Math.min(o.games || 0, gl.gamesMin) + "/" + gl.gamesMin + "경기 · 진행")}</em></div>${gl.reqs.map(reqRowHtml).join("")}</div>`).join("");
  else rq.innerHTML = "";
  const nb = $cr("cr-next-btn");
  nb.textContent = nextLabel;
  nb.style.display = (se && !o.chosen) ? "none" : "";
  $cr("career-result").classList.add("show");
}
