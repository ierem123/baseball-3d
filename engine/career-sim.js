/**
 * engine/career-sim.js — 커리어 리그 시뮬레이션: 팀 오브젝트 생성(KBO 실제 로스터·MLB·고교), 투수 이름 순환,
 *   스타 스텟 보정, 시즌·순위 시뮬레이션, 연봉/계약 조건, 커뮤니티 의견
 *   · 주요 진입점: careerTeamObject/careerApplyTeamsForMatch · quickApplyPitcherNames/careerApplyPitcherNames ·
 *     careerStarPitchKmh/careerStarPitchScalars/careerStarBatScalars · careerBuildSeason/careerEnsureSeason/
 *     careerSimLeagueRound/careerStandingsView · careerTermsFor · careerCommAdd/careerCommOpinion
 * · 의존성: data/teams-world.js, data/kbo-rosters.js, ui/career-core.js.
 */
"use strict";

function careerClubStrength(id) { return KBO_CLUB_STRENGTH[id] != null ? KBO_CLUB_STRENGTH[id] : 0.5; }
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
  if (c.pos === "P") { if (team.pitchers && team.pitchers.length) team.pitchers[0] = Object.assign({}, team.pitchers[0], { name: c.name }); return team; }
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
    const pAll = r.pitchers.map(function (p) { return Object.assign({}, p, { arsenal: (p.arsenal || []).slice() }); });
    const sps = pAll.filter(function (p) { return p.role === "SP1" || p.role === "SP2" || p.role === "SP3"; });
    const gNo = (c && c.games != null) ? c.games : 0;
    const rot = sps.length ? ((gNo + careerHash(clubId + ":" + ((c && c.year) || 1))) % sps.length) : -1;
    const ordered = sps.length ? [sps[rot]].concat(pAll.filter(function (p) { return p !== sps[rot]; })) : pAll;
    const team = { key: clubId, name: club.short, kor: club.short, main: k.main, dark: k.main, light: k.trim, pants: k.pants, cap: k.cap, trim: k.trim, sb: k.sb,
      lineup: r.lineupObj.map(function (p) { return { num: p.num, name: p.name, pos: p.pos, avg: p.avg, tat: p.tat }; }),
      pitchers: ordered };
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
    const gi = Math.min(c.games || 0, Math.max(0, st.schedule.length - 1));
    const g = st.schedule[gi];
    TEAMS.home = careerTeamObject(c.club, true, c);
    TEAMS.away = careerTeamObject(g ? g.oppId : null, false, c);
    careerApplyPitcherNames(c, c.club, g ? g.oppId : null);
  } else {
    TEAMS.home = TEAMS_BASE.home; TEAMS.away = TEAMS_BASE.away;
    quickApplyPitcherNames(!!advanceQuick);   // 바로 한 판 시작일 때만 다음 투수로 순환(타이틀 복귀에선 이름 유지)
  }
  careerUpdateTeamChrome();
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
function careerBuildSeason(c) {
  const pool = careerStandingTeamPool(c);
  const teams = pool.map(function (id) { return { id: id, w: 0, l: 0 }; });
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
  }
  return c.standings;
}
function careerSimLeagueRound(c, st) {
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
  const rows = st.teams.map(function (t) { return { id: t.id, w: t.w, l: t.l, gp: t.w + t.l, pct: (t.w + t.l) > 0 ? t.w / (t.w + t.l) : 0 }; });
  rows.sort(function (a, b) { return (b.pct - a.pct) || (b.w - a.w) || (a.id === c.club ? -1 : 1); });
  const lead = rows[0] || { w: 0, l: 0 };
  rows.forEach(function (r, i) { r.rank = i + 1; r.gb = Math.max(0, ((lead.w - r.w) + (r.l - lead.l)) / 2); });
  return rows;
}
function careerScheduleView(c) {
  const st = careerEnsureSeason(c);
  return st.schedule.map(function (g, i) {
    return { no: i + 1, oppId: g.oppId, oppName: careerClubName(g.oppId), oppShort: careerClubShort(g.oppId), oppColor: careerClubColor(g.oppId), result: g.result, score: g.score, done: !!g.done, next: !g.done && i === Math.min(c.games || 0, st.schedule.length - 1) };
  });
}
function careerRecordSeasonResult(c, result, idx) {
  const st = careerEnsureSeason(c);
  const g = st.schedule[Math.min(idx, st.schedule.length - 1)]; if (!g || g.done) return;
  const res = result === "draw" ? "무" : ((result === "win" || result === "walkoff") ? "승" : "패");
  g.done = true; g.result = res; g.score = (S.runs.home || 0) + ":" + (S.runs.away || 0);
  const me = st.teams.find(function (t) { return t.id === c.club; }), opp = st.teams.find(function (t) { return t.id === g.oppId; });
  if (me) { if (res === "승") me.w++; else if (res === "패") me.l++; }
  if (opp) { if (res === "승") opp.l++; else if (res === "패") opp.w++; }
  careerSimLeagueRound(c, st);
  if (!c.streak || typeof c.streak !== "object") c.streak = { type: null, n: 0 };
  const t = res === "승" ? "W" : (res === "패" ? "L" : null);
  if (t && c.streak.type === t) c.streak.n++; else { c.streak.type = t; c.streak.n = t ? 1 : 0; }
  const rs = S.rttsStats || {};
  const rb = (S.hl && S.hl.bat) ? S.hl.bat : {};   // 7차: 경기 타격 성적(커뮤니티 반응용)
  c.lastGame = { result: res, score: g.score, oppId: g.oppId, year: c.year || 1, no: idx + 1, errors: c.pos === "P" ? 0 : (rs.errors || 0), great: c.pos === "P" ? 0 : (rs.great || 0),
    ab: rb.ab || 0, h: rb.h || 0, b2: rb.b2 || 0, b3: rb.b3 || 0, hr: rb.hr || 0, rbi: rb.rbi || 0, bb: rb.bb || 0, so: rb.so || 0 };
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
