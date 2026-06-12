// ─────────────────────────────────────────────
// FIN 마감 적산 프로토타입 — 마감재 및 공종별 기준 데이터
// ─────────────────────────────────────────────

// 자재 마스터 카탈로그 (공종별 자재 선택 및 단위 관리)
const MATERIAL_CATALOG = {
  floor: [
    { id: "f_gangmaru",  name: "강마루",            unit: "㎡", cat: "floor" },
    { id: "f_tile",      name: "바닥 타일 (600각)",  unit: "㎡", cat: "floor" },
    { id: "f_decotile",  name: "데코타일 (PVC)",     unit: "㎡", cat: "floor" },
    { id: "f_epoxy",     name: "에폭시 도장",        unit: "㎡", cat: "floor" },
    { id: "f_concrete",  name: "콘크리트 쇠흙손",    unit: "㎡", cat: "floor" },
    { id: "f_carpet",    name: "카펫 타일",          unit: "㎡", cat: "floor" },
    { id: "f_none",      name: "(바닥 마감 없음)",   unit: "㎡", none: true, cat: "floor" },
  ],
  wall: [
    { id: "w_silk",      name: "실크 도배 (벽)",     unit: "㎡", cat: "wall" },
    { id: "w_hapji",     name: "합지 도배 (벽)",     unit: "㎡", cat: "wall" },
    { id: "w_paint",     name: "수성페인트 (벽)",    unit: "㎡", cat: "wall" },
    { id: "w_tile",      name: "벽 타일 (300×600)",  unit: "㎡", cat: "wall" },
    { id: "w_none",      name: "(벽 마감 없음)",     unit: "㎡", none: true, cat: "wall" },
  ],
  ceil: [
    { id: "c_silk",      name: "실크 도배 (천장)",   unit: "㎡", cat: "ceil" },
    { id: "c_paint",     name: "수성페인트 (천장)",  unit: "㎡", cat: "ceil" },
    { id: "c_smc",       name: "SMC 천장재",         unit: "㎡", cat: "ceil" },
    { id: "c_textone",   name: "텍스 (마이톤)",      unit: "㎡", cat: "ceil" },
    { id: "c_none",      name: "(천장 마감 없음)",   unit: "㎡", none: true, cat: "ceil" },
  ],
  jojeok: [
    { id: "j_brick_05",  name: "시멘트벽돌 쌓기 0.5B", unit: "㎡", cat: "brick" },
    { id: "j_brick_10",  name: "시멘트벽돌 쌓기 1.0B", unit: "㎡", cat: "brick" },
    { id: "j_block_4",   name: "시멘트블록 쌓기 4인치", unit: "㎡", cat: "brick" },
    { id: "j_block_6",   name: "시멘트블록 쌓기 6인치", unit: "㎡", cat: "brick" },
  ],
  oebu: [
    { id: "o_panel",     name: "알루미늄 복합판넬 마감", unit: "㎡", cat: "oebu" },
    { id: "o_stone",     name: "화강석 버너구이 마감",   unit: "㎡", cat: "oebu" },
    { id: "o_paint",     name: "외벽 수성페인트 마감",   unit: "㎡", cat: "oebu" },
    { id: "o_curtain",   name: "커튼월 유리 마감",       unit: "㎡", cat: "oebu" },
  ],
  steel: [
    { id: "st_col_300",  name: "기둥 H-형강 (H-300x300)", unit: "TON", cat: "steel" },
    { id: "st_beam_200", name: "보 H-형강 (H-200x200)",   unit: "TON", cat: "steel" },
    { id: "st_beam_400", name: "대들보 H-형강 (H-400x200)", unit: "TON", cat: "steel" },
    { id: "st_plate",    name: "구조용 강판 (PL-12t)",    unit: "TON", cat: "steel" },
  ],
  togong: [
    { id: "tg_excav",    name: "토사 터파기 (백호)",    unit: "㎥", cat: "togong" },
    { id: "tg_backfill", name: "되메우기 및 다짐",       unit: "㎥", cat: "togong" },
    { id: "tg_dispos",   name: "잔토처리 (사토장행)",    unit: "㎥", cat: "togong" },
  ],
  gaseol: [
    { id: "gs_scaff_10", name: "시스템비계 설치 및 해체 (10m 이하)", unit: "㎡", cat: "gaseol" },
    { id: "gs_scaff_20", name: "시스템비계 설치 및 해체 (20m 이하)", unit: "㎡", cat: "gaseol" },
    { id: "gs_layout",   name: "면적당 규준틀 설치",               unit: "㎡", cat: "gaseol" },
    { id: "gs_cleaning", name: "건축물 현장정리 및 준공청소",       unit: "㎡", cat: "gaseol" },
    { id: "gs_marking",  name: "먹매김 (구조/마감용)",             unit: "㎡", cat: "gaseol" },
    { id: "gs_protect",  name: "건축물 바닥/석재/타일 보양",         unit: "㎡", cat: "gaseol" },
  ]
};

// 기본 설정값 템플릿
const DEFAULT_WASTE_RATES = {
  floor: 5,     // 바닥 마감 할증 5%
  wall: 5,      // 벽 마감 할증 5%
  ceil: 5,      // 천장 마감 할증 5%
  len: 3,       // 길이재(걸레받이/몰딩) 할증 3%
  brick: 5,     // 벽돌/블록 할증 5%
  oebu: 3,      // 외부 마감 할증 3%
  steel: 3,     // 철골 강재 할증 3%
  togong: 0,    // 토공 할증 0%
  gaseol: 0     // 가설재 할증 0%
};

// ── 초기 샘플 프로젝트 데이터 ──────────────────
const SAMPLE_PROJECTS = [
  {
    id: "p_1",
    name: "[현대엔지니어링] 오토랜드 광주 1,2공장 OVK관련 증축공사",
    code: "2023111",
    date: "2024-08-28",
    author: "김견적 차장",
    designer: "현대엔지니어링",
    buildingArea: 1385.35,
    grossArea: 6846.11,
    height: 15.50,
    location: "광주광역시 서구 내방동 기아자동차 공장 내",
    period: "2024.08.28 ~ 2025.12.31",
    client: "기아자동차 주식회사",
    structure: "철골조 및 일부 철근콘크리트구조",
    exterior: "알루미늄 복합판넬 및 단열 아루바 커튼월",
    decimals: "반올림",
    wasteRates: { ...DEFAULT_WASTE_RATES },
    notes: "OVK 증축 및 본관 마감공사 포함 견적용역용"
  },
  {
    id: "p_2",
    name: "[현대산업개발] 상봉 9-1구역 주상복합 신축공사 - 부대동",
    code: "HS260507B",
    date: "2026-06-10",
    author: "박설계 과장",
    designer: "현대산업개발",
    buildingArea: 550.20,
    grossArea: 2450.00,
    height: 12.00,
    location: "서울특별시 중랑구 상봉동",
    period: "2026.06.10 ~ 2028.06.10",
    client: "상봉지역주택조합",
    structure: "철근콘크리트 라멘조",
    exterior: "화강석 판석재 및 석재뿜칠",
    decimals: "절사",
    wasteRates: { ...DEFAULT_WASTE_RATES },
    notes: "부대시설 인테리어 마감공사 및 가설물량 포함"
  }
];

// ── 초기 샘플 동 데이터 (동구분) ─────────────────
const SAMPLE_BUILDINGS = [
  { id: "b_1", projectId: "p_1", name: "01.본관동", type: "일반", basement: 1, ground: 5, penthouse: 0, grossArea: 6846.11, pyung: 2070.9, count: 1 },
  { id: "b_2", projectId: "p_1", name: "02.공장동", type: "일반", basement: 0, ground: 2, penthouse: 0, grossArea: 4320.00, pyung: 1307.3, count: 1 },
  { id: "b_3", projectId: "p_2", name: "A. [ APT ] 부대", type: "일반", basement: 2, ground: 3, penthouse: 1, grossArea: 2450.00, pyung: 741.1, count: 1 }
];

// ── 초기 공종별 산출 샘플 데이터 ──────────────────
const SAMPLE_TAKEOFFS = {
  // 창호 (changho)
  changho: [
    { id: "ch_1", buildingId: "b_1", name: "AD01", W: 9.60, H: 5.00, count: 1, isDeducted: true, baseLen: 0, dwType: "Door", notes: "단열바 / 헤어라인마감 / 외부", code: "3017-1706" },
    { id: "ch_2", buildingId: "b_1", name: "AW01", W: 2.40, H: 1.50, count: 4, isDeducted: true, baseLen: 0, dwType: "Window", notes: "알루미늄 단열 이중창", code: "3017-1500" },
    { id: "ch_3", buildingId: "b_3", name: "FSD01", W: 1.10, H: 2.10, count: 2, isDeducted: true, baseLen: 0, dwType: "Door", notes: "갑종방화문 (수동)", code: "FSD11X21" }
  ],
  
  // 내부 (neibu)
  neibu: [
    { id: "nb_1", buildingId: "b_1", floor: "지상5층", name: "504-5.화장실(남)-청소도구", count: 1, W: 1.20, L: 1.05, H: 2.70, finFloor: "f_tile", finWall: "w_tile", finCeil: "c_smc", base: false, mold: false, doorW: 0.9, doorH: 2.1, doorCount: 1, winW: 0, winH: 0, winCount: 0 },
    { id: "nb_2", buildingId: "b_1", floor: "지상1층", name: "방풍실-1", count: 1, W: 4.80, L: 3.60, H: 3.50, finFloor: "f_tile", finWall: "w_silk", finCeil: "c_silk", base: true, mold: true, doorW: 1.8, doorH: 2.4, doorCount: 2, winW: 2.4, winH: 1.8, winCount: 2 },
    { id: "nb_3", buildingId: "b_3", floor: "지상1층", name: "경비실", count: 1, W: 3.60, L: 3.00, H: 2.40, finFloor: "f_gangmaru", finWall: "w_silk", finCeil: "c_silk", base: true, mold: true, doorW: 0.9, doorH: 2.1, doorCount: 1, winW: 1.5, winH: 1.2, winCount: 1 }
  ],

  // 조적 (jojeok)
  jojeok: [
    { id: "jj_1", buildingId: "b_1", floor: "지하1층", wallName: "발전기실 격벽", W: 12.50, H: 3.80, count: 1, thickness: "j_brick_10", doorW: 1.8, doorH: 2.1, doorCount: 1, notes: "시멘트벽돌 1.0B 쌓기" },
    { id: "jj_2", buildingId: "b_1", floor: "지상1층", wallName: "EPS/TPS실 구획벽", W: 3.20, H: 2.40, count: 3, thickness: "j_brick_05", doorW: 0.8, doorH: 2.0, doorCount: 1, notes: "시멘트벽돌 0.5B 쌓기" }
  ],

  // 외부 (oebu)
  oebu: [
    { id: "ob_1", buildingId: "b_1", side: "정면도", name: "알루미늄 복합판넬 마감", spec: "4mm, 불소수지 도장", unit: "㎡", W: 45.00, H: 15.50, count: 1, deductArea: 48.00, notes: "유리커튼월 면적 공제" },
    { id: "ob_2", buildingId: "b_1", side: "배면도", name: "알루미늄 복합판넬 마감", spec: "4mm, 불소수지 도장", unit: "㎡", W: 45.00, H: 15.50, count: 1, deductArea: 12.00, notes: "일반 창호 공제" }
  ],

  // 계단 (gyedan)
  gyedan: [
    { id: "gd_1", buildingId: "b_1", name: "본관 주계단", floor: "1F ~ 5F", treadW: 1.20, treadL: 0.30, steps: 88, landingArea: 15.60, nameFloor: "f_tile", nameWall: "w_paint", nameCeil: "c_paint", count: 1, notes: "화강석 판석 디딤판 마감 포함" }
  ],

  // 철골 (cheolgol)
  cheolgol: [
    { id: "sg_1", buildingId: "b_1", name: "주기둥 H-형강", spec: "H-300x300x10x15", unit: "TON", unitWeight: 94.0, length: 15.50, count: 24, notes: "SS275 구조용 형강" },
    { id: "sg_2", buildingId: "b_1", name: "지붕 보 H-형강", spec: "H-400x200x8x13", unit: "TON", unitWeight: 66.0, length: 12.00, count: 36, notes: "SS275 지붕보" }
  ],

  // 가설 (gaseol)
  gaseol: [
    { id: "gs_1", buildingId: "b_1", name: "시스템비계 설치 및 해체", spec: "10m 초과~20m 이하", unit: "㎡", formula: "외벽면적(둘레 121m * 높이 15.5m)", qty: 1875.50, notes: "외부 마감 작업용" },
    { id: "gs_2", buildingId: "b_1", name: "건축물 현장정리 및 준공청소", spec: "철골조 기준", unit: "㎡", formula: "연면적", qty: 6846.11, notes: "마감 준공용 준공청소" }
  ],

  // 토공 (togong)
  togong: [
    { id: "tg_1", buildingId: "b_1", name: "토사 터파기 (백호 0.8m3)", spec: "깊이 3.5m", unit: "㎥", W: 35.00, L: 28.00, D: 3.50, count: 1, notes: "지하층 터파기 물량" },
    { id: "tg_2", buildingId: "b_1", name: "되메우기 및 다짐", spec: "현장토사 재사용", unit: "㎥", formula: "터파기량의 30%", qty: 1029.00, notes: "콤팩터 및 다짐롤러 작업" }
  ],

  // 공용 (gongyong)
  gongyong: [
    { id: "gy_1", buildingId: "b_1", floor: "지상1층", name: "E/V 홀 및 메인로비", count: 1, W: 8.50, L: 6.20, H: 4.50, finFloor: "f_tile", finWall: "w_silk", finCeil: "c_textone", base: true, mold: true, doorW: 1.8, doorH: 2.4, doorCount: 1, winW: 0, winH: 0, winCount: 0 }
  ]
};
