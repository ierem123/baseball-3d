/**
 * engine/career-sim.js — 커리어 리그 시뮬레이션: 팀 오브젝트 생성(KBO 실제 로스터·MLB·고교), 투수 이름 순환,
 *   스타 스텟 보정, 시즌·순위 시뮬레이션, 연봉/계약 조건, 커뮤니티 의견
 *   · 주요 진입점: careerTeamObject/careerApplyTeamsForMatch · quickApplyPitcherNames/careerApplyPitcherNames ·
 *     careerStarPitchKmh/careerStarPitchScalars/careerStarBatScalars · careerBuildSeason/careerEnsureSeason/
 *     careerSimLeagueRound/careerStandingsView · careerTermsFor · careerCommAdd/careerCommOpinion
 * · 의존성: data/teams-world.js, data/kbo-rosters.js, ui/career-core.js.
 */
"use strict";

// ═════════════════════════════════════════════════════════════
// 27차(v0.25): 2026 컨센서스 OVR 기반 팀 전력 + 매 시즌 동적 팀 전력 공식 (고정 승률 폐지)
//   · careerClubBaseOvr(clubId) = 2026 실제 소속 핵심 선수(finalOvr) 평균 (KIA 70.79 · 삼성 70.27 · 두산 69.15 · KT 69.07 · SSG 65.85 · LG 63.88 · 한화 63.71 · NC 63.64 · 롯데 63.57 · 키움 63.08)
//   · seasonScore(clubId, year) = base + gaussian(hash(clubId, year)) * 4.5 — 정규시즌 내내 그 해의 팀 컨디션 유지, 새 해가 되면 다시 굴러감
//   · p(A승) = 1 / (1 + 10^(-(scoreA - scoreB) / 16)) (Bradley-Terry/Elo형 · 1 OVR ≈ 승률 +3.6%p), 정규시즌 무승부 5.5% 별도
//   · 유저 개인 보정 careerKboUserBoost(c): OVR 60 → 0 · 70 → +3.2 · 80 → +6.4 · 90+ → +9 (신인 60~65 는 영향 작음, 80+ 에이스급이면 팀을 끌어올림)
// ═════════════════════════════════════════════════════════════
const CAREER_KBO_SEASON_SIGMA = 4.5;
const CAREER_KBO_WIN_DIV = 16;
const CAREER_KBO_DRAW_P = 0.055;
const CAREER_KBO_USER_SLOPE = 0.32, CAREER_KBO_USER_MIN = -3, CAREER_KBO_USER_MAX = 9;
let careerClubBaseOvrCache = null;
function careerClubBaseOvr(clubId) {
  if (!careerClubBaseOvrCache) careerClubBaseOvrCache = {};
  if (careerClubBaseOvrCache[clubId] != null) return careerClubBaseOvrCache[clubId];
  const r = (typeof KBO_ROSTERS !== "undefined") ? KBO_ROSTERS[clubId] : null;
  let sum = 0, n = 0;
  if (r) {
    const add = function (p) {
      if (!p || p.fill) return;
      const v = (p.finalOvr != null) ? Number(p.finalOvr) : (p.ovr != null ? Number(p.ovr) : null);
      if (v != null && isFinite(v)) { sum += v; n++; }
    };
    (r.lineupObj || []).forEach(add);
    (r.benchObj || []).forEach(add);
    (r.pitchers || []).forEach(add);
  }
  let base = n ? (sum / n) : ((typeof KBO_CLUB_STRENGTH !== "undefined" && KBO_CLUB_STRENGTH[clubId] != null) ? Number(KBO_CLUB_STRENGTH[clubId]) : 60);
  careerClubBaseOvrCache[clubId] = base;
  return base;
}
function careerGaussFromHash(h1, h2) {   // 결정론적 표준정규 표본(Box-Muller) — Math.random 미사용 · careerHash 는 0~2^31-1 범위
  const u1 = ((h1 >>> 0) + 0.5) / 2147483648, u2 = ((h2 >>> 0) + 0.5) / 2147483648;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
function careerKboSeasonForm(clubId, year) {   // 그 해 그 구단의 시즌 컨디션(OVR 포인트 단위 · 표준편차 4.5)
  const y = Math.max(1, Math.floor(Number(year) || 1));
  return careerGaussFromHash(careerHash("kbo-form:" + clubId + ":" + y + ":a"), careerHash("kbo-form:" + clubId + ":" + y + ":b")) * CAREER_KBO_SEASON_SIGMA;
}
function careerKboSeasonScore(clubId, year) { return careerClubBaseOvr(clubId) + careerKboSeasonForm(clubId, year); }
function careerKboWinProb(scoreA, scoreB) { return 1 / (1 + Math.pow(10, -(scoreA - scoreB) / CAREER_KBO_WIN_DIV)); }
// 유저 실력이 팀 승률에 주는 보정 (OVR 스케일: OVR 60 → 0 · 70 → +3.2 · 80 → +6.4 · 90+ → +9)
function careerKboUserBoost(c) { if (!c) return 0; return clamp((careerOvr(c) - 60) * CAREER_KBO_USER_SLOPE, CAREER_KBO_USER_MIN, CAREER_KBO_USER_MAX); }
// 호환용 — KBO 구단이면 2026 팀 평균 OVR(고정 승률 아님 · 승률 계산은 careerKboSeasonScore 사용). 고교·MLB id 는 기존처럼 0.5
function careerClubStrength(id) { return (typeof KBO_CLUB_STRENGTH !== "undefined" && KBO_CLUB_STRENGTH[id] != null) ? KBO_CLUB_STRENGTH[id] : 0.5; }
function careerClubRankHint(id) {
  const c = career;
  if (c && c.standings && Array.isArray(c.standings.teams) && c.standings.teams.some(function (t) { return t.id === id; })) {
    const rows = careerStandingsView(c); for (let i = 0; i < rows.length; i++) if (rows[i].id === id) return i + 1;
  }
  const ki = KBO_POWER_RANK.indexOf(id); if (ki >= 0) return ki + 1;
  return 1 + (careerHash(id) % 10);
}

// 팀 오브젝트 생성 (커리어 경기 전용 — 바로 한 판은 TEAMS_BASE 그대로)
function careerCloneRoster(baseLineup, basePitchers) {
  return { lineup: baseLineup.map(function (p) { return Object.assign({}, p); }), pitchers: basePitchers.map(function (p) { return Object.assign({}, p, { arsenal: (p.arsenal || []).slice() }); }) };
}
function careerSubUserInTeam(c, team, isHome) {
  if (!isHome || !c || !team || !team.lineup) return team;
  if (c.pos === "P") {
    if (team.pitchers && team.pitchers.length) {
      // 29차: 유저 투수는 커리어 보유 구종(arsenal)으로만 던진다 — 신인은 3구종, 나머지는 허브 훈련 탭에서 해금
      const ar = (typeof careerPitchArsenal === "function") ? careerPitchArsenal(c) : ((Array.isArray(c.arsenal) && c.arsenal.length) ? c.arsenal : ["four", "slider", "change"]);
      team.pitchers[0] = Object.assign({}, team.pitchers[0], { name: c.name, arsenal: ar.slice() });
    }
    return team;
  }
  const label = CAREER_POS_NAME[c.pos];
  for (let i = 0; i < team.lineup.length; i++) if (team.lineup[i].pos === label) { team.lineup[i] = Object.assign({}, team.lineup[i], { name: c.name }); return team; }
  return team;
}
function careerTeamObject(clubId, isHome, c) {
  const club = careerClub(clubId);
  if (!club) return TEAMS_BASE[isHome ? "home" : "away"];
  if (club.league === "kbo" && KBO_ROSTERS[clubId] && KBO_KITS[clubId]) {
    const k = KBO_KITS[clubId], r = KBO_ROSTERS[clubId];
    // 15차: KBO 투수 5인(SP1·SP2·SP3·CL·SU) 로스터 — 경기마다 선발(SP1→SP2→SP3)이 로테이션된다
    // 18차: 핵심 140명 5인은 그대로 맨 앞(선발 로테이션·양현종 구종 한정 0% 변경) + 1군 전체 로스터의 불펜 투수를 뒤에 자연스럽게 추가
    const pAll = r.pitchers.map(function (p) { return Object.assign({}, p, { arsenal: (p.arsenal || []).slice() }); });
    const sps = pAll.filter(function (p) { return p.role === "SP1" || p.role === "SP2" || p.role === "SP3"; });
    const gNo = careerKboGameNo(c);
    const rot = sps.length ? ((gNo + careerHash(clubId + ":" + ((c && c.year) || 1))) % sps.length) : -1;
    const ordered = sps.length ? [sps[rot]].concat(pAll.filter(function (p) { return p !== sps[rot]; })) : pAll;
    const bull = careerKboBullpenExtra(clubId, pAll);
    const team = { key: clubId, name: club.short, kor: club.short, main: k.main, dark: k.main, light: k.trim, pants: k.pants, cap: k.cap, trim: k.trim, sb: k.sb,
      lineup: r.lineupObj.map(function (p) { return { num: p.num, name: p.name, pos: p.pos, avg: p.avg, tat: p.tat, ovr: (p.finalOvr != null ? p.finalOvr : null), fill: !!p.fill }; }),
      pitchers: ordered.concat(bull),
      fullRoster: (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) ? KBO_FULL_ROSTER[clubId] : null };
    return careerSubUserInTeam(c, team, isHome);
  }
  if (club.league === "mlb") {
    const base = careerCloneRoster(TEAMS_BASE.home.lineup, TEAMS_BASE.home.pitchers);
    const team = { key: clubId, name: club.short, kor: club.short, main: club.color, dark: club.color, light: "#ffffff", pants: "#f1f5f9", cap: club.color, trim: "#ffffff", sb: club.color, lineup: base.lineup, pitchers: base.pitchers };
    return careerSubUserInTeam(c, team, isHome);
  }
  // 고교야구: 학교별 랜덤 컬러 + 기본 로스터
  const pal = CAREER_HS_PALETTE[careerHash(clubId) % CAREER_HS_PALETTE.length];
  const src = isHome ? TEAMS_BASE.home : TEAMS_BASE.away;
  const base = careerCloneRoster(src.lineup, src.pitchers);
  const team = { key: clubId, name: club.short, kor: club.short, main: pal.main, dark: pal.main, light: pal.trim, pants: "#f1f5f9", cap: pal.cap, trim: pal.trim, sb: pal.main, lineup: base.lineup, pitchers: base.pitchers };
  return careerSubUserInTeam(c, team, isHome);
}
function careerUpdateTeamChrome() {
  if (typeof document === "undefined") return;
  try {
    const hn = document.querySelectorAll(".sb-side.home .sb-name"), an = document.querySelectorAll(".sb-side.away .sb-name");
    for (let i = 0; i < hn.length; i++) hn[i].textContent = TEAMS.home.name || "LIONS";
    for (let i = 0; i < an.length; i++) an[i].textContent = TEAMS.away.name || "EAGLES";
    const app = document.getElementById("app");
    if (app && app.style) {
      app.style.setProperty("--home", TEAMS.home.sb || TEAMS.home.main || "#e63946");
      app.style.setProperty("--away", TEAMS.away.sb || TEAMS.away.main || "#3b82f6");
    }
    if (typeof lastScoreKey !== "undefined") lastScoreKey = "";
  } catch (e) {}
}
function careerApplyTeamsForMatch(advanceQuick) {
  if (S.careerOn && S.career) {
    const c = S.career; const st = careerEnsureSeason(c);
    let oppId = null;
    if (c.postseason && c.postseason.active && c.postseason.series) oppId = c.postseason.series.oppId;   // 18차: 가을야구 — 시리즈 상대
    else { const gi = Math.min(c.games || 0, Math.max(0, st.schedule.length - 1)); const g = st.schedule[gi]; oppId = g ? g.oppId : null; }
    TEAMS.home = careerTeamObject(c.club, true, c);
    TEAMS.away = careerTeamObject(oppId, false, c);
    careerApplyPitcherNames(c, c.club, oppId);
  } else {
    TEAMS.home = TEAMS_BASE.home; TEAMS.away = TEAMS_BASE.away;
    quickApplyPitcherNames(!!advanceQuick);   // 바로 한 판 시작일 때만 다음 투수로 순환(타이틀 복귀에선 이름 유지)
  }
  careerUpdateTeamChrome();
  if (typeof applyMatchStadium === "function") applyMatchStadium();   // 19차: 커리어는 홈팀(내 구단) 홈구장 자동 적용 · 바로 한 판은 선택 구장
}

let quickPitchTurn = 0;
function quickApplyPitcherNames(advance) {
  // Math.random 을 쓰지 않고 순환 배정 → 바로 한 판의 난수 흐름(밸런스·재현성)은 0줄 그대로
  if (advance) quickPitchTurn++;
  ["home", "away"].forEach(function (k, idx) {
    const pool = PITCHER_POOL_QUICK[k], t = TEAMS_BASE[k];
    if (!pool || !pool.length || !t || !t.pitchers || !t.pitchers.length) return;
    const name = pool[(quickPitchTurn + idx * 3) % pool.length];
    t.pitchers[0] = Object.assign({}, t.pitchers[0], { name: name });
  });
}
function careerApplyPitcherNames(c, homeId, awayId) {
  if (!c) return;
  if (c.league === "kbo") return;   // KBO 구단은 구단별 대표 투수 이름 그대로
  const pool = c.league === "mlb" ? PITCHER_POOL_MLB : PITCHER_POOL_HS;
  const hi = careerHash(homeId || "") % pool.length;
  let ai = careerHash(awayId || "") % pool.length;
  if (ai === hi && pool.length > 1) ai = (ai + 1) % pool.length;
  const rows = [["home", homeId, hi, true], ["away", awayId, ai, false]];
  for (let k = 0; k < rows.length; k++) {
    const team = TEAMS[rows[k][0]], id = rows[k][1];
    if (!team || !team.pitchers || !team.pitchers.length || !id) continue;
    if (rows[k][3] && c.pos === "P") continue;   // 내가 투수면 내 이름은 careerSubUserInTeam 이 넣은 값 유지
    team.pitchers[0] = Object.assign({}, team.pitchers[0], { name: pool[rows[k][2]] });
  }
}
// KBO 스타 스텟 — 커리어 KBO 경기에서만 "소폭" 반영 (바로 한 판 0)
function careerStarPitchKmh(p) {
  if (!(S.careerOn && S.career && S.career.league === "kbo")) return 0;
  const t = p && p.tat; if (!t || t.vel == null) return 0;
  return clamp((t.vel - 65) * 0.26, -4, 9);
}
// 15차: KBO 실제 투수 스텟(제구·구위)을 AI 투구에 소폭 반영 — 커리어 KBO에서만(바로 한 판 0)
function careerStarPitchScalars(p) {
  if (!(S.careerOn && S.career && S.career.league === "kbo")) return null;
  const t = p && p.tat; if (!t || t.ctl == null) return null;
  return { ctl: clamp(1 + (t.ctl - 65) * 0.0022, 0.90, 1.10), brk: clamp(1 + (t.brk - 65) * 0.0025, 0.88, 1.12) };
}
function careerStarBatScalars(bat) {
  const t = bat && bat.tat; if (!t || t.con == null) return null;
  return { contact: clamp(1 - clamp((t.con - 65) * 0.0010 + (t.eye - 65) * 0.0004, -0.05, 0.10), 0.90, 1.06), pow: clamp((t.pow - 65) * 0.0011, -0.03, 0.05) };
}
function careerStarBatRoll(bat, r) {
  if (!(S.careerOn && S.career && S.career.league === "kbo") || !bat || !bat.tat) return r;
  if (careerIsUserBatter(bat)) return r;
  const t = bat.tat;
  const f = clamp(1 - (t.con - 65) * 0.0011 - (t.pow - 65) * 0.0007 - (t.eye - 65) * 0.0004, 0.86, 1.10);
  return clamp(r * f, 0.0005, 0.9995);
}

// ── 순위표 · 일정 (현재 리그) ─────────────────────────────────
function careerStandingTeamPool(c) {
  if (c.league === "kbo") return CAREER_CLUBS.kbo.map(function (x) { return x.id; });
  if (c.league === "mlb") {
    const own = careerClub(c.club); const div = own ? own.region : null;
    const list = CAREER_CLUBS.mlb.filter(function (x) { return x.region === div; }).map(function (x) { return x.id; });
    return list.length ? list : CAREER_CLUBS.mlb.slice(0, 5).map(function (x) { return x.id; });
  }
  const own = careerClub(c.club); const reg = own ? own.region : null;
  const same = CAREER_CLUBS.hs.filter(function (x) { return x.id !== c.club && x.region === reg; }).map(function (x) { return x.id; });
  const others = CAREER_CLUBS.hs.filter(function (x) { return x.id !== c.club && x.region !== reg; }).map(function (x) { return x.id; });
  const pool = [c.club];
  for (let i = 0; same.length && pool.length < 8 && i < same.length * 2; i++) pool.push(same[(careerHash(c.club) + i * 3) % same.length]);
  for (let i = 0; others.length && pool.length < 8 && i < others.length * 2; i++) pool.push(others[(careerHash(c.club + ":" + i) + i * 7) % others.length]);
  return pool.filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 8);
}
// ═════════════════════════════════════════════════════════════
// 18차: KBO 144경기 정규시즌(10구단 라운드로빈 · 무승부 · 게임차) + 상위 5팀 가을야구
//   · KBO만 144경기(상대 9팀 × 16경기) · 고교(3경기)·MLB(5경기)는 기존 그대로
//   · 핵심 경기 8~12경기(개막전 · 라이벌전 · 연전 주요 경기 · 5강 막판 승부처)만 직접 플레이
//   · 나머지 경기는 자동 시뮬(careerKboSimToNextKey)로 순위표·팀 승패·개인 시즌 기록이 현실적으로 누적
// ═════════════════════════════════════════════════════════════
const KBO_SEASON_GAMES = 144;
const KBO_PLAYOFF_TEAMS = 5;
const KBO_KEY_TOTAL_CAP = 12;
const KBO_RIVALS = { "kbo-lg": "kbo-doosan", "kbo-doosan": "kbo-lg", "kbo-kia": "kbo-hanwha", "kbo-hanwha": "kbo-kia",
  "kbo-samsung": "kbo-lotte", "kbo-lotte": "kbo-samsung", "kbo-ssg": "kbo-kt", "kbo-kt": "kbo-ssg", "kbo-nc": "kbo-kiwoom", "kbo-kiwoom": "kbo-nc" };
function careerKboIds() { return CAREER_CLUBS.kbo.map(function (x) { return x.id; }); }
// 원형(circle) 라운드로빈: 10팀 → 9라운드(각 팀 9상대와 1번) × 16블록 = 144라운드 = 팀당 144경기(상대당 16경기)
function careerKboBaseRounds(ids) {
  const n = ids.length, arr = ids.slice(1), out = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [[ids[0], arr[r]]];
    for (let i = 1; i < n / 2; i++) pairs.push([arr[(r + i) % (n - 1)], arr[(r + n - 1 - i) % (n - 1)]]);
    out.push(pairs);
  }
  return out;
}
function careerKboRoundRounds(year) {
  // 연도별 시드로 팀 순서·9라운드 블록 순서를 결정적으로 섞는다 (Math.random 미사용 · 같은 해는 항상 같은 대진표)
  const baseIds = careerKboIds();
  const shift = careerHash("kbo-rr:" + (year || 1)) % baseIds.length;
  const ids = baseIds.slice(shift).concat(baseIds.slice(0, shift));
  const base = careerKboBaseRounds(ids);
  const rounds = [];
  for (let b = 0; b < 16; b++) {
    const perm = [];
    for (let i = 0; i < base.length; i++) perm.push(i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = careerHash("kbo-rrb:" + (year || 1) + ":" + b + ":" + i) % (i + 1);
      const t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    for (let k = 0; k < perm.length; k++) {
      const blk = base[perm[k]];
      const flip = ((b + k) % 2 === 1);
      rounds.push(blk.map(function (p) { return flip ? [p[1], p[0]] : [p[0], p[1]]; }));
    }
  }
  return rounds;
}
function careerKboRoundOpp(year, myId, r) {
  const rounds = careerKboRoundRounds(year);
  const pairs = rounds[r] || [];
  for (let k = 0; k < pairs.length; k++) {
    if (pairs[k][0] === myId) return pairs[k][1];
    if (pairs[k][1] === myId) return pairs[k][0];
  }
  return myId;
}
// 핵심 경기 표시: 개막전 · 라이벌전(분기별 1) · 연전 주요 경기(중반 2) · 5강 막판 승부처(마지막 4) = 약 12경기
function careerMarkKboKeyGames(c, schedule) {
  const n = schedule.length, rival = KBO_RIVALS[c.club] || null, used = {}; let list = [];
  const add = function (i, tag) { if (i < 0 || i >= n || used[i]) return false; used[i] = true; schedule[i].key = true; schedule[i].keyTag = tag; list.push(i); return true; };
  add(0, "개막전");
  if (rival) {
    [24, 48, 72, 96, 120].forEach(function (tg) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < n; i++) if (schedule[i].oppId === rival && !used[i]) { const d = Math.abs(i - tg); if (d < bd) { bd = d; best = i; } }
      if (best >= 0 && bd <= 16) add(best, "라이벌전");
    });
  }
  [36, 108].forEach(function (tg) {
    for (let d = 0; d < 12; d++) { if (add(tg + d, "연전 주요 경기") || add(tg - d, "연전 주요 경기")) break; }
  });
  [n - 12, n - 7, n - 3, n - 1].forEach(function (i) { add(i, "5강 막판 승부처"); });
  while (list.length > KBO_KEY_TOTAL_CAP) {
    let pick = -1;
    for (let k = list.length - 1; k >= 0; k--) { const i = list[k]; const tg = schedule[i].keyTag; if (i > 0 && (tg === "연전 주요 경기" || tg === "라이벌전")) { pick = i; break; } }
    if (pick < 0) break;
    schedule[pick].key = false; schedule[pick].keyTag = ""; used[pick] = false; list = list.filter(function (x) { return x !== pick; });
  }
  const fills = [12, 60, 84, 132]; let fi = 0;
  while (list.length < 8 && fi < fills.length) {
    const tg = fills[fi++];
    for (let d = 0; d < 12; d++) { if (add(tg + d, "연전 주요 경기")) break; }
  }
  return list.sort(function (a, b) { return a - b; });
}
function careerKboKeyCount(c) { if (c.league !== "kbo") return 0; const st = careerEnsureSeason(c); let n = 0; for (let i = 0; i < st.schedule.length; i++) if (st.schedule[i].key) n++; return n; }
function careerBuildSeason(c) {
  if (c.league === "kbo") {
    const ids = careerKboIds();
    const teams = ids.map(function (id) { return { id: id, w: 0, l: 0, d: 0 }; });
    const schedule = [];
    for (let r = 0; r < KBO_SEASON_GAMES; r++) schedule.push({ oppId: careerKboRoundOpp(c.year || 1, c.club, r), result: null, score: null, done: false, played: false, key: false, keyTag: "", no: r + 1 });
    careerMarkKboKeyGames(c, schedule);
    return { league: c.league, club: c.club, year: c.year || 1, v: 18, teams: teams, schedule: schedule };
  }
  const pool = careerStandingTeamPool(c);
  const teams = pool.map(function (id) { return { id: id, w: 0, l: 0, d: 0 }; });
  const opp = pool.filter(function (id) { return id !== c.club; });
  const n = Math.max(1, careerSeasonLen(c));
  const schedule = [];
  const off = careerHash(c.club + ":" + (c.year || 1)) % Math.max(1, opp.length);
  const step = opp.length >= 9 ? 2 : 1;
  for (let i = 0; i < n; i++) schedule.push({ oppId: opp.length ? opp[(off + i * step) % opp.length] : c.club, result: null, score: null, done: false });
  return { league: c.league, club: c.club, year: c.year || 1, teams: teams, schedule: schedule };
}
function careerEnsureSeason(c) {
  if (!c) return null;
  const wantYear = c.pending ? Math.max(1, (c.year || 1) - 1) : (c.year || 1);
  const st = c.standings;
  if (!st || !Array.isArray(st.teams) || !Array.isArray(st.schedule) || st.club !== c.club || st.league !== c.league || st.year !== wantYear) {
    c.standings = careerBuildSeason(c);
  } else if (c.league === "kbo" && (st.v !== 18 || st.schedule.length !== KBO_SEASON_GAMES)) {
    c.standings = careerMigrateKboSeason(c, st);   // 18차: 옛 games:5 기반 KBO 세이브 → 144경기 시즌으로 자동 이관
  }
  return c.standings;
}
// 옛(5경기) KBO 세이브 이관: 이미 끝낸 경기 결과는 새 144경기 대진의 같은 순번에 그대로 옮기고, 나머지 경기·다른 팀 경기는 시뮬로 맞춘다
function careerMigrateKboSeason(c, old) {
  const oldG = Math.min(c.games || 0, old.schedule ? old.schedule.length : 0);
  const st = careerBuildSeason(c);
  const saved = [];
  for (let i = 0; i < oldG; i++) { const og = old.schedule[i]; saved.push({ done: !!(og && og.done), result: og ? og.result : null, score: og ? og.score : null, oldOpp: og ? og.oppId : null }); }
  c.games = 0;
  for (let i = 0; i < oldG; i++) {
    const sv = saved[i], g = st.schedule[i];
    if (sv.done && (sv.result === "승" || sv.result === "패" || sv.result === "무")) {
      g.done = true; g.result = sv.result; g.score = sv.score || "0:0";
      const me = st.teams.find(function (t) { return t.id === c.club; }), opp = st.teams.find(function (t) { return t.id === g.oppId; });
      if (me) { if (sv.result === "승") me.w++; else if (sv.result === "패") me.l++; else me.d++; }
      if (opp) { if (sv.result === "승") opp.l++; else if (sv.result === "패") opp.w++; else opp.d++; }
      careerKboSimOtherGames(c, st, i);
    } else {
      careerKboSimOurRound(c, st, i, true);   // 우리 경기 + 같은 라운드 다른 4경기까지 함께 시뮬
    }
    c.games = i + 1;
  }
  return st;
}
function careerSimLeagueRound(c, st) {
  if (c.league === "kbo") return;   // 18차: KBO는 라운드별 5경기(우리 경기 + 다른 4경기)를 careerKboSimOtherGames 가 정확히 시뮬
  const teams = st.teams; if (teams.length < 2) return;
  for (let r = 0; r < 2; r++) {
    const ids = teams.map(function (t) { return t.id; }).filter(function (id) { return id !== c.club; });
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    for (let i = 0; i + 1 < ids.length; i += 2) {
      const a = ids[i], b = ids[i + 1];
      const sa = careerClubStrength(a), sb = careerClubStrength(b);
      const ta = st.teams.find(function (t) { return t.id === a; }), tb = st.teams.find(function (t) { return t.id === b; });
      if (!ta || !tb) continue;
      if (Math.random() < sa / (sa + sb)) { ta.w++; tb.l++; } else { tb.w++; ta.l++; }
    }
  }
}
function careerStandingsView(c) {
  const st = careerEnsureSeason(c);
  const rows = st.teams.map(function (t) { const d = t.d || 0; const gp = t.w + t.l + d; const row = { id: t.id, w: t.w, l: t.l, d: d, gp: gp, pct: (t.w + t.l) > 0 ? t.w / (t.w + t.l) : 0, baseOvr: null, seasonForm: null, seasonScore: null }; if (c.league === "kbo") { const bo = careerClubBaseOvr(t.id), sf = careerKboSeasonForm(t.id, st.year || c.year || 1); row.baseOvr = bo; row.seasonForm = sf; row.seasonScore = bo + sf; } return row; });
  rows.sort(function (a, b) { return (b.pct - a.pct) || (b.w - a.w) || (KBO_POWER_RANK.indexOf(a.id) - KBO_POWER_RANK.indexOf(b.id)) || (a.id === c.club ? -1 : 1); });
  const lead = rows[0] || { w: 0, l: 0 };
  rows.forEach(function (r, i) { r.rank = i + 1; r.gb = Math.max(0, ((lead.w - r.w) + (r.l - lead.l)) / 2); });
  return rows;
}
function careerScheduleView(c) {
  const st = careerEnsureSeason(c);
  return st.schedule.map(function (g, i) {
    return { no: i + 1, oppId: g.oppId, oppName: careerClubName(g.oppId), oppShort: careerClubShort(g.oppId), oppColor: careerClubColor(g.oppId), result: g.result, score: g.score, done: !!g.done, played: !!g.played, key: !!g.key, keyTag: g.keyTag || "", next: !g.done && i === Math.min(c.games || 0, st.schedule.length - 1) };
  });
}
function careerRecordSeasonResult(c, result, idx) {
  const st = careerEnsureSeason(c);
  const g = st.schedule[Math.min(idx, st.schedule.length - 1)]; if (!g || g.done) return;
  const res = result === "draw" ? "무" : ((result === "win" || result === "walkoff") ? "승" : "패");
  g.done = true; g.result = res; g.score = (S.runs.home || 0) + ":" + (S.runs.away || 0); g.played = true;
  const me = st.teams.find(function (t) { return t.id === c.club; }), opp = st.teams.find(function (t) { return t.id === g.oppId; });
  if (me) { if (res === "승") me.w++; else if (res === "패") me.l++; else me.d = (me.d || 0) + 1; }
  if (opp) { if (res === "승") opp.l++; else if (res === "패") opp.w++; else opp.d = (opp.d || 0) + 1; }
  if (c.league === "kbo") careerKboSimOtherGames(c, st, Math.min(idx, st.schedule.length - 1)); else careerSimLeagueRound(c, st);
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  const t = res === "승" ? "W" : (res === "패" ? "L" : null);
  if (t && c.streak.type === t) c.streak.n++; else { c.streak.type = t; c.streak.n = t ? 1 : 0; }
  const rs = S.rttsStats || {};
  const rb = (S.hl && S.hl.bat) ? S.hl.bat : {};   // 7차: 경기 타격 성적(커뮤니티 반응용)
  c.lastGame = { result: res, score: g.score, oppId: g.oppId, year: c.year || 1, no: idx + 1, errors: c.pos === "P" ? 0 : (rs.errors || 0), great: c.pos === "P" ? 0 : (rs.great || 0),
    ab: rb.ab || 0, h: rb.h || 0, b2: rb.b2 || 0, b3: rb.b3 || 0, hr: rb.hr || 0, rbi: rb.rbi || 0, bb: rb.bb || 0, so: rb.so || 0, key: !!g.key, keyTag: g.keyTag || "" };
}

// ── 계약서: 기간 · 연봉 · 팀 순위 · 구단 한 줄 평가 ─────────────
function careerSalaryBase(league, ovr) {
  const o = clamp(Number(ovr) || 60, 30, 99);
  if (league === "kbo") return Math.round((3000 + Math.max(0, o - 60) * 190) / 50) * 50;
  if (league === "mlb") return Math.round((12000 + Math.max(0, o - 72) * 2600) / 500) * 500;
  return 0;
}
function careerTermsFor(c, opt, kind, grade) {
  const league = opt.league || (c && c.league) || "kbo";
  const ovr = c ? careerOvr(c) : 60;
  const g = grade || (c && c.lastGrade) || "C";
  const gradeMul = { S: 1.30, A: 1.16, B: 1.04, C: 0.96, D: 0.90, E: 0.84, F: 0.78 }[g] || 0.95;
  let years = 1, salary = 0;
  if (league === "hs") { years = 1; salary = 0; }
  else if (kind === "promote") { years = league === "kbo" ? 2 : 3; salary = Math.max(600, Math.round(careerSalaryBase(league, ovr) * 0.92 / 50) * 50); }
  else if (kind === "transfer") { years = (g === "S" || g === "A") ? 3 : 2; salary = Math.round(careerSalaryBase(league, ovr) * 1.12 * gradeMul / 50) * 50; }
  else { years = (g === "S" || g === "A" || g === "B") ? 2 : 1; salary = Math.round(careerSalaryBase(league, ovr) * gradeMul / 50) * 50; }
  return { years: years, salary: salary, rank: careerClubRankHint(opt.id) };
}
function careerDecorateOffer(p, opt, kind) {
  if (!opt) return;
  if (opt.years == null || opt.salary == null) {
    const t = careerTermsFor(career || S.career, opt, kind, p && p.grade);
    opt.years = t.years; opt.salary = t.salary; opt.rank = t.rank;
  }
  if (opt.rank == null) opt.rank = careerClubRankHint(opt.id);
  if (!opt.evalLine) { const cb = careerClub(opt.id); opt.evalLine = opt.tag || (cb && cb.tag) || "전통의 명문 구단"; }
}

// ── 커뮤니티(팬·기자 인터넷 글) ───────────────────────────────
function careerCommSrcCls(src) { return src === "뉴스" ? "news" : src === "엠팍" ? "mp" : src === "에펨코" ? "fm" : "yg"; }
function careerCommAdd(c, post) {
  if (!c) return null;
  if (!Array.isArray(c.community)) c.community = [];
  const p = Object.assign({ id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), src: "엠팍", tag: "잡담", time: "방금 전", likes: 5 + Math.floor(Math.random() * 60), comments: [] }, post || {});
  p.srcCls = careerCommSrcCls(p.src);
  c.community.unshift(p);
  if (c.community.length > 24) c.community.length = 24;
  return p;
}
function careerCommFlag(c, key) { if (!Array.isArray(c.commFlags)) c.commFlags = []; if (c.commFlags.indexOf(key) >= 0) return false; c.commFlags.push(key); if (c.commFlags.length > 80) c.commFlags = c.commFlags.slice(-80); return true; }
function careerCommAddState(c) {
  const h = c.history && c.history.length ? c.history[c.history.length - 1] : null;
  if (h && careerCommFlag(c, "grade:" + h.year + ":" + h.grade + ":" + h.club)) {
    const g = h.grade;
    const tbl = {
      S: ["역대급 시즌!", "리그를 지배했다 — 만장일치 시즌 MVP급 활약", "올 시즌 " + c.name + " 폼 미쳤다"],
      A: ["A등급 시즌!", "리그 최상위권 활약 — 다음 계약서가 기다린다", "이 정도면 확실한 주전"],
      B: ["B등급 시즌", "준수한 시즌 보냈다 — 성장세면 다음은 A 각", "무난하게 자기 몫은 해냈다"],
      C: ["C등급 시즌", "기복은 있지만 가능성은 보였다", "아직 갈 길이 멀다"],
      D: ["D등급 시즌", "기대 이하 — 비시즌 특타 필요하다", "폼이 흔들렸다"],
      E: ["E등급 시즌", "사실상 시즌 망쳤다… 반등 필요", "전지훈련부터 다시 시작해야"],
      F: ["F등급 시즌…", "이 정도면 방출 이야기 나올 수준", "심각하다. 근본적인 수정 필요"]
    };
    const t = tbl[g] || tbl.C;
    careerCommAdd(c, { src: (g === "S" || g === "F") ? "야갤" : "엠팍", tag: "시즌 평가", title: "[" + careerClubShort(h.club) + "] " + c.name + " " + careerHistYearText(h) + " " + g + "등급 평가 — " + t[0], body: t[1] + ". (" + h.score + "점 · OVR " + h.ovr + (h.next && h.next !== h.club ? " → " + careerClubShort(h.next) + " 이적" : "") + ")", comments: [t[2], g === "S" ? "계약서 미쳤겠다" : (g === "F" ? "팬 미쳐버리겠다" : "다음 시즌이 더 중요")] });
  }
  const st = c.streak || {};
  if (st.type === "W" && (st.n || 0) >= 2 && careerCommFlag(c, "streak:W:" + (st.n >= 3 ? 3 : 2) + ":" + (c.games || 0) + ":" + (c.year || 1))) {
    careerCommAdd(c, { src: "야갤", tag: "분위기", title: "🔥 " + careerClubShort(c.club) + " " + st.n + "연승 가도! " + c.name + "도 분위기 탔다", body: "팀이 미친 듯이 이긴다. " + c.name + "의 수비가 경기 흐름을 바꿨다는 분석.", comments: ["가을야구 가자!!", "이대로만 가면 우승 각"] });
  }
  if (st.type === "L" && (st.n || 0) >= 2 && careerCommFlag(c, "streak:L:" + (st.n >= 3 ? 3 : 2) + ":" + (c.games || 0) + ":" + (c.year || 1))) {
    careerCommAdd(c, { src: "야갤", tag: "분위기", title: "😩 " + careerClubShort(c.club) + " " + st.n + "연패 늪… " + c.name + "까지 침묵", body: "타선이 터지지 않는다. 팬들은 라인업 교체를 요구하는 중.", comments: ["오늘도 졌다", "감독 뭐하냐"] });
  }
  const lg = c.lastGame;
  if (lg && lg.errors > 0 && careerCommFlag(c, "err:" + (lg.year || 1) + ":" + (lg.no || 0))) {
    careerCommAdd(c, { src: "엠팍", tag: "실책", title: "❌ " + c.name + " 실책… 어려운 타구도 아니었는데", body: "글러브를 맞고 공이 빠졌다. 팬들 탄식이 흘러나왔다.", comments: ["저건 좀 심했다", "다음 경기에서 만회하자"] });
  }
  if (lg && lg.great > 0 && careerCommFlag(c, "great:" + (lg.year || 1) + ":" + (lg.no || 0))) {
    careerCommAdd(c, { src: "엠팍", tag: "호수비", title: "🧤 " + c.name + " 다이빙 캐치 — 오늘의 호수비각", body: "몸을 던지는 수비로 안타 하나를 지워냈다. 영상이 벌써 난리다.", comments: ["이게 프로다", "내야가 든든하다"] });
  }
  // 7차: 내 타격 성적(홈런·멀티히트·삼진·무안타)에 반응하는 커뮤니티 글
  if (lg && (lg.ab || 0) > 0) {
    const bk = (lg.year || 1) + ":" + (lg.no || 0);
    const lineTxt = lg.ab + "타수 " + (lg.h || 0) + "안타" + ((lg.hr || 0) > 0 ? " " + lg.hr + "홈런" : "") + ((lg.rbi || 0) > 0 ? " " + lg.rbi + "타점" : "");
    if ((lg.hr || 0) >= 1 && careerCommFlag(c, "bat:hr:" + bk)) {
      careerCommAdd(c, { src: "야갤", tag: "홈런", title: "💥 " + c.name + " 홈런 폭발! " + lineTxt, body: "담장을 넘기는 큰 타구에 홈 관중이 들썩였다. " + careerClubShort(c.club) + " 타선에 힘이 붙는다는 평가.", comments: ["폼 미쳤다 진짜", "오늘 치킨은 내가 쏜다"] });
    } else if ((lg.h || 0) >= 2 && careerCommFlag(c, "bat:multi:" + bk)) {
      careerCommAdd(c, { src: "엠팍", tag: "멀티히트", title: "🔥 " + c.name + " 멀티히트 — " + lineTxt, body: "꾸준한 타격감. " + careerClubShort(c.club) + " 공격에 힘이 실렸다.", comments: ["이 정도면 상위 타선감", "타격폼 봐라 예쁘다"] });
    }
    if ((lg.so || 0) >= 2 && careerCommFlag(c, "bat:so:" + bk)) {
      careerCommAdd(c, { src: "야갤", tag: "삼진", title: "😤 " + c.name + " 삼진 " + lg.so + "개… 방망이가 무겁다", body: lineTxt + ". 타이밍이 계속 어긋나며 물러섰다. 다음 경기 반등이 필요하다.", comments: ["오늘은 그냥 넘어가자", "특타 지시 내려라"] });
    }
    if ((lg.ab || 0) >= 3 && (lg.h || 0) === 0 && (lg.so || 0) < 2 && careerCommFlag(c, "bat:ohfor:" + bk)) {
      careerCommAdd(c, { src: "에펨코", tag: "부진", title: "😮‍💨 " + c.name + " " + lg.ab + "타수 무안타… 오늘은 침묵", body: "잘 맞은 타구도 야수 정면으로 향했다. " + careerClubShort(c.club) + " 타선 전체가 답답했다.", comments: ["운도 없었다", "내일 터지면 된다"] });
    }
  }
  const m = careerMil(c);
  if (m && m.status === "none" && careerMilCanAct(c) && careerAge(c) >= 22 && careerCommFlag(c, "mil:ask:" + Math.min(3, careerAge(c) - 21))) {
    careerCommAdd(c, { src: "엠팍", tag: "병역", title: "❓ " + c.name + " 군대는 언제 가나요? 팬들 갑론을박", body: "상무 입대설과 아시안게임 도전설이 동시에 흘러나온다. OVR이 높으면 아시안게임 면제 카드가 낫다는 의견이 많다.", comments: ["상무 가면 경기 감각 살려서 좋다", "아시안게임 가서 금메달 따오자"] });
  }
  if (m && m.status === "none" && m.defer && careerCommFlag(c, "mil:defer:" + (c.year || 1))) {
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: c.name + ", 병역 보류 선언… \"아시안게임 금메달로 면제 받겠다\"", body: "국가대표 승선을 노리는 상황. 대표팀에서 우승하면 병역 면제, 탈락하면 미필로 남는다.", comments: ["멘탈 강하다", "꼭 금메달 따라!"] });
  }
  if (m && m.status === "exempt" && careerCommFlag(c, "mil:exempt")) {
    careerCommAdd(c, { src: "뉴스", tag: "병역", title: "[속보] " + c.name + " 아시안게임 금메달 → 병역 면제 확정!", body: "병역 걱정 없는 커리어가 됐다. \"이제 야구에만 집중하겠다\" 소감.", comments: ["부럽다 진짜 ㅋㅋ", "축하합니다!!"] });
  }
  if (m && m.status === "done" && careerCommFlag(c, "mil:done:" + (c.year || 1))) {
    careerCommAdd(c, { src: "엠팍", tag: "병역", title: "🎉 " + c.name + " 제대 — 군필 복귀전 기대감", body: "복무를 마치고 돌아온다. 공백을 딛고 폼을 되찾으면 팀 전력에 큰 힘이 된다는 평가.", comments: ["군필 폼 기대해봅니다", "전역 후 첫 홈런 가자"] });
  }
  if (c.pending && Array.isArray(c.pending.offers) && c.pending.offers.length && careerCommFlag(c, "rumor:" + (c.pending.year || 1) + ":" + c.pending.verdict)) {
    const names = c.pending.offers.map(function (o) { return o.short || o.name; }).join(", ");
    const stay = c.pending.stayOption ? (" vs " + (c.pending.stayOption.short || c.pending.stayOption.name) + " 잔류") : "";
    if (c.pending.from === "hs") {
      careerCommAdd(c, { src: "뉴스", tag: "드래프트", title: "🎉 [KBO 신인 드래프트] " + c.name + " 지명! " + names + " … 어느 구단으로 갈까", body: "고교 3학년 졸업 시즌에 KBO 신인 드래프트 지명을 받았다. 입단할 KBO 구단을 고르는 단계다.", comments: ["드래프트 지명 축하!!", "KBO에서도 잘하자"] });
    } else {
      careerCommAdd(c, { src: "야갤", tag: "계약", title: "✍️ [계약서 루머] " + c.name + ", " + names + stay + "… 어디에 사인할까", body: c.pending.verdict === "promoted" ? "상위 무대 영입 오퍼가 도착했다. 계약 기간과 연봉을 따져봐야 한다." : "이적 오퍼가 쏟아진다. 잔류가 유리할까, 이적이 나을까.", comments: ["연봉 보고 가자", "주전 보장되는 곳으로"] });
    }
  }
  if (c.league === "kbo" && careerOvr(c) >= 82 && careerKboSeasonNo(c) >= CAREER_MLB_SEASONS && careerCommFlag(c, "mlb:" + (c.year || 1))) {
    careerCommAdd(c, { src: "뉴스", tag: "MLB", title: "[스카우트 포착] MLB 구단 스카우트, " + c.name + " 집중 관찰", body: "메이저리그 수개 구단 스카우트가 최근 경기 직관 명단에 이름을 올렸다. 포스팅 요건(KBO " + CAREER_MLB_SEASONS + "시즌+ · OVR 82+ · S/A급 성적)을 넘긴 상태.", comments: ["메이저 가서도 통할까", "포스팅 가즈아"] });
  }
}
function careerCommEnsure(c) {
  if (!c) return;
  if (!Array.isArray(c.community)) c.community = [];
  if (!c.community.length) {
    if (c.league === "hs") {
      careerCommAdd(c, { src: "엠팍", tag: "고교", title: "[" + careerClubShort(c.club) + "] " + c.pos + " " + c.name + ", 스카우트 리포트 '전국 상위권 유망주'", body: "수비 첫발과 어깨가 이미 프로급이라는 평가. 타격까지 자리 잡으면 KBO 드래프트 상위 지명이 확실시된다는 전망.", comments: ["이 친구 진짜 크는 중", "우리 팀 지명 가자 ㅋㅋ"] });
      careerCommAdd(c, { src: "에펨코", tag: "떡밥", title: careerClubShort(c.club) + " " + c.name + " KBO 지명 가능할까?", body: "고교 시즌 평가만 잘 받으면 된다고 봄. OVR 60을 넘기면 드래프트 지명 조건 충족.", comments: ["지명은 가겠지 ㅋㅋ", "성적도 돼야 함"] });
    } else if (c.league === "kbo") {
      careerCommAdd(c, { src: "엠팍", tag: "입단", title: "[" + careerClubShort(c.club) + "] " + c.name + " 입단 — 신인왕 후보로 점찍었다", body: careerClubShort(c.club) + "가 " + c.name + "을(를) 주전 경쟁에 바로 투입한다. OVR " + careerOvr(c) + ", 훈련태도 좋다는 소문.", comments: ["첫 시즌 기대된다", "주전 자리 꼭 잡자"] });
      careerCommAdd(c, { src: "야갤", tag: "떡밥", title: "신인 " + c.name + " 보고서 — \"수비는 이미 프로급\"", body: "스카우트 리포트에는 \"첫발과 송구가 좋고, 타격은 시즌을 거치며 늘 것\"이라고 적혀 있다.", comments: ["수비 좋으면 주전 금방 찬다", "타격만 터지면 대박"] });
    } else {
      careerCommAdd(c, { src: "뉴스", tag: "MLB", title: c.name + ", " + careerClubShort(c.club) + " 입단… \"메이저에서 증명하겠다\"", body: "한국에서 이름을 날린 뒤 당당히 메이저 무대를 밟았다. OVR " + careerOvr(c) + ".", comments: ["메이저 가는 선수들 대단", "잘 적응하길"] });
      careerCommAdd(c, { src: "엠팍", tag: "MLB", title: "MLB " + careerClubShort(c.club) + " " + c.name + " 스카우팅 리포트", body: "수비와 주력은 이미 메이저 평균 이상. 타격 생산성만 받쳐 주면 주전 각.", comments: ["MLB도 가는구나", "여기서도 잘하자"] });
    }
  }
  careerCommAddState(c);
}
function careerCommMore(c) {
  if (!c) return null;
  const m = careerMil(c); const L = CAREER_LEAGUES[c.league];
  const pool = [];
  if (c.league === "hs") {
    pool.push({ src: "엠팍", tag: "고교", title: "[" + careerClubShort(c.club) + "] " + c.name + " 타격 폼 물올랐다… 프로 스카우트 줄줄이", body: "최근 3경기 연속 강한 타구. 하체 중심 이동이 좋아졌다는 지적.", comments: ["폼 진짜 예쁘다", "지명 확정 가자"] });
    pool.push({ src: "에펨코", tag: "유망주", title: careerClubShort(c.club) + " " + c.pos + " " + c.name + ", 전국 대회에서 눈도장", body: "수비 범위가 넓다는 평가. 어깨도 좋아 보인다.", comments: ["상위 지명 각", "내년 시즌이 기대된다"] });
  } else {
    pool.push({ src: "엠팍", tag: "분석", title: "데이터로 본 " + c.name + " — " + careerStageText(c) + " 지표", body: "경기당 처리 " + ((c.season.po || 0) + (c.season.a || 0)) + ", 실책 " + (c.season.errors || 0) + ". 안정감이 붙었다는 분석.", comments: ["숫자가 말해준다", "이대로만 가자"] });
    pool.push({ src: "야갤", tag: "토론", title: c.name + " vs 리그 동포지션 비교 — 누가 낫냐?", body: "수비는 " + c.name + "이 낫다는 글이 많고, 타격은 아직 논쟁 중.", comments: ["무조건 " + c.name, "타격은 좀 더 봐야"] });
    pool.push({ src: "뉴스", tag: "인터뷰", title: "\"" + c.name + "\" 훈련 비화 — 집중 훈련으로 바뀐 것", body: "쉬는 날도 개인 훈련을 놓지 않는다는 후문이다.", comments: ["노력형은 안 망한다", "존경합니다"] });
  }
  if (m && m.status === "none") pool.push({ src: "엠팍", tag: "병역", title: c.name + " 병역 선택은? — \"" + (m.defer ? "아시안게임 간다는데" : "아직 미정") + "\"", body: "팬들은 빠른 정리를 바라는 분위기. OVR " + careerOvr(c) + ".", comments: ["아시안게임 금메달 가자", "상무도 좋은 선택"] });
  if (m && (m.status === "sangmu" || m.status === "active")) pool.push({ src: "뉴스", tag: "병역", title: c.name + (m.status === "sangmu" ? " 상무 복무 중… 구단 \"돌아오면 바로 쓴다\"" : " 현역 복무 중… 복귀 날짜만 기다린다"), body: "복무 중 기량 유지가 관건이다.", comments: ["얼른 돌아와", "건강하게 제대해"] });
  if (c.league === "kbo" && careerOvr(c) >= 82) pool.push({ src: "뉴스", tag: "MLB", title: "MLB 포스팅 가능성? — " + c.name + " 스카우트 관심", body: "포스팅 요건 OVR 82를 넘긴 상태. KBO " + CAREER_MLB_SEASONS + "시즌 이상과 S/A급 성적이 관건.", comments: ["메이저 가자!", "포스팅 금액 궁금하다"] });
  const recentTitles = (c.community || []).slice(0, 4).map(function (p) { return p.title; });
  const fresh = pool.filter(function (p) { return recentTitles.indexOf(p.title) < 0; });
  const cand = fresh.length ? fresh : pool;
  const pick = cand[Math.floor(Math.random() * cand.length)];
  const added = careerCommAdd(c, pick);
  saveCareer();
  return added;
}
function careerCommOpinion(c) {
  const m = careerMil(c), out = [];
  if (c.league === "hs") out.push({ t: "고교 유망주 주목도", b: c.name + " — 스카우트 평가 " + (careerOvr(c) >= 60 ? "상위 지명권" : "지명 가능권") + " (OVR " + careerOvr(c) + ")" });
  else if (c.league === "kbo") out.push({ t: "리그 내 입지", b: careerClubName(c.club) + " " + c.pos + " — OVR " + careerOvr(c) + " (" + careerOvrGrade(careerOvr(c)) + "등급)" });
  else out.push({ t: "MLB 입지", b: careerClubName(c.club) + " " + c.pos + " — OVR " + careerOvr(c) + (c.goals && c.goals.allStar ? " · 올스타 달성" : " · 올스타 도전") });
  if (m.status === "none") {
    const h = careerHash(c.name);
    out.push({ t: "병역 여론", b: m.defer ? "병역 보류 중 — '아시안게임 우승 가자' 여론이 다수" : ("'아시안게임 도전 " + (35 + h % 20) + "% vs 상무 입대 " + (30 + (h >> 3) % 20) + "%'") });
  } else if (m.status === "exempt") out.push({ t: "병역 여론", b: "\"면제 확정, 이제 야구만 하자\"" });
  else if (m.status === "done") out.push({ t: "병역 여론", b: "\"군필 폼 기대된다\"" });
  else out.push({ t: "병역 여론", b: (m.status === "sangmu" ? "상무" : "현역") + " 복무 중 — \"제대하면 주전 각\"" });
  const h = c.history && c.history.length ? c.history[c.history.length - 1] : null;
  out.push({ t: "최신 여론", b: h ? (careerHistYearText(h) + " " + h.grade + "등급 평가 · " + (c.streak && c.streak.type ? ((c.streak.type === "W" ? "최근 " + c.streak.n + "연승" : "최근 " + c.streak.n + "연패") + " 분위기") : "다음 시즌 기대")) : "고교 시즌 첫 평가를 기다리는 중" });
  return out.slice(0, 3);
}

// ═════════════════════════════════════════════════════════════
// 18차: KBO 전체 선수단(1,037명) 연동 · 자동 시뮬 · 개인 기록 누적 · 가을야구
// ═════════════════════════════════════════════════════════════

// 현재 'KBO 로테이션·선발'용 경기 번호 — 정규시즌은 라운드(c.games), 가을야구는 정규 144 이후 시리즈·차전 번호
function careerKboGameNo(c) {
  if (c && c.postseason && c.postseason.series && c.postseason.active) return KBO_SEASON_GAMES + (c.postseason.series.stageIdx || 0) * 12 + (c.postseason.series.gameNo || 1);
  return (c && c.games != null) ? c.games : 0;
}

// 18차: 1군 전체 로스터의 불펜 투수(핵심 140명 외) — 선발 로테이션 뒤에 명단으로만 합류(경기 선발은 항상 핵심 5인 로테이션)
function careerKboBullpenExtra(clubId, corePitchers) {
  const arr = (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) || [];
  const core = careerKboCoreNames(clubId);
  const alias = (typeof KBO_FULL_CORE_ALIAS !== "undefined") ? KBO_FULL_CORE_ALIAS : {};
  const out = [];
  for (let i = 0; i < arr.length && out.length < 4; i++) {
    const a = arr[i], nm = a[0], pos = a[2], grp = a[3], bt = a[4] || "";
    if (grp !== "1") continue;
    if (!(pos === "P" || pos === "SP" || pos === "RP" || pos === "CL")) continue;
    if (core[nm] || (alias[nm] && core[alias[nm]])) continue;
    if (corePitchers.some(function (p) { return p.name === nm; })) continue;
    out.push({ num: a[1] || "", name: nm, era: "—", velo: 0, role: "RP", throws: bt.indexOf("좌투") === 0 ? "좌" : "우", arsenal: ["four", "slider", "change"], sig: "직구",
      tat: { vel: 55, ctl: 55, brk: 55, sta: 55 }, bullpen: true });
  }
  return out;
}

// 구단 핵심 140명 이름 집합 (KBO_ROSTERS 그대로 — 상세 스텟·공식 구종 100% 보존)
// 27차: benchObj(핵심 백업) 포함 · fill(1군 비핵심 보충) 제외
function careerKboCoreNames(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = true; });
  (r.benchObj || []).forEach(function (p) { out[p.name] = true; });
  (r.pitchers || []).forEach(function (p) { out[p.name] = true; });
  return out;
}
function careerKboCoreEntries(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = p; });
  (r.benchObj || []).forEach(function (p) { out[p.name] = p; });
  (r.pitchers || []).forEach(function (p) { out[p.name] = p; });
  return out;
}
// 27차: KBO 선수 OVR — 컨센서스 finalOvr 우선, 없으면 기존 careerOvrFor(pos, stats) 로 계산
function careerKboPlayerOvr(pos, stats, finalOvr) { return (finalOvr != null) ? Number(finalOvr) : careerOvrFor(pos, stats); }
function careerKboRosterList(clubId) {
  const arr = (typeof KBO_FULL_ROSTER !== "undefined" && KBO_FULL_ROSTER[clubId]) || [];
  const core = careerKboCoreNames(clubId);
  const coreNum = careerKboCoreNumbers(clubId);
  const coreEnt = careerKboCoreEntries(clubId);
  const alias = (typeof KBO_FULL_CORE_ALIAS !== "undefined") ? KBO_FULL_CORE_ALIAS : {};
  const posL = (typeof KBO_FULL_POS_LABEL !== "undefined") ? KBO_FULL_POS_LABEL : {};
  const grpL = (typeof KBO_FULL_GROUP_LABEL !== "undefined") ? KBO_FULL_GROUP_LABEL : {};
  // 같은 이름이 구단 안에 둘 이상(동명이인)이면 등번호로 핵심 140명을 가린다 (예: KIA 김선빈 #3 vs #125 · SSG 김민준 #40 vs 번호 미정)
  const nameCount = {};
  arr.forEach(function (a) { nameCount[a[0]] = (nameCount[a[0]] || 0) + 1; });
  return arr.map(function (a) {
    const pos = a[2] || "P", grp = a[3] || "1", num = a[1] || "";
    const cn = core[a[0]] ? a[0] : (alias[a[0]] && core[alias[a[0]]] ? alias[a[0]] : null);
    let isCore = false;
    if (cn) {
      const cnum = coreNum[cn] == null ? "" : String(coreNum[cn]);
      isCore = nameCount[a[0]] > 1 ? (cnum !== "" && num === cnum) : true;
    }
    const ce = (isCore && cn && coreEnt[cn]) ? coreEnt[cn] : null;
    const ovr = ce ? { recOvr: ce.recOvr, repDelta: ce.repDelta, finalOvr: ce.finalOvr, note: ce.ovrNote || "" } : null;
    return { name: a[0], num: num, pos: pos, posKr: posL[pos] || pos, group: grp, groupKr: grpL[grp] || grp, bt: a[4] || "", core: isCore, ovr: ovr };
  });
}
function careerKboCoreNumbers(clubId) {
  const r = KBO_ROSTERS[clubId]; const out = {};
  if (!r) return out;
  (r.lineupObj || []).forEach(function (p) { if (!p.fill) out[p.name] = String(p.num); });
  (r.benchObj || []).forEach(function (p) { out[p.name] = String(p.num); });
  (r.pitchers || []).forEach(function (p) { out[p.name] = String(p.num); });
  return out;
}
function careerKboRosterCounts(clubId) {
  const m = (typeof KBO_FULL_ROSTER_META !== "undefined" && KBO_FULL_ROSTER_META[clubId]) || null;
  if (m) return { total: m.total, "1": m.g1, Y: m.y, M: m.m, A: m.a, core: m.core, all: m.g1 + m.y + m.m + m.a };
  const list = careerKboRosterList(clubId); const c = { total: list.length, "1": 0, Y: 0, M: 0, A: 0, core: 0 };
  list.forEach(function (p) { c[p.group] = (c[p.group] || 0) + 1; if (p.core) c.core++; });
  c.all = c.total;
  return c;
}
function careerKboFullTotal() {
  let n = 0; CAREER_CLUBS.kbo.forEach(function (x) { n += careerKboRosterCounts(x.id).total; });
  return n;
}

// 상대 선발 투수 미리보기 — careerTeamObject 의 로테이션 공식과 정확히 같은 선수를 고른다
function careerKboPitcherPreview(clubId, c) {
  const r = KBO_ROSTERS[clubId]; if (!r) return null;
  const sps = (r.pitchers || []).filter(function (p) { return p.role === "SP1" || p.role === "SP2" || p.role === "SP3"; });
  if (!sps.length) return null;
  const gNo = careerKboGameNo(c);
  const rot = (gNo + careerHash(clubId + ":" + ((c && c.year) || 1))) % sps.length;
  const p = sps[rot];
  const bk = (typeof PITCH_BOOK !== "undefined") ? PITCH_BOOK : {};
  const kr = (p.arsenal || []).map(function (k) { return (bk[k] && bk[k].name) || k; });
  return { name: p.name, num: p.num, throws: p.throws || "", era: p.era || "—", sig: p.sig || "", arsenal: (p.arsenal || []).slice(), arsenalKr: kr, role: p.role || "" };
}

function careerKboApplyResult(st, aId, bId, res) {
  // res: "승" = a 승 · "패" = b 승 · "무" = 무승부
  const ta = st.teams.find(function (t) { return t.id === aId; }), tb = st.teams.find(function (t) { return t.id === bId; });
  if (!ta || !tb) return;
  if (res === "승") { ta.w++; tb.l++; } else if (res === "패") { tb.w++; ta.l++; } else { ta.d = (ta.d || 0) + 1; tb.d = (tb.d || 0) + 1; }
}
function careerKboSimOtherGames(c, st, r) {
  // 라운드 r의 5경기 중 '우리 경기'를 뺀 나머지 4경기를 그 해 시즌 전력(동적)으로 시뮬 (모든 팀이 매 라운드 정확히 1경기)
  const year = (c && c.year) || 1;
  const rounds = careerKboRoundRounds(year);
  const pairs = rounds[r] || [];
  for (let k = 0; k < pairs.length; k++) {
    const a = pairs[k][0], b = pairs[k][1];
    if (a === c.club || b === c.club) continue;
    const sa = careerKboSeasonScore(a, year), sb = careerKboSeasonScore(b, year);
    const pA = careerKboWinProb(sa, sb);
    const rnd = Math.random();
    let res;
    if (rnd < CAREER_KBO_DRAW_P) res = "무"; else res = (rnd < CAREER_KBO_DRAW_P + (1 - CAREER_KBO_DRAW_P) * pA) ? "승" : "패";
    careerKboApplyResult(st, a, b, res);
  }
}
function careerKboSimScore(res) {
  if (res === "무") { const v = Math.floor(Math.random() * 5); return v + ":" + v; }
  const hi = 2 + Math.floor(Math.random() * 6);            // 2~7득점
  const lo = Math.max(0, hi - (1 + Math.floor(Math.random() * 4)));
  return res === "승" ? (hi + ":" + lo) : (lo + ":" + hi);
}
// 우리 팀 경기 1경기 시뮬 (자동 시뮬 구간) — 순위표·팀 승패·개인 시즌 기록(타격/수비/투구)을 함께 누적
function careerKboSimOurRound(c, st, r, silent) {
  const g = st.schedule[r]; if (!g) return null;
  const meId = c.club, oppId = g.oppId, year = c.year || 1;
  const my = careerKboSeasonScore(meId, year) + careerKboUserBoost(c), op = careerKboSeasonScore(oppId, year);
  const pMy = careerKboWinProb(my, op);
  const rnd = Math.random();
  let res;
  if (rnd < CAREER_KBO_DRAW_P) res = "무"; else res = (rnd < CAREER_KBO_DRAW_P + (1 - CAREER_KBO_DRAW_P) * pMy) ? "승" : "패";
  g.done = true; g.result = res; g.score = careerKboSimScore(res); g.played = false;
  careerKboApplyResult(st, meId, oppId, res);
  careerKboSimOtherGames(c, st, r);   // 18차: 같은 라운드의 다른 4경기도 함께 시뮬 (모든 팀이 매 라운드 1경기씩)
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  const t = res === "승" ? "W" : (res === "패" ? "L" : null);
  if (t && c.streak.type === t) c.streak.n++; else { c.streak.type = t; c.streak.n = t ? 1 : 0; }
  // 개인 기록 누적 (시뮬 경기)
  const line = careerSimPersonalLine(c, res, r);
  if (line) { careerAddStats(c.season, line); careerAddStats(c.total, line); }
  if (!silent) { c.lastSim = { year: c.year || 1, no: r + 1, oppId: oppId, result: res, score: g.score, key: !!g.key }; }
  return res;
}
// 시뮬 경기 1경기 개인 기록 — 현실적인 타율·홈런·수비·투구 라인 (포지션·스텟 반영)
function careerSimPersonalLine(c, res, r) {
  const gs = zeroCareerStats();
  const isP = c.pos === "P";
  const s = c.stats || {};
  const con = clamp(Number(s.con) || 60, 30, 99), pow = clamp(Number(s.pow) || 60, 30, 99), eye = clamp(Number(s.eye) || 60, 30, 99), spd = clamp(Number(s.spd) || 60, 30, 99), fld = clamp(Number(s.fld) || 60, 30, 99);
  if (isP) {
    // 선발 투수는 팀 144경기 중 약 1/7(+직접 플레이 경기) 등판 — 시뮬 구간에서는 r % 7 === slot 인 라운드에 선발
    const slot = careerHash("pslot:" + c.club + ":" + (c.year || 1)) % 7;
    if ((r % 7) !== slot) return null;
    const vel = clamp(Number(s.vel) || 60, 30, 99), ctl = clamp(Number(s.ctl) || 60, 30, 99), brk = clamp(Number(s.brk) || 60, 30, 99);
    const skill = ctl * 0.42 + brk * 0.36 + vel * 0.22;
    const outs = 14 + Math.floor(Math.random() * 9);                       // 4.2~7.2이닝
    const eraSkill = clamp(3.05 + (68 - skill) * 0.075, 1.6, 7.0);
    let runs = 0; const exp = eraSkill * (outs / 27);
    for (let i = 0; i < 6; i++) if (Math.random() < exp / 6) runs++;
    const hits = clamp(Math.round(outs / 3 * (1.0 + Math.random() * 0.35) + runs * 0.4), 2, 14);
    const k = clamp(Math.round(outs / 3 * (0.72 + (brk - 60) * 0.006) + Math.random() * 2), 0, 14);
    gs.games = 1; gs.outs = outs; gs.runs = runs; gs.hits = hits; gs.k = k; gs.wins = res === "승" ? 1 : 0;
    return gs;
  }
  // 야수: 경기당 타석 3~5 (타순 상위일수록 4~5)
  const kslot = careerHash("bslot:" + c.club + ":" + (c.year || 1)) % 9;
  const pa = 4 + (Math.random() < (kslot <= 3 ? 0.62 : 0.32) ? 1 : 0) - (Math.random() < 0.10 ? 1 : 0);
  const bbP = clamp(0.062 + (eye - 60) * 0.0016, 0.03, 0.165);
  const hitP = clamp(0.238 + (con - 60) * 0.0024 + (eye - 60) * 0.0006, 0.15, 0.36);
  const hrP = clamp(0.017 + (pow - 60) * 0.0024, 0.004, 0.078);
  const b2P = clamp(0.052 + (pow - 60) * 0.0009, 0.028, 0.09), b3P = 0.004 + Math.max(0, spd - 68) * 0.0005;
  const soP = clamp(0.235 - (con - 60) * 0.0018 - (eye - 60) * 0.0008, 0.085, 0.36);
  for (let i = 0; i < pa; i++) {
    if (Math.random() < bbP) { gs.bb++; continue; }
    gs.ab++;
    if (Math.random() < hitP) {
      const r3 = Math.random();
      if (r3 < hrP) { gs.hr++; gs.h++; gs.rbi += 1 + (Math.random() < 0.32 ? 1 : 0); }
      else if (r3 < hrP + b3P) { gs.b3++; gs.h++; }
      else if (r3 < hrP + b3P + b2P) { gs.b2++; gs.h++; }
      else { gs.h++; }
    } else if (Math.random() < soP) gs.so++;
  }
  if (gs.h > gs.hr && Math.random() < 0.42) gs.rbi += 1 + (Math.random() < 0.18 ? 1 : 0);
  // 수비: 포지션별 처리(PO+A) 기대값 · 실책률(fld) · 병살/보살/도루저지
  const pos = c.pos;
  const poBase = pos === "1B" ? 3.6 : (pos === "C" ? 2.1 : (pos === "2B" || pos === "SS" ? 1.2 : (pos === "3B" ? 0.8 : 1.7)));
  const aBase = pos === "SS" ? 2.6 : (pos === "2B" ? 2.2 : (pos === "3B" ? 1.9 : (pos === "1B" ? 0.55 : (pos === "C" ? 0.35 : 0.08))));
  gs.po = Math.round(poBase * (0.45 + Math.random() * 1.05));
  gs.a = Math.round(aBase * (0.45 + Math.random() * 1.05));
  if (Math.random() < clamp(0.082 - (fld - 60) * 0.0017, 0.022, 0.16)) gs.errors = 1;
  if (pos === "SS" || pos === "2B" || pos === "3B") { if (Math.random() < 0.17) gs.dp = 1; }
  else if (pos === "1B") { if (Math.random() < 0.07) gs.dp = 1; }
  if (pos === "LF" || pos === "CF" || pos === "RF") { if (Math.random() < 0.028) gs.ofAssist = 1; }
  if (pos === "C") { if (Math.random() < 0.05) gs.stealsCaught = 1; }
  if (Math.random() < 0.012) gs.great = 1;
  gs.games = 1;
  return gs;
}

function careerKboNextKeyIndex(c, st) {
  for (let i = c.games || 0; i < st.schedule.length; i++) if (st.schedule[i].key) return i;
  return st.schedule.length;
}
// 지금 누르면 자동 시뮬할 경기 수 — 0이면 다음 경기가 바로 핵심 경기
function careerKboToNextKey(c) {
  if (!c || c.league !== "kbo") return { n: 0, idx: 0, isKey: false };
  const st = careerEnsureSeason(c);
  const idx = careerKboNextKeyIndex(c, st);
  const n = Math.max(0, idx - (c.games || 0));
  return { n: n, idx: idx, isKey: n === 0 && idx < st.schedule.length };
}

// 20차: 라이브 시뮬 티커용 1경기 시뮬 — 우리 경기 1경기 + 같은 라운드 다른 4경기를 시뮬하고
//   그 경기의 점수·승패·실시간 순위·개인 시즌 성적 스냅샷을 반환한다
function careerKboSimOne(c) {
  const st = careerEnsureSeason(c);
  const r = c.games || 0;
  if (r >= st.schedule.length) return null;
  const res = careerKboSimOurRound(c, st, r, true);
  c.games = r + 1;
  const g = st.schedule[r];
  const rows = careerStandingsView(c);
  const me = rows.find(function (x) { return x.id === c.club; }) || { rank: 0, w: 0, d: 0, l: 0, pct: 0 };
  const sm = (typeof careerSeasonSummary === "function") ? careerSeasonSummary(c) : null;
  return { no: r + 1, oppId: g.oppId, oppShort: careerClubShort(g.oppId), oppName: careerClubName(g.oppId), oppColor: careerClubColor(g.oppId),
    myShort: careerClubShort(c.club), myColor: careerClubColor(c.club), result: res, score: g.score || "0:0", key: !!g.key, keyTag: g.keyTag || "",
    rank: me.rank, w: me.w, d: me.d, l: me.l, pct: me.pct, games: c.games, total: st.schedule.length, season: sm };
}
// 20차: 자동 시뮬 종료 처리(정규시즌 종료·가을야구 진출·결산) — 티커와 일괄 시뮬이 공유
function careerKboSimFinalize(c, acc) {
  const st = careerEnsureSeason(c);
  const sum = { ok: true, from: acc.from, to: c.games || 0, simmed: acc.k, w: acc.w, l: acc.l, d: acc.d, lines: acc.lines || [], nextKeyIndex: acc.target,
    nextKeyTag: acc.target < st.schedule.length ? (st.schedule[acc.target].keyTag || "") : "", nextOppId: acc.target < st.schedule.length ? st.schedule[acc.target].oppId : null,
    seasonEnded: false, postseasonStarted: false, pending: false, regularOut: null, rankBefore: acc.rankBefore || 0, rankAfter: 0 };
  const sAfter = c.season || zeroCareerStats();
  sum.dSeason = {};
  Object.keys(sAfter).forEach(function (k) { if (typeof sAfter[k] === "number" && typeof (acc.sBefore || {})[k] === "number") sum.dSeason[k] = sAfter[k] - acc.sBefore[k]; });
  const rowsA = careerStandingsView(c); const meRow = rowsA.find(function (x) { return x.id === c.club; }); sum.rankAfter = meRow ? meRow.rank : 0;
  sum.club = c.club;
  if ((c.games || 0) >= KBO_SEASON_GAMES) {
    sum.seasonEnded = true;
    const out = (typeof careerKboRegularEnd === "function") ? careerKboRegularEnd(c) : null;
    sum.regularOut = out;
    sum.postseasonStarted = !!(c.postseason && c.postseason.active);
    sum.pending = !!c.pending;
  }
  saveCareer();
  return sum;
}

// 자동 시뮬: 다음 핵심 경기 전까지(또는 정규시즌 끝까지) 우리 경기 + 리그 전체 경기를 시뮬
function careerKboSimToNextKey(c) {
  const st = careerEnsureSeason(c);
  const from = c.games || 0;
  const target = careerKboNextKeyIndex(c, st);
  const rowsB = careerStandingsView(c); const rankBefore = (rowsB.find(function (x) { return x.id === c.club; }) || {}).rank || 0;
  const sBefore = JSON.parse(JSON.stringify(c.season || zeroCareerStats()));
  const acc = { from: from, target: target, k: 0, w: 0, l: 0, d: 0, lines: [], sBefore: sBefore, rankBefore: rankBefore };
  while ((c.games || 0) < target) {
    const step = careerKboSimOne(c); if (!step) break;
    acc.k++;
    if (step.result === "승") acc.w++; else if (step.result === "패") acc.l++; else acc.d++;
    if (acc.lines.length < 40) acc.lines.push({ no: step.no, oppId: step.oppId, result: step.result, score: step.score });
  }
  return careerKboSimFinalize(c, acc);
}

// ── 가을야구(포스트시즌): WC → 준PO → PO → KS ──────────────────
const KBO_PS_STAGES = [
  { key: "wc",    name: "와일드카드 결정전", short: "WC",   best: 2, maxGames: 2 },
  { key: "junpo", name: "준플레이오프",     short: "준PO", best: 3, maxGames: 5 },
  { key: "po",    name: "플레이오프",       short: "PO",   best: 3, maxGames: 5 },
  { key: "ks",    name: "한국시리즈",       short: "KS",   best: 4, maxGames: 7 }
];
function careerPsStageCfg(key) { for (let i = 0; i < KBO_PS_STAGES.length; i++) if (KBO_PS_STAGES[i].key === key) return KBO_PS_STAGES[i]; return null; }
function careerPsEntryStage(seed) { return seed <= 1 ? 3 : (seed === 2 ? 2 : (seed === 3 ? 1 : 0)); }
function careerPsStagePair(ps, idx) {
  const s = ps.seeds;
  if (idx === 0) return [s[3], s[4]];                 // 4위 vs 5위
  return [s[2 - idx + 1], ps.results[idx - 1]];      // 준PO: 3위 vs WC 승자 · PO: 2위 vs 준PO 승자 · KS: 1위 vs PO 승자
}
function careerPsSimSeries(c, aId, bId, best, aHeadStart) {
  let aw = aHeadStart || 0, bw = 0; const log = [];
  const year = (c && c.year) || 1;
  const pa = careerKboSeasonScore(aId, year) + ((c && aId === c.club) ? careerKboUserBoost(c) : 0);
  const pb = careerKboSeasonScore(bId, year) + ((c && bId === c.club) ? careerKboUserBoost(c) : 0);
  const pA = careerKboWinProb(pa, pb);
  let guard = 0;
  while (aw < best && bw < best && guard++ < 12) {
    if (Math.random() < pA) aw++; else bw++;
    log.push(aw + "-" + bw);
  }
  return { winner: aw >= best ? aId : bId, aw: aw, bw: bw, log: log };
}
function careerStartPostseason(c, seed, rows) {
  const seeds = rows.slice(0, KBO_PLAYOFF_TEAMS).map(function (r) { return r.id; });
  const ps = { year: c.year || 1, seed: seed, seeds: seeds, active: true, champ: false, eliminated: false, done: false, finish: null,
    stageIdx: 0, series: null, results: [null, null, null, null], stageLog: [], log: [], stats: zeroCareerStats() };
  c.postseason = ps;
  careerPostseasonNext(c);
  careerCommAdd(c, { src: "뉴스", tag: "가을야구", title: "🔥 " + careerClubShort(c.club) + " 정규시즌 " + seed + "위 — 가을야구 진출 확정!",
    body: careerClubName(c.club) + "가 144경기 정규시즌을 " + seed + "위로 마치며 상위 5팀 가을야구에 진출했다. " + (seed <= 3 ? (seed === 1 ? "한국시리즈 직행 트랙!" : (seed === 2 ? "플레이오프부터 출격." : "준플레이오프부터 출격.")) : "와일드카드 결정전부터 시작한다."),
    comments: [seed === 1 ? "우승 가자!!" : "가을야구 가즈아", "가을의 전설 쓰자"] });
  return ps;
}
// 유저 팀의 다음 시리즈 준비 — 유저 팀이 없는 앞 단계 시리즈는 자동 시뮬
function careerPostseasonNext(c) {
  const ps = c && c.postseason; if (!ps || !ps.active) return ps;
  const entry = careerPsEntryStage(ps.seed);
  let idx = ps.stageIdx;
  while (idx < entry) {
    const pair = careerPsStagePair(ps, idx), stg = KBO_PS_STAGES[idx];
    if (ps.results[idx] == null) {
      const sim = careerPsSimSeries(c, pair[0], pair[1], stg.best, idx === 0 ? 1 : 0);
      ps.results[idx] = sim.winner;
      ps.stageLog.push({ idx: idx, stage: stg.key, a: pair[0], b: pair[1], winner: sim.winner, aw: sim.aw, bw: sim.bw, simmed: true, log: sim.log });
      ps.log.push(stg.short + " (자동 시뮬): " + careerClubShort(pair[0]) + " vs " + careerClubShort(pair[1]) + " → " + careerClubShort(sim.winner) + " " + sim.aw + "–" + sim.bw + " 진출");
    }
    idx++;
  }
  ps.stageIdx = Math.min(idx, 3);
  const stg = KBO_PS_STAGES[ps.stageIdx];
  const pair = careerPsStagePair(ps, ps.stageIdx);
  const mine = pair[0] === c.club;
  const oppId = mine ? pair[1] : pair[0];
  ps.series = { stageIdx: ps.stageIdx, stage: stg.key, name: stg.name, short: stg.short, best: stg.best, maxGames: stg.maxGames,
    oppId: oppId, oppSeed: ps.seeds.indexOf(oppId) + 1, myW: (ps.stageIdx === 0 && mine) ? 1 : 0, oppW: (ps.stageIdx === 0 && !mine) ? 1 : 0,
    gameNo: 1, games: [], done: false, advantage: (ps.stageIdx === 0 && mine) ? 1 : 0 };
  return ps;
}

// ── 다음 경기 매치업 정보(허브 홈 카드) ─────────────────────────
function careerNextGameInfo(c) {
  if (!c || c.pending) return null;
  if (c.league === "kbo" && c.postseason && c.postseason.active && c.postseason.series) {
    const s = c.postseason.series, stg = KBO_PS_STAGES[s.stageIdx];
    return { type: "post", stage: s.stage, stageName: stg.name, short: stg.short, gameNo: s.gameNo, best: s.best, myW: s.myW, oppW: s.oppW,
      oppId: s.oppId, oppName: careerClubName(s.oppId), oppShort: careerClubShort(s.oppId), oppColor: careerClubColor(s.oppId), oppRank: s.oppSeed,
      key: true, keyTag: stg.name + " " + s.gameNo + "차전", sp: careerKboPitcherPreview(s.oppId, c),
      myRank: c.postseason.seed, myRecord: "", idx: 0, toNextKey: 0 };
  }
  const st = careerEnsureSeason(c);
  const gi = c.games || 0;
  if (gi >= st.schedule.length) return null;
  const g = st.schedule[gi];
  const rows = careerStandingsView(c);
  const meRow = rows.find(function (x) { return x.id === c.club; }), oppRow = rows.find(function (x) { return x.id === g.oppId; });
  const key = !!g.key;
  const isKbo = c.league === "kbo";
  let sp = null;
  if (isKbo) sp = careerKboPitcherPreview(g.oppId, c);
  else { try { const t = careerTeamObject(g.oppId, false, c); sp = (t && t.pitchers && t.pitchers[0]) ? { name: t.pitchers[0].name, era: t.pitchers[0].era || "—", throws: "", arsenalKr: [] } : null; } catch (e) { sp = null; } }
  return { type: "regular", idx: gi, no: gi + 1, total: st.schedule.length, oppId: g.oppId, oppName: careerClubName(g.oppId), oppShort: careerClubShort(g.oppId), oppColor: careerClubColor(g.oppId),
    oppRank: oppRow ? oppRow.rank : 0, oppRecord: oppRow ? (oppRow.w + "승 " + oppRow.d + "무 " + oppRow.l + "패") : "",
    myRank: meRow ? meRow.rank : 0, myRecord: meRow ? (meRow.w + "승 " + meRow.d + "무 " + meRow.l + "패") : "",
    key: key, keyTag: g.keyTag || "", sp: sp, toNextKey: isKbo ? Math.max(0, careerKboNextKeyIndex(c, st) - gi) : 0 };
}
// 19차: 다음 경기 매치업의 홈팀 구장(커리어 KBO = 내 구단 홈구장 / 그 외 = 기본 광주-기아 챔피언스 필드)
function careerNextStadiumInfo(c) {
  if (typeof kboStadiumById !== "function") return null;
  const s = (c && c.league === "kbo" && typeof kboStadiumOfClub === "function") ? kboStadiumOfClub(c.club) : kboStadiumById(KBO_STADIUM_DEFAULT);
  if (!s) return null;
  return { id: s.id, name: s.name, shortName: s.shortName, city: s.city, team: s.team, fenceH: s.fenceH, shape: s.shape };
}
// 최근 5경기 폼 — 경기별 승/패/무 + 추세(HOT 🔥 / 보통 / 슬럼프 ❄)
function careerForm5(c) {
  if (!c) return { list: [], wins: 0, trend: "보통", cls: "mid" };
  const st = careerEnsureSeason(c);
  const done = [];
  for (let i = 0; i < st.schedule.length; i++) { const g = st.schedule[i]; if (g.done) done.push(g.result); }
  const list = done.slice(-5);
  let wins = 0, losses = 0;
  list.forEach(function (r) { if (r === "승") wins++; else if (r === "패") losses++; });
  const trend = list.length >= 3 && wins >= Math.ceil(list.length * 0.8) ? "HOT 🔥" : (list.length >= 3 && losses >= Math.ceil(list.length * 0.8) ? "슬럼프 ❄" : "보통");
  const cls = trend.indexOf("HOT") === 0 ? "hot" : (trend.indexOf("슬럼프") === 0 ? "cold" : "mid");
  return { list: list, wins: wins, trend: trend, cls: cls };
}
