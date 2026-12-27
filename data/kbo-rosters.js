/**
 * data/kbo-rosters.js — KBO 10구단 실제 2026 로스터 140명(야수 9 + 투수 5) + 구단 키트(KBO_KITS)
 *   · KBO_KITS: { main, trim, cap, pants, sb } — 구단 실제 팀 컬러
 *   · KBO_ROSTERS[clubId].lineup:   [등번호, 이름, 포지션, con, pow, spd, arm, fld, eye]
 *   · KBO_ROSTERS[clubId].pitchers: { num, name, era, velo, role, throws, arsenal, pk, sig, tat{vel,ctl,brk,sta} }
 *   · 로드 직후 lineupObj(야수 객체)·pitchers.tat 기본값 후처리(Object.keys forEach)를 수행.
 * · 의존성: 없음 (순수 데이터). 로드 순서: 데이터 2번째.
 */
"use strict";

// ── KBO 10구단 실제 팀 컬러 · 유니폼 · 대표 선수 로스터 + 스타 스텟 ──
const KBO_KITS = {
  "kbo-kia":     { main: "#EA0029", trim: "#111111", cap: "#111111", pants: "#F3F4F6", sb: "#ff5c6c" },
  "kbo-samsung": { main: "#074CA1", trim: "#C9D6E8", cap: "#074CA1", pants: "#F3F4F6", sb: "#4f8fe8" },
  "kbo-lg":      { main: "#C30452", trim: "#111111", cap: "#C30452", pants: "#F3F4F6", sb: "#ff5c8a" },
  "kbo-doosan":  { main: "#131230", trim: "#E03A3E", cap: "#131230", pants: "#F3F4F6", sb: "#7c7ce0" },
  "kbo-ssg":     { main: "#CE0E2D", trim: "#FFFFFF", cap: "#CE0E2D", pants: "#F3F4F6", sb: "#ff5a6e" },
  "kbo-kt":      { main: "#1F2937", trim: "#E60012", cap: "#111111", pants: "#F3F4F6", sb: "#9aa7b8" },
  "kbo-lotte":   { main: "#041E42", trim: "#D6001C", cap: "#041E42", pants: "#F3F4F6", sb: "#4f7ae0" },
  "kbo-hanwha":  { main: "#FF6600", trim: "#111111", cap: "#FF6600", pants: "#F3F4F6", sb: "#ff8a3d" },
  "kbo-nc":      { main: "#315288", trim: "#C6A15B", cap: "#315288", pants: "#F3F4F6", sb: "#6d9be0" },
  "kbo-kiwoom":  { main: "#570514", trim: "#FFFFFF", cap: "#570514", pants: "#F3F4F6", sb: "#c0506a" }
};
// 15차: KBO 10구단 실제 2026 로스터 — 야수 9명 + 투수 5명(SP1·SP2·SP3·CL·SU) = 140명
//   · 등번호·이름·포지션·좌/우타투·2026 실제 성적 z-score 스텟(30~99, 60 = KBO 평균 ×1.00)
//   · 투수 arsenal = 2026 KBO 공식 구종분석 실제 구사 구종만(양현종 → four/slider/change/curve 뿐, 너클볼·포크 0)
//   · pk = 2026 KBO 공식 구종분석의 구종별 실제 평균 구속(km/h) · velo = 패스트볼 평균 기준 오프셋(pk 없을 때 대체)
//   · 출처: /workspace/tmp/kbo-rosters-2026.json (2026-12-27 기준 · 나무위키/KBO 공식/야구나라 구종분석)
// 라인업: [등번호, 이름, 포지션, con, pow, spd, arm, fld, eye] · 투수: { num, name, era, velo, role, throws, arsenal, pk, sig, tat { vel, ctl, brk, sta } }
const KBO_ROSTERS = {
  "kbo-kia": {
    lineup: [
      [17, "홍창기", "좌익수", 52, 38, 58, 58, 58, 86],
      [3, "김선빈", "2루수", 76, 36, 52, 64, 64, 74],
      [5, "김도영", "3루수", 78, 96, 82, 80, 80, 82],
      [26, "카스트로", "1루수", 78, 83, 46, 58, 52, 46],
      [47, "나성범", "우익수", 64, 83, 38, 74, 64, 66],
      [15, "박재현", "지명타자", 64, 66, 86, 68, 70, 44],
      [1, "박정우", "중견수", 68, 40, 76, 62, 66, 72],
      [25, "한준수", "포수", 64, 55, 40, 68, 56, 76],
      [16, "하주석", "유격수", 54, 46, 52, 70, 54, 44]
    ],
    pitchers: [
      { num: 40, name: "네일", era: "3.49", velo: -4, role: "SP1", throws: "우", arsenal: ["slider", "two", "change"], pk: { slider: 133.9, two: 144.7, change: 136.4 }, sig: "스위퍼", tat: { vel: 58, ctl: 78, brk: 68, sta: 95 } },
      { num: 33, name: "올러", era: "3.13", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "change", "curve"], pk: { four: 147.9, slider: 132.9, change: 136.6, curve: 128.3 }, sig: "직구", tat: { vel: 74, ctl: 72, brk: 78, sta: 93 } },
      { num: 54, name: "양현종", era: "4.19", velo: -8, role: "SP3", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: { four: 137.3, slider: 130.2, change: 126.4, curve: 115.4 }, sig: "직구", tat: { vel: 48, ctl: 62, brk: 52, sta: 78 } },
      { num: 65, name: "성영탁", era: "3.47", velo: -7, role: "CL", throws: "우", arsenal: ["slider", "two", "change", "curve"], pk: { slider: 133.5, two: 142.3, change: 131.5, curve: 125.3 }, sig: "커터", tat: { vel: 50, ctl: 70, brk: 54, sta: 56 } },
      { num: 51, name: "전상현", era: "2.33", velo: -6, role: "SU", throws: "우", arsenal: ["four", "slider", "fork", "curve"], pk: { four: 140.8, slider: 132.8, fork: 131.7, curve: 124.1 }, sig: "직구", tat: { vel: 56, ctl: 88, brk: 64, sta: 50 } }
    ]
  },
  "kbo-samsung": {
    lineup: [
      [58, "김지찬", "중견수", 78, 36, 90, 56, 62, 70],
      [39, "김성윤", "우익수", 74, 46, 68, 62, 70, 68],
      [0, "디아즈", "1루수", 70, 79, 46, 55, 58, 70],
      [34, "최형우", "지명타자", 70, 66, 36, 36, 36, 70],
      [47, "강민호", "포수", 62, 64, 36, 78, 66, 62],
      [66, "박승규", "좌익수", 62, 62, 68, 64, 70, 78],
      [7, "이재현", "유격수", 50, 72, 56, 78, 58, 62],
      [61, "전병우", "3루수", 54, 64, 48, 66, 64, 68],
      [16, "류지혁", "2루수", 66, 42, 76, 62, 60, 64]
    ],
    pitchers: [
      { num: 75, name: "후라도", era: "3.54", velo: -4, role: "SP1", throws: "우", arsenal: ["two", "change", "four", "slider"], pk: { two: 142.6, change: 133.3, four: 143.1, slider: 131.4 }, sig: "투심", tat: { vel: 58, ctl: 74, brk: 54, sta: 86 } },
      { num: 18, name: "원태인", era: "4.52", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "change", "slider"], pk: { four: 143.4, change: 128.9, slider: 132.9 }, sig: "직구", tat: { vel: 60, ctl: 70, brk: 66, sta: 84 } },
      { num: 20, name: "최원태", era: "4.68", velo: -5, role: "SP3", throws: "우", arsenal: ["four", "change", "slider", "two"], pk: { four: 143.7, change: 125.0, slider: 136.3, two: 143.7 }, sig: "직구", tat: { vel: 58, ctl: 60, brk: 68, sta: 78 } },
      { num: 62, name: "김재윤", era: "3.22", velo: -5, role: "CL", throws: "우", arsenal: ["four", "slider", "fork"], pk: { four: 141.3, slider: 125.3, fork: 128.8 }, sig: "직구", tat: { vel: 58, ctl: 76, brk: 74, sta: 68 } },
      { num: 28, name: "이승민", era: "2.65", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: { four: 139.7, slider: 128.9, change: 122.5, curve: 120.4 }, sig: "직구", tat: { vel: 52, ctl: 62, brk: 64, sta: 70 } }
    ]
  },
  "kbo-lg": {
    lineup: [
      [17, "박해민", "중견수", 70, 46, 85, 64, 78, 62],
      [4, "신민재", "2루수", 58, 36, 72, 64, 64, 58],
      [23, "오스틴", "1루수", 82, 93, 58, 52, 46, 80],
      [56, "문정빈", "지명타자", 62, 80, 50, 40, 42, 62],
      [55, "송찬의", "좌익수", 64, 74, 52, 62, 56, 64],
      [2, "문보경", "3루수", 62, 58, 40, 66, 54, 76],
      [10, "오지환", "유격수", 58, 62, 54, 80, 72, 56],
      [52, "이재원", "우익수", 52, 70, 40, 64, 50, 54],
      [63, "이주헌", "포수", 46, 40, 46, 62, 58, 36]
    ],
    pitchers: [
      { num: 1, name: "임찬규", era: "4.46", velo: -6, role: "SP1", throws: "우", arsenal: ["four", "change", "curve", "slider"], pk: { four: 138.9, change: 122.9, curve: 110.6, slider: 130.3 }, sig: "직구", tat: { vel: 46, ctl: 70, brk: 48, sta: 92 } },
      { num: 30, name: "톨허스트", era: "4.24", velo: -5, role: "SP2", throws: "우", arsenal: ["four", "slider", "curve", "fork"], pk: { four: 147.5, slider: 136.6, curve: 124.4, fork: 131.5 }, sig: "직구", tat: { vel: 62, ctl: 72, brk: 60, sta: 90 } },
      { num: 68, name: "케네디", era: "3.80", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "change"], pk: { four: 142.3, change: 131.7 }, sig: "직구", tat: { vel: 52, ctl: 72, brk: 68, sta: 46 } },
      { num: 29, name: "손주영", era: "3.22", velo: -5, role: "CL", throws: "좌", arsenal: ["four", "slider", "curve", "fork"], pk: { four: 146.7, slider: 138.9, curve: 121.9, fork: 132.8 }, sig: "직구", tat: { vel: 64, ctl: 52, brk: 64, sta: 62 } },
      { num: 42, name: "김진성", era: "4.94", velo: -6, role: "SU", throws: "우", arsenal: ["fork", "four", "slider"], pk: { fork: 125.7, four: 140.3, slider: 129.7 }, sig: "포크", tat: { vel: 52, ctl: 58, brk: 50, sta: 58 } }
    ]
  },
  "kbo-doosan": {
    lineup: [
      [31, "정수빈", "중견수", 64, 48, 78, 62, 72, 62],
      [51, "조수행", "우익수", 74, 36, 84, 64, 76, 66],
      [52, "박준순", "2루수", 74, 70, 52, 62, 58, 56],
      [25, "양의지", "포수", 60, 76, 40, 78, 68, 70],
      [27, "박동원", "지명타자", 54, 64, 40, 76, 64, 66],
      [2, "김민석", "좌익수", 76, 46, 62, 56, 54, 70],
      [62, "안재석", "3루수", 66, 58, 58, 68, 64, 50],
      [7, "박찬호", "유격수", 68, 46, 80, 78, 78, 58],
      [23, "강승호", "1루수", 64, 56, 56, 58, 50, 56]
    ],
    pitchers: [
      { num: 47, name: "곽빈", era: "2.24", velo: -5, role: "SP1", throws: "우", arsenal: ["four", "slider", "change"], pk: { four: 151.4, slider: 141.8, change: 133.6 }, sig: "직구", tat: { vel: 88, ctl: 78, brk: 90, sta: 90 } },
      { num: 68, name: "최민석", era: "3.20", velo: -5, role: "SP2", throws: "우", arsenal: ["two", "slider", "fork"], pk: { two: 142.3, slider: 134.6, fork: 136.0 }, sig: "투심", tat: { vel: 52, ctl: 64, brk: 62, sta: 86 } },
      { num: 12, name: "타카다", era: "3.21", velo: -5, role: "SU", throws: "좌", arsenal: ["four", "slider", "two", "change"], pk: { four: 142.7, slider: 128.1, two: 139.5, change: 127.5 }, sig: "직구", tat: { vel: 58, ctl: 62, brk: 58, sta: 64 } },
      { num: 50, name: "이영하", era: "3.18", velo: -4, role: "CL", throws: "우", arsenal: ["four", "slider", "curve", "fork"], pk: { four: 149.3, slider: 134.7, curve: 120.2, fork: 134.9 }, sig: "직구", tat: { vel: 78, ctl: 56, brk: 82, sta: 66 } },
      { num: 63, name: "김택연", era: "2.54", velo: -4, role: "SU", throws: "우", arsenal: ["four", "slider", "fork"], pk: { four: 148.7, slider: 135.2, fork: 135.7 }, sig: "직구", tat: { vel: 84, ctl: 58, brk: 80, sta: 62 } }
    ]
  },
  "kbo-kt": {
    lineup: [
      [3, "최원준", "중견수", 87, 58, 82, 68, 62, 75],
      [13, "허경민", "3루수", 82, 46, 48, 68, 58, 68],
      [34, "힐리어드", "좌익수", 62, 94, 68, 64, 60, 66],
      [22, "장성우", "지명타자", 46, 68, 36, 66, 48, 80],
      [23, "안현민", "우익수", 64, 74, 56, 58, 42, 88],
      [10, "김현수", "1루수", 74, 58, 38, 50, 60, 66],
      [52, "권동진", "유격수", 60, 52, 72, 74, 72, 58],
      [7, "김상수", "2루수", 68, 36, 40, 70, 86, 70],
      [45, "한승택", "포수", 50, 40, 40, 74, 78, 50]
    ],
    pitchers: [
      { num: 1, name: "고영표", era: "3.28", velo: -11, role: "SP1", throws: "우", arsenal: ["change", "two", "curve", "four"], pk: { change: 118.1, two: 133.0, curve: 116.4, four: 133.0 }, sig: "체인지업", tat: { vel: 38, ctl: 88, brk: 80, sta: 90 } },
      { num: 30, name: "소형준", era: "3.15", velo: -5, role: "SP2", throws: "우", arsenal: ["two", "slider", "change", "curve"], pk: { two: 144.1, slider: 139.2, change: 130.3, curve: 123.6 }, sig: "투심", tat: { vel: 56, ctl: 76, brk: 62, sta: 82 } },
      { num: 36, name: "데이비스 대니얼", era: "2.13", velo: -5, role: "SP3", throws: "우", arsenal: ["two", "change", "slider"], pk: { two: 144.2, change: 135.7, slider: 133.3 }, sig: "투심", tat: { vel: 58, ctl: 72, brk: 86, sta: 66 } },
      { num: 60, name: "박영현", era: "2.48", velo: -4, role: "CL", throws: "우", arsenal: ["four", "slider", "change"], pk: { four: 146.8, slider: 133.6, change: 129.5 }, sig: "직구", tat: { vel: 70, ctl: 68, brk: 70, sta: 68 } },
      { num: 41, name: "손동현", era: "3.57", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "curve", "slider"], pk: { four: 142.1, fork: 123.6, curve: 116.7, slider: 130.4 }, sig: "직구", tat: { vel: 58, ctl: 66, brk: 58, sta: 68 } }
    ]
  },
  "kbo-ssg": {
    lineup: [
      [2, "박성한", "유격수", 80, 50, 64, 78, 78, 84],
      [3, "정준재", "2루수", 66, 40, 74, 64, 68, 64],
      [5, "구자욱", "좌익수", 89, 76, 76, 70, 62, 83],
      [14, "최정", "3루수", 64, 93, 50, 72, 66, 74],
      [32, "김재환", "지명타자", 46, 80, 44, 44, 40, 72],
      [35, "한유섬", "우익수", 50, 52, 36, 68, 58, 62],
      [54, "최지훈", "중견수", 58, 56, 82, 66, 66, 52],
      [47, "전의산", "1루수", 54, 70, 44, 50, 56, 56],
      [20, "조형우", "포수", 60, 54, 46, 78, 76, 52]
    ],
    pitchers: [
      { num: 33, name: "아빌라", era: "1.44", velo: -4, role: "SP1", throws: "우", arsenal: ["two", "slider", "four", "change"], pk: { two: 151.2, slider: 144.8, four: 152.4, change: 137.1 }, sig: "투심", tat: { vel: 80, ctl: 78, brk: 78, sta: 72 } },
      { num: 40, name: "김민준", era: "3.56", velo: -5, role: "SP2", throws: "우", arsenal: ["four", "fork", "slider", "curve"], pk: { four: 142.4, fork: 129.0, slider: 129.1, curve: 118.5 }, sig: "직구", tat: { vel: 58, ctl: 68, brk: 58, sta: 70 } },
      { num: 39, name: "김건우", era: "6.38", velo: -4, role: "SP3", throws: "좌", arsenal: ["four", "slider", "change", "curve"], pk: { four: 143.0, slider: 133.8, change: 128.8, curve: 116.5 }, sig: "직구", tat: { vel: 58, ctl: 42, brk: 56, sta: 82 } },
      { num: 19, name: "조병현", era: "2.33", velo: -4, role: "CL", throws: "우", arsenal: ["four", "fork", "curve"], pk: { four: 143.9, fork: 129.0, curve: 121.9 }, sig: "직구", tat: { vel: 62, ctl: 66, brk: 82, sta: 64 } },
      { num: 1, name: "김민", era: "3.36", velo: -4, role: "SU", throws: "우", arsenal: ["two", "slider", "change"], pk: { two: 144.1, slider: 129.6, change: 134.1 }, sig: "투심", tat: { vel: 62, ctl: 66, brk: 72, sta: 68 } }
    ]
  },
  "kbo-lotte": {
    lineup: [
      [0, "황성빈", "중견수", 68, 32, 97, 56, 34, 48],
      [2, "고승민", "2루수", 70, 66, 54, 60, 54, 58],
      [29, "레이예스", "좌익수", 91, 66, 48, 52, 38, 58],
      [25, "한동희", "3루수", 74, 81, 36, 68, 54, 62],
      [51, "나승엽", "1루수", 68, 56, 48, 50, 42, 66],
      [91, "윤동희", "우익수", 54, 56, 44, 72, 62, 60],
      [13, "전민재", "유격수", 64, 50, 56, 78, 86, 50],
      [28, "손성빈", "포수", 62, 54, 44, 78, 78, 54],
      [8, "전준우", "지명타자", 46, 46, 36, 40, 40, 46]
    ],
    pitchers: [
      { num: 31, name: "로드리게스", era: "4.28", velo: -4, role: "SP1", throws: "우", arsenal: ["four", "slider", "curve"], pk: { four: 149.9, slider: 136.2, curve: 129.3 }, sig: "직구", tat: { vel: 76, ctl: 62, brk: 84, sta: 86 } },
      { num: 21, name: "박세웅", era: "4.64", velo: -3, role: "SP2", throws: "우", arsenal: ["four", "slider", "fork"], pk: { four: 145.0, slider: 131.2, fork: 132.4 }, sig: "직구", tat: { vel: 60, ctl: 60, brk: 58, sta: 84 } },
      { num: 15, name: "김진욱", era: "4.12", velo: -3, role: "SP3", throws: "좌", arsenal: ["four", "slider", "curve", "change"], pk: { four: 145.0, slider: 133.4, curve: 124.7, change: 131.4 }, sig: "직구", tat: { vel: 60, ctl: 64, brk: 60, sta: 84 } },
      { num: 56, name: "최준용", era: "3.71", velo: -4, role: "CL", throws: "우", arsenal: ["four", "change", "slider", "curve"], pk: { four: 148.4, change: 135.1, slider: 136.8, curve: 120.1 }, sig: "직구", tat: { vel: 76, ctl: 62, brk: 66, sta: 62 } },
      { num: 34, name: "김원중", era: "4.91", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "slider", "curve"], pk: { four: 143.3, fork: 131.5, slider: 135.7, curve: 115.0 }, sig: "직구", tat: { vel: 58, ctl: 64, brk: 52, sta: 64 } }
    ]
  },
  "kbo-hanwha": {
    lineup: [
      [7, "심우준", "유격수", 64, 46, 76, 74, 64, 56],
      [51, "문현빈", "좌익수", 74, 64, 60, 52, 42, 68],
      [8, "노시환", "3루수", 58, 82, 52, 76, 72, 60],
      [50, "강백호", "지명타자", 62, 87, 50, 40, 40, 64],
      [59, "허인서", "포수", 58, 77, 46, 86, 82, 56],
      [25, "김태연", "1루수", 64, 62, 52, 55, 64, 64],
      [41, "최인호", "중견수", 78, 56, 40, 54, 48, 64],
      [65, "유민", "우익수", 58, 60, 48, 62, 54, 60],
      [5, "이도윤", "2루수", 58, 42, 64, 64, 64, 44]
    ],
    pitchers: [
      { num: 99, name: "류현진", era: "3.88", velo: -6, role: "SP1", throws: "좌", arsenal: ["four", "change", "slider", "curve"], pk: { four: 141.8, change: 126.9, slider: 134.1, curve: 110.4 }, sig: "직구", tat: { vel: 42, ctl: 86, brk: 68, sta: 82 } },
      { num: 19, name: "왕옌청", era: "3.97", velo: -3, role: "SP2", throws: "좌", arsenal: ["four", "two", "slider"], pk: { four: 144.2, two: 143.7, slider: 123.8 }, sig: "직구", tat: { vel: 58, ctl: 54, brk: 52, sta: 82 } },
      { num: 29, name: "황준서", era: "5.51", velo: -4, role: "SP3", throws: "좌", arsenal: ["four", "fork", "curve", "slider"], pk: { four: 140.6, fork: 123.1, curve: 108.1, slider: 124.4 }, sig: "직구", tat: { vel: 50, ctl: 46, brk: 56, sta: 60 } },
      { num: 27, name: "이민우", era: "4.74", velo: -6, role: "CL", throws: "우", arsenal: ["two", "slider", "curve", "four"], pk: { two: 141.9, slider: 136.4, curve: 120.2, four: 141.9 }, sig: "투심", tat: { vel: 42, ctl: 60, brk: 40, sta: 58 } },
      { num: 58, name: "박상원", era: "4.80", velo: -4, role: "SU", throws: "우", arsenal: ["four", "fork", "slider", "two"], pk: { four: 146.0, fork: 134.4, slider: 135.9, two: 144.9 }, sig: "직구", tat: { vel: 70, ctl: 64, brk: 60, sta: 58 } }
    ]
  },
  "kbo-nc": {
    lineup: [
      [2, "박민우", "2루수", 79, 54, 86, 64, 68, 73],
      [7, "김주원", "유격수", 66, 64, 76, 82, 87, 62],
      [37, "박건우", "지명타자", 76, 70, 50, 58, 40, 68],
      [44, "김휘집", "3루수", 68, 74, 52, 68, 60, 66],
      [25, "김형준", "포수", 54, 74, 40, 82, 80, 56],
      [23, "천재환", "중견수", 74, 60, 68, 66, 62, 58],
      [55, "이우성", "좌익수", 72, 52, 48, 60, 60, 52],
      [14, "최정원", "우익수", 62, 36, 80, 62, 66, 54],
      [5, "서호철", "1루수", 46, 46, 46, 60, 56, 52]
    ],
    pitchers: [
      { num: 59, name: "구창모", era: "4.03", velo: -4, role: "SP1", throws: "좌", arsenal: ["four", "slider", "fork", "curve"], pk: { four: 141.2, slider: 129.9, fork: 130.3, curve: 115.6 }, sig: "직구", tat: { vel: 46, ctl: 68, brk: 58, sta: 88 } },
      { num: 11, name: "토다", era: "5.03", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "fork"], pk: { four: 144.9, slider: 132.8, fork: 131.0 }, sig: "직구", tat: { vel: 52, ctl: 54, brk: 48, sta: 82 } },
      { num: 18, name: "신민혁", era: "4.79", velo: -14, role: "SP3", throws: "우", arsenal: ["slider", "change", "four", "fork"], pk: { slider: 129.6, change: 118.7, four: 135.4, fork: 122.1 }, sig: "커터", tat: { vel: 34, ctl: 60, brk: 40, sta: 44 } },
      { num: 57, name: "전사민", era: "5.43", velo: -3, role: "CL", throws: "우", arsenal: ["two", "slider", "fork"], pk: { two: 146.4, slider: 127.1, fork: 133.6 }, sig: "투심", tat: { vel: 62, ctl: 46, brk: 48, sta: 64 } },
      { num: 61, name: "배재환", era: "4.93", velo: -4, role: "SU", throws: "우", arsenal: ["four", "slider", "fork"], pk: { four: 144.8, slider: 133.0, fork: 139.8 }, sig: "직구", tat: { vel: 60, ctl: 62, brk: 58, sta: 60 } }
    ]
  },
  "kbo-kiwoom": {
    lineup: [
      [14, "서건창", "2루수", 78, 46, 66, 60, 68, 72],
      [27, "김호령", "중견수", 56, 60, 76, 72, 89, 46],
      [34, "데이비슨", "1루수", 66, 86, 46, 52, 44, 58],
      [22, "히우라", "좌익수", 64, 72, 52, 62, 58, 60],
      [43, "박찬혁", "우익수", 54, 64, 40, 60, 44, 60],
      [10, "김웅빈", "3루수", 58, 58, 50, 66, 52, 64],
      [12, "김건희", "포수", 60, 50, 40, 78, 78, 52],
      [9, "안치홍", "지명타자", 62, 50, 36, 44, 44, 64],
      ["00", "권혁빈", "유격수", 46, 36, 44, 72, 64, 44]
    ],
    pitchers: [
      { num: 54, name: "알칸타라", era: "3.87", velo: -2, role: "SP1", throws: "우", arsenal: ["four", "fork", "slider"], pk: { four: 149.1, fork: 133.5, slider: 135.9 }, sig: "직구", tat: { vel: 74, ctl: 84, brk: 66, sta: 88 } },
      { num: 41, name: "안우진", era: "3.54", velo: -4, role: "SP2", throws: "우", arsenal: ["four", "slider", "curve", "change"], pk: { four: 151.2, slider: 140.6, curve: 126.5, change: 134.3 }, sig: "직구", tat: { vel: 90, ctl: 64, brk: 84, sta: 72 } },
      { num: 50, name: "하영민", era: "4.37", velo: -5, role: "SP3", throws: "우", arsenal: ["four", "fork", "slider"], pk: { four: 143.6, fork: 131.4, slider: 128.8 }, sig: "직구", tat: { vel: 48, ctl: 62, brk: 60, sta: 78 } },
      { num: 46, name: "원종현", era: "6.19", velo: -3, role: "CL", throws: "우", arsenal: ["four", "slider", "fork", "two"], pk: { four: 145.0, slider: 134.7, fork: 135.1, two: 149.9 }, sig: "직구", tat: { vel: 64, ctl: 62, brk: 44, sta: 58 } },
      { num: 94, name: "박정훈", era: "5.71", velo: -4, role: "SU", throws: "좌", arsenal: ["two", "slider", "curve", "change"], pk: { two: 143.4, slider: 129.9, curve: 118.4, change: 131.6 }, sig: "투심", tat: { vel: 56, ctl: 46, brk: 46, sta: 64 } }
    ]
  }
};
Object.keys(KBO_ROSTERS).forEach(function (id) {
  const r = KBO_ROSTERS[id];
  r.lineupObj = r.lineup.map(function (a) { return { num: a[0], name: a[1], pos: a[2], avg: ".280", tat: { con: a[3], pow: a[4], spd: a[5], arm: a[6], fld: a[7], eye: a[8] } }; });
  r.pitchers.forEach(function (p) { if (!p.tat) p.tat = { vel: 70, ctl: 70, brk: 70, sta: 70 }; });
});
