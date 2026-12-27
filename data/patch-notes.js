/**
 * data/patch-notes.js — 패치노트 히스토리 데이터 (v0.1 ~ v0.15) + 타이틀 패치노트 모달(#pn-list) 렌더
 *   · PATCH_NOTES: 최신순 배열. 각 항목 { v, date, latest, newLabel, items[] } — items는 <li> 안에 들어가는 HTML.
 *   · 새 차수 추가: PATCH_NOTES 맨 앞에 항목을 넣고 이전 항목의 latest를 지운다.
 *   · index.html의 #patch-notes-modal > #pn-list 에 로드 직후 innerHTML로 그려진다.
 * · 의존성: 없음 (#pn-list DOM만 필요). 로드 순서: 데이터 3번째.
 */
"use strict";
const PATCH_NOTES = [
  {
    v: "v0.15", date: "2026.12.27", latest: true, newLabel: "최신",
    items: [
      "KBO 10구단 <b>실제 2026 로스터 140명</b>(야수 9 + 투수 5) — 실제 등번호·이름·스텟·<b>구종 한정</b>(양현종 너클볼·포크볼 0)",
      "<b>리그별 상대 수준 격차 강화</b> — 고교 ×0.82~0.86 / KBO ×1.00 / MLB ×1.10~1.14",
      "<b>MLB 포스팅 난이도 대폭 상향</b> — KBO 3시즌 이상 · OVR 82+ · 시즌 등급 S/A 필수",
      "<b>진짜 홈런</b>(담장 +1.5m)일 때만 빠던 발동 — 플라이 아웃·워닝트랙 빠던 0",
      "공 잡은 뒤 송구 전 글러브→공 꺼내기(transfer) 여유 박자 추가",
      "아웃·헛스윙·GREAT 등 콜아웃 배너를 상단 HUD 바로 아래 슬림 밴드로 이동 — 중앙 시야 가림 제거"
    ]
  },
  {
    v: "v0.14", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "타이틀 화면 <b>v0.14 · 패치노트</b> 버튼 · 전체 개발 히스토리 모달 추가",
      "외야·내야 RTTS 이동 관성 제거 — 조이스틱 해제·낙구 링 도착 시 즉시 정지",
      "뜬공 포구 대기 자세는 완전히 멈췄을 때만 · 이동 중엔 항상 달리기 다리 동작",
      "외야 뜬공 포구 줌아웃 카메라 — 얼굴 정면 대신 등 뒤 3/4 어깨너머 구도",
      "공을 잡은 뒤 글러브·양손 즉시 가슴 높이로 내림"
    ]
  },
  {
    v: "v0.13", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "수비 카메라 터치/마우스 드래그 회전",
      "외야 뜬공 포구 미끄러짐 수정",
      "슬라이딩·다이빙 기상→송구 자연화(+앉아서 송구 스킬 훅)",
      "모바일 스텟 게이지 발광 강화",
      "가로 수비 발끝 구도",
      "저스텟 뜬공 보정 완화"
    ]
  },
  {
    v: "v0.12", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "하이라이트 스킵 이닝 투수 투구수·체력 현실적 소모",
      "집중 훈련 밸런스 개편",
      "아시안게임 4년 주기 대기",
      "가로 커리어 허브 2단 그리드"
    ]
  },
  {
    v: "v0.11", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "가로 모드 초슬림 1줄 상단 바 &amp; 컴팩트 스윙 버튼",
      "공 잡은 뒤(hold) 자유 이동 &amp; 직접 베이스 밟기 포스 아웃",
      "투수 이름 다양화('리카르도' 제거)"
    ]
  },
  {
    v: "v0.10", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "1루 송구→2루타 버그 수정",
      "1B/3B 비찬스 커버",
      "핸드폰 전용 화면 회전 버튼"
    ]
  },
  {
    v: "v0.9", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "외야 뜬공 MLB The Show 스타일 카메라(바닥 낙구 링 추격→도달 시 줌아웃 포구)",
      "고교 3년제·졸업 드래프트·시즌 중 이적 잠금"
    ]
  },
  {
    v: "v0.8", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "외야 뜬공 카메라 고정 앵커 &amp; 현실적 다이빙 기상",
      "커리어 저스텟 타격 난이도 현실화",
      "공 예측 위치 떨림 제거",
      "유격수 강습 바운드/좌우 땅볼 분포"
    ]
  },
  {
    v: "v0.7", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "정규 9이닝 전환",
      "하이라이트 스킵 전용 전환 카드 &amp; 자동 투수 교체 제거",
      "시즌 결산 수비 35% / 타격 65%"
    ]
  },
  {
    v: "v0.6", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "커리어 전용 허브(홈·집중 훈련·순위/일정·병역·커뮤니티·계약서)",
      "하이라이트 직접 타격+수비 교차",
      "KBO 10구단 유니폼/대표 선수"
    ]
  },
  {
    v: "v0.5", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "커리어 스텟(30~99)",
      "연 1회 S~F 평가/성장",
      "OVR 영입 심사",
      "총 144개 팀(고교 104 / KBO 10 / MLB 30)",
      "반응형 레이아웃"
    ]
  },
  {
    v: "v0.4", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "광주-기아 챔피언스 필드 실제 사진 기반 재건축",
      "메인 타이틀 화면",
      "병살타/지면 마찰 현실화"
    ]
  },
  {
    v: "v0.3", date: "2026.12.27", latest: false, newLabel: "",
    items: [
      "RTTS 고정 포지션 직접 수비 — 전 9포지션",
      "조이스틱·원터치 송구·내 포지션 찬스 100% 진입",
      "포수 도루 저지·병살 피벗·외야 보살",
      "수비 성적 카드"
    ]
  },
  {
    v: "v0.2", date: "2026.12.26", latest: false, newLabel: "",
    items: [
      "타구 회전(백/탑/사이드스핀)",
      "홈런 밸런스",
      "구장 파울 구역 &amp; 전체 최적화(태블릿·저사양 대응)",
      "투수 폼 전면 재작성",
      "타자 폼 마크 3 확정"
    ]
  },
  {
    v: "v0.1", date: "2026.12.22~25", latest: false, newLabel: "",
    items: [
      "Three.js WebGL 3D 전면 개편",
      "수비 다이빙/송구",
      "주루/슬라이딩",
      "KBO 문자 중계",
      "실시간 타격폼/배트 회수 다듬기"
    ]
  }
];

(function renderPatchNotes() {
  const list = document.getElementById("pn-list");
  if (!list) return;
  list.innerHTML = PATCH_NOTES.map(function (n) {
    return '<article class="pn-item' + (n.latest ? ' latest' : '') + '">' +
      '<div class="pn-item-head"><span class="pn-v">' + n.v + '</span><span class="pn-date">' + n.date + '</span>' +
      (n.latest ? '<span class="pn-new">' + (n.newLabel || '최신') + '</span>' : '') + '</div>' +
      '<ul class="pn-ul">' + n.items.map(function (it) { return '<li>' + it + '</li>'; }).join('') + '</ul>' +
      '</article>';
  }).join('');
})();

