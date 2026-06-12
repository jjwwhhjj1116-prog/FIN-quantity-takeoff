// ─────────────────────────────────────────────
// FIN 마감·공종별 적산 시스템 — 메인 컨트롤러 및 화면 라우터
// ─────────────────────────────────────────────

let state = {
  projects: [...SAMPLE_PROJECTS],
  buildings: [...SAMPLE_BUILDINGS],
  takeoffs: { ...SAMPLE_TAKEOFFS },
  currentProjectId: "p_1",
  currentBuildingId: "b_1",
  activeTab: "changho",      
  activeSubTab: "trade",    
  activeRegistryTab: "b_overview", 
  currentView: "registry",  
  editId: null
};

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 2) => {
  if (isNaN(n) || n === null || n === undefined) return "0.00";
  return Number(n).toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
};

const getActiveProject = () => state.projects.find(p => p.id === state.currentProjectId);
const getActiveBuilding = () => state.buildings.find(b => b.id === state.currentBuildingId);
const getMaterialName = (cat, id) => {
  const mat = MATERIAL_CATALOG[cat]?.find(m => m.id === id);
  return mat ? mat.name : id;
};

const roundVal = (val, decimalsMode = "반올림", digits = 3) => {
  const mult = Math.pow(10, digits);
  if (decimalsMode === "절사") return Math.floor(val * mult) / mult;
  if (decimalsMode === "올림") return Math.ceil(val * mult) / mult;
  return Math.round(val * mult) / mult;
};

// ── 공종별 산출 계산 엔진 ──────────────────────────
function calcChangho(item, decimalsMode = "반올림") {
  const area = roundVal(item.W * item.H, decimalsMode);
  const totalArea = roundVal(area * item.count, decimalsMode);
  const deduct = item.isDeducted ? totalArea : 0;
  const perimeter = (item.W + item.H) * 2;
  const adjust = item.dwType === "Door" ? 2.4 * 2 : 0;
  const foam = roundVal(Math.max(perimeter - adjust, 0) * item.count, decimalsMode);
  const silicone = roundVal(foam * 2, decimalsMode);
  return { area, totalArea, deduct, foam, silicone };
}

function calcNeibu(item, decimalsMode = "반올림") {
  const perim = 2 * (item.W + item.L);
  const doorArea = item.doorW * item.doorH * item.doorCount;
  const winArea = item.winW * item.winH * item.winCount;
  const floorArea = roundVal(item.W * item.L * item.count, decimalsMode);
  const wallGross = perim * item.H;
  const wallNet = roundVal(Math.max(wallGross - doorArea - winArea, 0) * item.count, decimalsMode);
  const ceilArea = roundVal(item.W * item.L * item.count, decimalsMode);
  const baseLen = item.base ? roundVal(Math.max(perim - (item.doorW * item.doorCount), 0) * item.count, decimalsMode) : 0;
  const moldLen = item.mold ? roundVal(perim * item.count, decimalsMode) : 0;
  return { floorArea, wallNet, ceilArea, baseLen, moldLen, perim };
}

function calcJojeok(item, decimalsMode = "반올림") {
  const grossArea = item.W * item.H * item.count;
  const deductArea = item.doorW * item.doorH * item.doorCount * item.count;
  const netArea = roundVal(Math.max(grossArea - deductArea, 0), decimalsMode);
  const multiplier = item.thickness === "j_brick_10" ? 149 : 75;
  const brickQty = Math.round(netArea * multiplier);
  return { grossArea, deductArea, netArea, brickQty };
}

function calcOebu(item, decimalsMode = "반올림") {
  const grossArea = item.W * item.H * item.count;
  const netArea = roundVal(Math.max(grossArea - item.deductArea, 0), decimalsMode);
  return { grossArea, netArea };
}

function calcGyedan(item, decimalsMode = "반올림") {
  const treadArea = roundVal(item.treadW * item.treadL * item.steps * item.count, decimalsMode);
  const landingArea = roundVal(item.landingArea * item.count, decimalsMode);
  const totalFloor = roundVal(treadArea + landingArea, decimalsMode);
  const stairH = item.steps * 0.18;
  const wallArea = roundVal((stairH * item.treadW * 2 + Math.sqrt(Math.pow(item.steps * item.treadL, 2) + Math.pow(stairH, 2)) * 2) * item.count, decimalsMode);
  return { treadArea, landingArea, totalFloor, wallArea, ceilArea: totalFloor };
}

function calcCheolgol(item, decimalsMode = "반올림") {
  const weightKg = item.unitWeight * item.length * item.count;
  return { weightKg, weightTon: roundVal(weightKg / 1000, decimalsMode, 3) };
}

function calcTogong(item, decimalsMode = "반올림") {
  const volume = item.W && item.L && item.D ? roundVal(item.W * item.L * item.D * item.count, decimalsMode) : (item.qty || 0);
  return { volume };
}

// ── 화면 라우터 및 뷰 핸들러 ──────────────────────
function switchView(viewName) {
  state.currentView = viewName;
  state.editId = null;
  if (viewName === "registry") {
    $("viewProjectRegistry").classList.remove("hidden");
    $("viewMainTakeoff").classList.add("hidden");
    renderProjectList();
    selectProject(state.currentProjectId);
  } else {
    $("viewProjectRegistry").classList.add("hidden");
    $("viewMainTakeoff").classList.remove("hidden");
    const project = getActiveProject();
    $("takeoffProjectTitle").textContent = project.name;
    $("takeoffProjectEyebrow").textContent = `PROJECT CODE: ${project.code} · ENTERPRISE TAKE-OFF WORKSPACE`;
    updateBuildingDropdown();
    renderActiveTab();
  }
}

function updateBuildingDropdown() {
  const bList = state.buildings.filter(b => b.projectId === state.currentProjectId);
  if (bList.length > 0) {
    $("selBuilding").innerHTML = bList.map(b => `<option value="${b.id}" ${b.id === state.currentBuildingId ? "selected" : ""}>${b.name}</option>`).join("");
    if (!bList.some(b => b.id === state.currentBuildingId)) state.currentBuildingId = bList[0].id;
  } else {
    $("selBuilding").innerHTML = `<option value="">-- 동 없음 --</option>`;
    state.currentBuildingId = "";
  }
}

// ── [SCREEN 1] 공사등록 화면 로직 ────────────────
function renderProjectList(filter = "") {
  const searchType = $("searchType").value;
  const listBody = $("projectListBody");
  const filtered = state.projects.filter(p => !filter || (p[searchType] || "").toLowerCase().includes(filter.toLowerCase()));
  
  if (filtered.length === 0) {
    listBody.innerHTML = `<tr><td colspan="2" class="empty-state">공사 목록이 없습니다.</td></tr>`;
    return;
  }
  listBody.innerHTML = filtered.map(p => {
    if (p.id === state.currentProjectId) {
      return `
        <tr class="active-project">
          <td><input type="text" class="grid-input" id="listPCode" value="${p.code || ''}" placeholder="공사코드 입력" /></td>
          <td><input type="text" class="grid-input" id="listPName" value="${p.name || ''}" placeholder="공사명 입력" /></td>
        </tr>
      `;
    } else {
      return `
        <tr class="clickable" onclick="selectProject('${p.id}')" ondblclick="openProject()">
          <td><span class="badge badge-green">${p.code || ''}</span></td>
          <td><b>${p.name || ''}</b></td>
        </tr>
      `;
    }
  }).join("");
  
  // Bind inputs for the active project
  const listPCode = $("listPCode");
  const listPName = $("listPName");
  
  if (listPCode && listPName) {
    listPCode.addEventListener("input", (e) => {
      const val = e.target.value;
      const project = getActiveProject();
      if (project) {
        project.code = val;
        $("regPCode").value = val;
      }
    });
    listPCode.addEventListener("click", (e) => e.stopPropagation());
    listPCode.addEventListener("dblclick", (e) => e.stopPropagation());
    
    listPName.addEventListener("input", (e) => {
      const val = e.target.value;
      const project = getActiveProject();
      if (project) {
        project.name = val;
        $("regPName").value = val;
      }
    });
    listPName.addEventListener("click", (e) => e.stopPropagation());
    listPName.addEventListener("dblclick", (e) => e.stopPropagation());
  }
}

function selectProject(projectId) {
  state.currentProjectId = projectId;
  const p = getActiveProject();
  if (!p) return;
  
  $("regPCode").value = p.code || "";
  $("regPName").value = p.name || "";
  $("regPDate").value = p.date || "";
  $("regPAuthor").value = p.author || "";
  $("regPDesigner").value = p.designer || "";
  $("regPBuildingArea").value = p.buildingArea || 0;
  $("regPGrossArea").value = p.grossArea || 0;
  $("regPHeight").value = p.height || 0;
  $("regPLocation").value = p.location || "";
  $("regPPeriod").value = p.period || "";
  $("regPClient").value = p.client || "";
  $("regPExterior").value = p.exterior || "";
  $("regPStructure").value = p.structure || "";
  $("regPDecimals").value = p.decimals || "반올림";
  $("regPNotes").value = p.notes || "";
  
  $("ratesFloor").value = p.wasteRates.floor;
  $("ratesWall").value = p.wasteRates.wall;
  $("ratesCeil").value = p.wasteRates.ceil;
  $("ratesLen").value = p.wasteRates.len;
  $("ratesBrick").value = p.wasteRates.brick;
  $("ratesOebu").value = p.wasteRates.oebu;
  $("ratesSteel").value = p.wasteRates.steel;
  
  renderBuildingList();
  renderProjectList($("txtSearch").value);
}

function saveProject() {
  const p = getActiveProject();
  if (!p) return;
  p.code = $("regPCode").value.trim();
  p.name = $("regPName").value.trim();
  p.date = $("regPDate").value.trim();
  p.author = $("regPAuthor").value.trim();
  p.designer = $("regPDesigner").value.trim();
  p.buildingArea = +$("regPBuildingArea").value || 0;
  p.grossArea = +$("regPGrossArea").value || 0;
  p.height = +$("regPHeight").value || 0;
  p.location = $("regPLocation").value.trim();
  p.period = $("regPPeriod").value.trim();
  p.client = $("regPClient").value.trim();
  p.exterior = $("regPExterior").value.trim();
  p.structure = $("regPStructure").value.trim();
  p.decimals = $("regPDecimals").value;
  p.notes = $("regPNotes").value.trim();
  
  p.wasteRates.floor = +$("ratesFloor").value;
  p.wasteRates.wall = +$("ratesWall").value;
  p.wasteRates.ceil = +$("ratesCeil").value;
  p.wasteRates.len = +$("ratesLen").value;
  p.wasteRates.brick = +$("ratesBrick").value;
  p.wasteRates.oebu = +$("ratesOebu").value;
  p.wasteRates.steel = +$("ratesSteel").value;
  
  alert("저장되었습니다.");
  renderProjectList($("txtSearch").value);
}

function createProject() {
  const newId = "p_" + Date.now();
  const newProj = {
    id: newId, name: "", code: "",
    date: new Date().toISOString().substring(2, 10).replace(/-/g, ""),
    author: "", designer: "", buildingArea: 0, grossArea: 0, height: 0, location: "", period: "", client: "", structure: "", exterior: "", decimals: "반올림",
    wasteRates: { floor: 5, wall: 5, ceil: 5, len: 3, brick: 5, oebu: 3, steel: 3, togong: 0, gaseol: 0 }, notes: ""
  };
  state.projects.push(newProj);
  state.currentProjectId = newId;
  selectProject(newId);
  
  const listPCode = $("listPCode");
  if (listPCode) listPCode.focus();
}

function deleteProject() {
  if (state.projects.length <= 1) return alert("최소 1개의 프로젝트가 유지되어야 합니다.");
  if (!confirm("해당 프로젝트의 모든 데이터가 지워집니다. 삭제하시겠습니까?")) return;
  state.projects = state.projects.filter(p => p.id !== state.currentProjectId);
  state.buildings = state.buildings.filter(b => b.projectId !== state.currentProjectId);
  state.currentProjectId = state.projects[0].id;
  renderProjectList();
  selectProject(state.currentProjectId);
}

function renderBuildingList() {
  const bList = state.buildings.filter(b => b.projectId === state.currentProjectId);
  const listBody = $("buildingListBody");
  if (bList.length === 0) {
    listBody.innerHTML = `<tr><td colspan="9" class="empty-state">동개요가 없습니다. 아래 입력칸에서 삽입하세요.</td></tr>`;
    return;
  }
  listBody.innerHTML = bList.map(b => `
    <tr>
      <td><b>${b.name}</b></td>
      <td><span class="badge badge-gray">${b.type}</span></td>
      <td class="num">${b.basement}F</td>
      <td class="num">${b.ground}F</td>
      <td class="num">${b.penthouse}F</td>
      <td class="num">${fmt(b.grossArea)} ㎡</td>
      <td class="num">${fmt(b.pyung, 1)} 평</td>
      <td class="num">× ${b.count}</td>
      <td class="center"><button class="row-action-btn danger" onclick="removeBuilding('${b.id}')">삭제</button></td>
    </tr>
  `).join("");
}

function addBuilding() {
  const bName = $("addBName").value.trim();
  if (!bName) return alert("동명을 입력하세요.");
  const newB = {
    id: "b_" + Date.now(), projectId: state.currentProjectId, name: bName, type: $("addBType").value,
    basement: +$("addBBasement").value || 0, ground: +$("addBGround").value || 1, penthouse: +$("addBPenthouse").value || 0,
    grossArea: +$("addBGrossArea").value || 0, pyung: +$("addBPyung").value || 0, count: +$("addBCount").value || 1
  };
  state.buildings.push(newB);
  
  // 첫 번째 동인 경우 currentBuildingId가 비어있다면 자동 선택
  if (!state.currentBuildingId) {
    state.currentBuildingId = newB.id;
  }
  
  $("addBName").value = "";
  $("addBBasement").value = "0";
  $("addBGround").value = "1";
  $("addBPenthouse").value = "0";
  $("addBGrossArea").value = "0.0";
  $("addBPyung").value = "0.0";
  $("addBCount").value = "1";
  renderBuildingList();
}

function removeBuilding(id) {
  if (!confirm("동을 삭제하시겠습니까?")) return;
  state.buildings = state.buildings.filter(b => b.id !== id);
  if (state.currentBuildingId === id) {
    const bList = state.buildings.filter(b => b.projectId === state.currentProjectId);
    state.currentBuildingId = bList.length > 0 ? bList[0].id : "";
  }
  Object.keys(state.takeoffs).forEach(k => {
    state.takeoffs[k] = (state.takeoffs[k] || []).filter(item => item.buildingId !== id);
  });
  renderBuildingList();
}

function openProject() {
  // 1. 공사코드 및 공사명 검증
  const regPCodeVal = $("regPCode").value.trim();
  const regPNameVal = $("regPName").value.trim();
  
  if (!regPCodeVal) {
    alert("공사코드는 필수 입력 항목입니다.");
    $("regPCode").focus();
    return;
  }
  if (!regPNameVal) {
    alert("공사명은 필수 입력 항목입니다.");
    $("regPName").focus();
    return;
  }
  
  // 2. 동개요 등록 여부 및 동명 검증
  const bList = state.buildings.filter(b => b.projectId === state.currentProjectId);
  if (bList.length === 0) {
    alert("동(棟)개요를 최소 1개 이상 추가해야 산출이 가능합니다. 하단 동개요 표에서 동명을 입력해 삽입해주세요.");
    $("addBName").focus();
    return;
  }
  
  const hasEmptyBName = bList.some(b => !b.name || !b.name.trim());
  if (hasEmptyBName) {
    alert("동명은 공백으로 입력할 수 없습니다. 필수 값입니다.");
    return;
  }
  
  // 3. 검증 통과 시 변경된 프로젝트 정보 저장
  saveProject();
  
  // 4. 산출 화면으로 전환
  switchView("takeoff");
}

// ── [SCREEN 2] 공종별 산출 사이드바 폼 동적 생성 ────────────────
function renderSidebarForm() {
  const tab = state.activeTab;
  const container = $("dynamicFormContainer");
  if (tab === "summary") {
    container.innerHTML = `<p class="note">집계조회 탭에서는 공종별집계와 동별집계가 자동 합산 렌더링됩니다. 상단 버튼으로 엑셀을 내려받을 수 있습니다.</p>`;
    $("formButtons").classList.add("hidden");
    return;
  }
  $("formButtons").classList.remove("hidden");
  $("btnCancel").classList.add("hidden");
  $("btnSubmit").textContent = state.editId ? "수정 저장" : "저장";
  
  let html = "";
  if (tab === "changho") {
    html = `
      <div class="grid2"><div class="field"><span>창호코드</span><input type="text" id="chCode" value="AW02"/></div><div class="field"><span>창호명</span><input type="text" id="chName" value="AW02" required/></div></div>
      <div class="grid3"><div class="field"><span>가로 W(m)</span><input type="number" id="chW" value="1.80" step="0.01"/></div><div class="field"><span>세로 H(m)</span><input type="number" id="chH" value="1.20" step="0.01"/></div><div class="field"><span>수량</span><input type="number" id="chCount" value="1" min="1"/></div></div>
      <div class="field"><span>구분</span><select id="chDwType"><option value="Window">Window</option><option value="Door">Door</option></select></div>
      <div class="checks-group"><label><input type="checkbox" id="chIsDeducted" checked /> 벽면적 공제</label></div>
      <div class="field" style="margin-top:10px;"><span>비고</span><input type="text" id="chNotes" value=""/></div>`;
  } else if (tab === "neibu" || tab === "gongyong") {
    html = `
      <div class="grid2"><div class="field"><span>층</span><input type="text" id="nbFloor" value="1F" required/></div><div class="field"><span>실명</span><input type="text" id="nbName" value="회의실" required/></div></div>
      <div class="grid3"><div class="field"><span>가로(m)</span><input type="number" id="nbW" value="6.0" step="0.1"/></div><div class="field"><span>세로(m)</span><input type="number" id="nbL" value="4.5" step="0.1"/></div><div class="field"><span>천장고(m)</span><input type="number" id="nbH" value="2.7" step="0.1"/></div></div>
      <div class="field"><span>실개수</span><input type="number" id="nbCount" value="1" min="1"/></div>
      <div class="sub-section-title">개구부 공제</div>
      <div class="grid3"><div class="field"><span>문 폭</span><input type="number" id="nbDoorW" value="0.9"/></div><div class="field"><span>문 H</span><input type="number" id="nbDoorH" value="2.1"/></div><div class="field"><span>문 수량</span><input type="number" id="nbDoorCount" value="1"/></div></div>
      <div class="grid3"><div class="field"><span>창 폭</span><input type="number" id="nbWinW" value="1.8"/></div><div class="field"><span>창 H</span><input type="number" id="nbWinH" value="1.2"/></div><div class="field"><span>창 수량</span><input type="number" id="nbWinCount" value="1"/></div></div>
      <div class="sub-section-title">마감재 지정</div>
      <div class="field"><span>바닥</span><select id="nbFinFloor">${MATERIAL_CATALOG.floor.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>벽체</span><select id="nbFinWall">${MATERIAL_CATALOG.wall.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>천장</span><select id="nbFinCeil">${MATERIAL_CATALOG.ceil.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="checks-group"><label><input type="checkbox" id="nbBase" checked /> 걸레받이</label><label><input type="checkbox" id="nbMold" checked /> 천장 몰딩</label></div>`;
  } else if (tab === "jojeok") {
    html = `
      <div class="grid2"><div class="field"><span>층</span><input type="text" id="jjFloor" value="1F" required/></div><div class="field"><span>벽체명</span><input type="text" id="jjName" value="화장실 구획벽" required/></div></div>
      <div class="grid3"><div class="field"><span>가로(m)</span><input type="number" id="jjW" value="4.2"/></div><div class="field"><span>높이(m)</span><input type="number" id="jjH" value="2.7"/></div><div class="field"><span>수량</span><input type="number" id="jjCount" value="1"/></div></div>
      <div class="field"><span>두께</span><select id="jjThickness">${MATERIAL_CATALOG.jojeok.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="grid3"><div class="field"><span>문폭</span><input type="number" id="jjDoorW" value="0.9"/></div><div class="field"><span>문높이</span><input type="number" id="jjDoorH" value="2.1"/></div><div class="field"><span>개수</span><input type="number" id="jjDoorCount" value="1"/></div></div>
      <div class="field" style="margin-top:10px;"><span>비고</span><input type="text" id="jjNotes" value=""/></div>`;
  } else if (tab === "oebu") {
    html = `
      <div class="field"><span>측면</span><select id="obSide"><option value="정면도">정면도</option><option value="배면도">배면도</option><option value="좌측면도">좌측면도</option><option value="우측면도">우측면도</option></select></div>
      <div class="field"><span>외벽자재</span><select id="obFinId">${MATERIAL_CATALOG.oebu.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>규격</span><input type="text" id="obSpec" value="4mm"/></div>
      <div class="grid3"><div class="field"><span>가로(m)</span><input type="number" id="obW" value="25.5"/></div><div class="field"><span>높이(m)</span><input type="number" id="obH" value="15.5"/></div><div class="field"><span>개소</span><input type="number" id="obCount" value="1"/></div></div>
      <div class="field"><span>공제면적</span><input type="number" id="obDeduct" value="24.0"/></div>
      <div class="field"><span>비고</span><input type="text" id="obNotes" value=""/></div>`;
  } else if (tab === "gyedan") {
    html = `
      <div class="grid2"><div class="field"><span>계단명</span><input type="text" id="gdName" value="주계단" required/></div><div class="field"><span>구간</span><input type="text" id="gdFloor" value="1F~3F" required/></div></div>
      <div class="grid3"><div class="field"><span>디딤판폭</span><input type="number" id="gdTreadW" value="1.20"/></div><div class="field"><span>디딤판L</span><input type="number" id="gdTreadL" value="0.30"/></div><div class="field"><span>단수</span><input type="number" id="gdSteps" value="44"/></div></div>
      <div class="grid2"><div class="field"><span>참면적</span><input type="number" id="gdLanding" value="8.5"/></div><div class="field"><span>수량</span><input type="number" id="gdCount" value="1"/></div></div>
      <div class="field"><span>바닥마감</span><select id="gdFinFloor">${MATERIAL_CATALOG.floor.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>벽체마감</span><select id="gdFinWall">${MATERIAL_CATALOG.wall.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>천장마감</span><select id="gdFinCeil">${MATERIAL_CATALOG.ceil.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>비고</span><input type="text" id="gdNotes" value=""/></div>`;
  } else if (tab === "cheolgol") {
    html = `
      <div class="field"><span>부재명</span><input type="text" id="stName" value="트러스 보" required/></div>
      <div class="field"><span>형상</span><select id="stSpec">${MATERIAL_CATALOG.steel.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="grid3"><div class="field"><span>단위중량</span><input type="number" id="stWeight" value="49.9"/></div><div class="field"><span>부재길이</span><input type="number" id="stLength" value="8.4"/></div><div class="field"><span>수량</span><input type="number" id="stCount" value="16"/></div></div>
      <div class="field"><span>비고</span><input type="text" id="stNotes" value=""/></div>`;
  } else if (tab === "gaseol") {
    html = `
      <div class="field"><span>항목명</span><input type="text" id="gsName" value="시스템비계" required/></div>
      <div class="field"><span>규격</span><input type="text" id="gsSpec" value="20m이하" required/></div>
      <div class="grid2"><div class="field"><span>단위</span><input type="text" id="gsUnit" value="㎡" required/></div><div class="field"><span>수량</span><input type="number" id="gsQty" value="1250"/></div></div>
      <div class="field"><span>산식</span><input type="text" id="gsFormula" value="외벽 면적식 기준"/></div>
      <div class="field"><span>비고</span><input type="text" id="gsNotes" value=""/></div>`;
  } else if (tab === "togong") {
    html = `
      <div class="field"><span>작업분류</span><select id="tgName">${MATERIAL_CATALOG.togong.map(m=>`<option value="${m.id}">${m.name}</option>`).join("")}</select></div>
      <div class="field"><span>규격</span><input type="text" id="tgSpec" value="백호 0.8㎥"/></div>
      <div class="grid3"><div class="field"><span>가로(m)</span><input type="number" id="tgW" value="12.0"/></div><div class="field"><span>세로(m)</span><input type="number" id="tgL" value="8.5"/></div><div class="field"><span>깊이(m)</span><input type="number" id="tgD" value="2.5"/></div></div>
      <div class="field"><span>수량</span><input type="number" id="tgCount" value="1"/></div>
      <div class="field"><span>비고</span><input type="text" id="tgNotes" value=""/></div>`;
  }
  container.innerHTML = html;
  if (state.editId) {
    $("btnCancel").classList.remove("hidden");
    bindEditData();
  }
}

function bindEditData() {
  const tab = state.activeTab;
  const item = (state.takeoffs[tab] || []).find(x => x.id === state.editId);
  if (!item) return;
  if (tab === "changho") {
    $("chCode").value = item.code || ""; $("chName").value = item.name; $("chW").value = item.W; $("chH").value = item.H; $("chCount").value = item.count; $("chDwType").value = item.dwType; $("chIsDeducted").checked = item.isDeducted; $("chNotes").value = item.notes || "";
  } else if (tab === "neibu" || tab === "gongyong") {
    $("nbFloor").value = item.floor; $("nbName").value = item.name; $("nbW").value = item.W; $("nbL").value = item.L; $("nbH").value = item.H; $("nbCount").value = item.count; $("nbDoorW").value = item.doorW; $("nbDoorH").value = item.doorH; $("nbDoorCount").value = item.doorCount; $("nbWinW").value = item.winW; $("nbWinH").value = item.winH; $("nbWinCount").value = item.winCount; $("nbFinFloor").value = item.finFloor; $("nbFinWall").value = item.finWall; $("nbFinCeil").value = item.finCeil; $("nbBase").checked = item.base; $("nbMold").checked = item.mold;
  } else if (tab === "jojeok") {
    $("jjFloor").value = item.floor; $("jjName").value = item.wallName; $("jjW").value = item.W; $("jjH").value = item.H; $("jjCount").value = item.count; $("jjThickness").value = item.thickness; $("jjDoorW").value = item.doorW; $("jjDoorH").value = item.doorH; $("jjDoorCount").value = item.doorCount; $("jjNotes").value = item.notes || "";
  } else if (tab === "oebu") {
    $("obSide").value = item.side; $("obFinId").value = item.finId || item.name; $("obSpec").value = item.spec; $("obW").value = item.W; $("obH").value = item.H; $("obCount").value = item.count; $("obDeduct").value = item.deductArea; $("obNotes").value = item.notes || "";
  } else if (tab === "gyedan") {
    $("gdName").value = item.name; $("gdFloor").value = item.floor; $("gdTreadW").value = item.treadW; $("gdTreadL").value = item.treadL; $("gdSteps").value = item.steps; $("gdLanding").value = item.landingArea; $("gdCount").value = item.count; $("gdFinFloor").value = item.nameFloor; $("gdFinWall").value = item.nameWall; $("gdFinCeil").value = item.nameCeil; $("gdNotes").value = item.notes || "";
  } else if (tab === "cheolgol") {
    $("stName").value = item.name; $("stSpec").value = item.specId || item.spec; $("stWeight").value = item.unitWeight; $("stLength").value = item.length; $("stCount").value = item.count; $("stNotes").value = item.notes || "";
  } else if (tab === "gaseol") {
    $("gsName").value = item.name; $("gsSpec").value = item.spec; $("gsUnit").value = item.unit; $("gsQty").value = item.qty; $("gsFormula").value = item.formula || ""; $("gsNotes").value = item.notes || "";
  } else if (tab === "togong") {
    $("tgName").value = item.nameId || item.name; $("tgSpec").value = item.spec; $("tgW").value = item.W || 0; $("tgL").value = item.L || 0; $("tgD").value = item.D || 0; $("tgCount").value = item.count || 1; $("tgNotes").value = item.notes || "";
  }
}

function handleFormSubmit() {
  const tab = state.activeTab;
  const list = state.takeoffs[tab] || [];
  let itemData = { buildingId: state.currentBuildingId };
  
  if (tab === "changho") {
    itemData.code = $("chCode").value; itemData.name = $("chName").value; itemData.W = +$("chW").value || 0; itemData.H = +$("chH").value || 0; itemData.count = +$("chCount").value || 1; itemData.dwType = $("chDwType").value; itemData.isDeducted = $("chIsDeducted").checked; itemData.notes = $("chNotes").value;
  } else if (tab === "neibu" || tab === "gongyong") {
    itemData.floor = $("nbFloor").value; itemData.name = $("nbName").value; itemData.W = +$("nbW").value || 0; itemData.L = +$("nbL").value || 0; itemData.H = +$("nbH").value || 0; itemData.count = +$("nbCount").value || 1; itemData.doorW = +$("nbDoorW").value || 0; itemData.doorH = +$("nbDoorH").value || 0; itemData.doorCount = +$("nbDoorCount").value || 0; itemData.winW = +$("nbWinW").value || 0; itemData.winH = +$("nbWinH").value || 0; itemData.winCount = +$("nbWinCount").value || 0; itemData.finFloor = $("nbFinFloor").value; itemData.finWall = $("nbFinWall").value; itemData.finCeil = $("nbFinCeil").value; itemData.base = $("nbBase").checked; itemData.mold = $("nbMold").checked;
  } else if (tab === "jojeok") {
    itemData.floor = $("jjFloor").value; itemData.wallName = $("jjName").value; itemData.W = +$("jjW").value || 0; itemData.H = +$("jjH").value || 0; itemData.count = +$("jjCount").value || 1; itemData.thickness = $("jjThickness").value; itemData.doorW = +$("jjDoorW").value || 0; itemData.doorH = +$("jjDoorH").value || 0; itemData.doorCount = +$("jjDoorCount").value || 0; itemData.notes = $("jjNotes").value;
  } else if (tab === "oebu") {
    itemData.side = $("obSide").value; itemData.finId = $("obFinId").value; itemData.name = getMaterialName("oebu", itemData.finId); itemData.spec = $("obSpec").value; itemData.W = +$("obW").value || 0; itemData.H = +$("obH").value || 0; itemData.count = +$("obCount").value || 1; itemData.deductArea = +$("obDeduct").value || 0; itemData.unit = "㎡"; itemData.notes = $("obNotes").value;
  } else if (tab === "gyedan") {
    itemData.name = $("gdName").value; itemData.floor = $("gdFloor").value; itemData.treadW = +$("gdTreadW").value || 0; itemData.treadL = +$("gdTreadL").value || 0; itemData.steps = +$("gdSteps").value || 1; itemData.landingArea = +$("gdLanding").value || 0; itemData.count = +$("gdCount").value || 1; itemData.nameFloor = $("gdFinFloor").value; itemData.nameWall = $("gdFinWall").value; itemData.nameCeil = $("gdFinCeil").value; itemData.notes = $("gdNotes").value;
  } else if (tab === "cheolgol") {
    itemData.name = $("stName").value; itemData.specId = $("stSpec").value; itemData.spec = getMaterialName("steel", itemData.specId); itemData.unitWeight = +$("stWeight").value || 0; itemData.length = +$("stLength").value || 0; itemData.count = +$("stCount").value || 1; itemData.unit = "TON"; itemData.notes = $("stNotes").value;
  } else if (tab === "gaseol") {
    itemData.name = $("gsName").value; itemData.spec = $("gsSpec").value; itemData.unit = $("gsUnit").value; itemData.qty = +$("gsQty").value || 0; itemData.formula = $("gsFormula").value; itemData.notes = $("gsNotes").value;
  } else if (tab === "togong") {
    itemData.nameId = $("tgName").value; itemData.name = getMaterialName("togong", itemData.nameId); itemData.spec = $("tgSpec").value; itemData.W = +$("tgW").value || 0; itemData.L = +$("tgL").value || 0; itemData.D = +$("tgD").value || 0; itemData.count = +$("tgCount").value || 1; itemData.unit = "㎥"; itemData.notes = $("tgNotes").value;
  }
  
  if (state.editId) {
    state.takeoffs[tab] = list.map(item => item.id === state.editId ? { ...item, ...itemData } : item);
    state.editId = null;
  } else {
    itemData.id = tab + "_" + Date.now();
    list.push(itemData);
    state.takeoffs[tab] = list;
  }
  renderActiveTab();
}

function handleFormCancel() {
  state.editId = null;
  renderSidebarForm();
}

// ── 상세 테이블 산출 렌더링 ─────────────────────
function renderTradeSummary(tab, list, project) {
  const container = $("bottomSummaryWrap");
  $("bottomSummaryTitle").textContent = `${tabToName(tab)} 자재 집계 (할증률 연동)`;
  if (list.length === 0) {
    container.innerHTML = `<p class="empty-state">집계할 데이터가 없습니다.</p>`;
    return;
  }
  
  const aggregated = {};
  const add = (name, unit, qty, cat) => {
    if (qty <= 0) return;
    const rates = project.wasteRates;
    const pct = rates[cat] !== undefined ? rates[cat] : 0;
    if (!aggregated[name]) aggregated[name] = { name, unit, qty: 0, pct, cat };
    aggregated[name].qty += qty;
  };
  
  if (tab === "changho") {
    list.forEach(item => {
      const c = calcChangho(item, project.decimals);
      add(`창호프레임 [${item.name}]`, "EA", item.count, "oebu");
      add("창호주위 발포우레탄 충진", "M", c.foam, "len");
      add("창호 수밀코킹 (삼각실리콘)", "M", c.silicone, "len");
    });
  } else if (tab === "neibu" || tab === "gongyong") {
    list.forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") add(getMaterialName("floor", item.finFloor), "㎡", c.floorArea, "floor");
      if (item.finWall !== "w_none") add(getMaterialName("wall", item.finWall), "㎡", c.wallNet, "wall");
      if (item.finCeil !== "c_none") add(getMaterialName("ceil", item.finCeil), "㎡", c.ceilArea, "ceil");
      if (item.base) add("걸레받이 설치", "M", c.baseLen, "len");
      if (item.mold) add("천장 몰딩 설치", "M", c.moldLen, "len");
    });
  } else if (tab === "jojeok") {
    list.forEach(item => {
      const c = calcJojeok(item, project.decimals);
      add(getMaterialName("jojeok", item.thickness), "㎡", c.netArea, "brick");
      add("시멘트 벽돌 자재", "매", c.brickQty, "brick");
    });
  } else if (tab === "oebu") {
    list.forEach(item => {
      const c = calcOebu(item, project.decimals);
      add(item.name, item.unit, c.netArea, "oebu");
    });
  } else if (tab === "gyedan") {
    list.forEach(item => {
      const c = calcGyedan(item, project.decimals);
      if (item.nameFloor !== "f_none") add(getMaterialName("floor", item.nameFloor) + " (계단디딤판)", "㎡", c.totalFloor, "floor");
      if (item.nameWall !== "w_none") add(getMaterialName("wall", item.nameWall) + " (계단벽체)", "㎡", c.wallArea, "wall");
      if (item.nameCeil !== "c_none") add(getMaterialName("ceil", item.nameCeil) + " (계단천장)", "㎡", c.ceilArea, "ceil");
    });
  } else if (tab === "cheolgol") {
    list.forEach(item => {
      const c = calcCheolgol(item, project.decimals);
      add(item.spec, "TON", c.weightTon, "steel");
    });
  } else if (tab === "gaseol") {
    list.forEach(item => add(item.name + ` [${item.spec}]`, item.unit, item.qty, "gaseol"));
  } else if (tab === "togong") {
    list.forEach(item => {
      const c = calcTogong(item, project.decimals);
      add(item.name + ` [${item.spec}]`, item.unit, c.volume, "togong");
    });
  }
  
  const rows = Object.values(aggregated).map(item => {
    const wasteQty = roundVal(item.qty * (1 + item.pct / 100), project.decimals);
    return `<tr><td><b>${item.name}</b></td><td><span class="badge badge-gray">${item.unit}</span></td><td class="num">${fmt(item.qty)}</td><td class="num">${item.pct}%</td><td class="num highlight-cell">${fmt(wasteQty)}</td></tr>`;
  }).join("");
  
  container.innerHTML = `
    <table class="sub-table">
      <thead><tr><th>자재 품명 및 세부 공종</th><th>단위</th><th class="num">순수 물량</th><th class="num">기본 할증률</th><th class="num highlight-cell">할증 후 수량</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// ── 집계조회 및 엑셀 내보내기 통합 로직 ──────────────────────
function generateAggregationData(project) {
  const bList = state.buildings.filter(b => b.projectId === project.id);
  const result = { byTrade: {}, byBuilding: {} };
  
  const addValue = (code, name, spec, unit, qty, tradeKey, buildingId, wasteCat) => {
    if (qty <= 0) return;
    const wasteRate = project.wasteRates[wasteCat] || 0;
    const wasteQty = roundVal(qty * (1 + wasteRate / 100), project.decimals);
    
    if (!result.byTrade[code]) {
      result.byTrade[code] = {
        code, name, spec, unit, qty: 0, wasteRate, wasteQty: 0,
        trades: { changho: 0, neibu: 0, jojeok: 0, oebu: 0, gyedan: 0, cheolgol: 0, gaseol: 0, togong: 0, gongyong: 0 }
      };
    }
    result.byTrade[code].qty += qty;
    result.byTrade[code].wasteQty += wasteQty;
    result.byTrade[code].trades[tradeKey] += qty;
    
    if (!result.byBuilding[code]) {
      result.byBuilding[code] = { code, name, spec, unit, qty: 0, buildings: {} };
      bList.forEach(b => { result.byBuilding[code].buildings[b.id] = 0; });
    }
    result.byBuilding[code].qty += qty;
    result.byBuilding[code].buildings[buildingId] += qty;
  };
  
  bList.forEach(b => {
    (state.takeoffs.changho || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcChangho(item, project.decimals);
      addValue("CH-" + item.name, `창호 [${item.name}]`, item.notes || "창호규격", item.count, "changho", b.id, "oebu");
      addValue("CH-FOAM", "창호주위 발포우레탄 충전", "10mm 내외", c.foam, "changho", b.id, "len");
      addValue("CH-SILICONE", "수밀코킹 (삼각실리콘)", "삼각 10mm", c.silicone, "changho", b.id, "len");
    });
    
    (state.takeoffs.neibu || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") addValue("FL-" + item.finFloor, getMaterialName("floor", item.finFloor), "바닥마감재", c.floorArea, "neibu", b.id, "floor");
      if (item.finWall !== "w_none") addValue("WL-" + item.finWall, getMaterialName("wall", item.finWall), "벽마감재", c.wallNet, "neibu", b.id, "wall");
      if (item.finCeil !== "c_none") addValue("CL-" + item.finCeil, getMaterialName("ceil", item.finCeil), "천장마감재", c.ceilArea, "neibu", b.id, "ceil");
      if (item.base) addValue("BASEBOARD", "걸레받이 설치", "M", c.baseLen, "neibu", b.id, "len");
      if (item.mold) addValue("MOLDING", "천장 몰딩 설치", "M", c.moldLen, "neibu", b.id, "len");
    });
    
    (state.takeoffs.jojeok || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcJojeok(item, project.decimals);
      addValue(item.thickness, getMaterialName("jojeok", item.thickness), "m2 기준 쌓기", c.netArea, "jojeok", b.id, "brick");
      addValue(item.thickness + "-BRICK", "시멘트 벽돌 자재 수량", "매", c.brickQty, "jojeok", b.id, "brick");
    });
    
    (state.takeoffs.oebu || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcOebu(item, project.decimals);
      addValue("OB-" + (item.finId || item.name), item.name, item.spec, c.netArea, "oebu", b.id, "oebu");
    });
    
    (state.takeoffs.gyedan || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcGyedan(item, project.decimals);
      if (item.nameFloor !== "f_none") addValue("FL-" + item.nameFloor, getMaterialName("floor", item.nameFloor) + " (계단바닥)", "㎡", c.totalFloor, "gyedan", b.id, "floor");
      if (item.nameWall !== "w_none") addValue("WL-" + item.nameWall, getMaterialName("wall", item.nameWall) + " (계단벽면)", "㎡", c.wallArea, "gyedan", b.id, "wall");
      if (item.nameCeil !== "c_none") addValue("CL-" + item.nameCeil, getMaterialName("ceil", item.nameCeil) + " (계단천장)", "㎡", c.ceilArea, "gyedan", b.id, "ceil");
    });
    
    (state.takeoffs.cheolgol || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcCheolgol(item, project.decimals);
      addValue("SG-" + item.name, item.spec, "TON", c.weightTon, "cheolgol", b.id, "steel");
    });
    
    (state.takeoffs.gaseol || []).filter(item => item.buildingId === b.id).forEach(item => {
      addValue("GS-" + item.name, item.name, item.spec, item.qty, "gaseol", b.id, "gaseol");
    });
    
    (state.takeoffs.togong || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcTogong(item, project.decimals);
      addValue("TG-" + item.name, item.name, item.spec, c.volume, "togong", b.id, "togong");
    });
    
    (state.takeoffs.gongyong || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") addValue("FL-" + item.finFloor, getMaterialName("floor", item.finFloor) + " (공용)", "바닥마감재", c.floorArea, "gongyong", b.id, "floor");
      if (item.finWall !== "w_none") addValue("WL-" + item.finWall, getMaterialName("wall", item.finWall) + " (공용)", "벽마감재", c.wallNet, "gongyong", b.id, "wall");
      if (item.finCeil !== "c_none") addValue("CL-" + item.finCeil, getMaterialName("ceil", item.finCeil) + " (공용)", "천장마감재", c.ceilArea, "gongyong", b.id, "ceil");
    });
  });
  return result;
}

function renderAggregationTab(project, building) {
  $("gridTitle").textContent = `프로젝트 전체 집계표 [${project.name}]`;
  $("gridCount").textContent = "";
  
  const cardsContainer = $("summaryCards");
  cardsContainer.innerHTML = `
    <div class="card excel clickable" onclick="setSubTab('trade')" style="grid-column: span 2; ${state.activeSubTab === "trade" ? "border-color:var(--excel-green); box-shadow:var(--shadow-md);" : ""}">
      <div class="card-lb">집계 분류 1</div><div class="card-val" style="font-size:15px;">공종별 집계표 (Trade Summary)</div><div class="card-unit">전체 자재 품목의 할증 계산 및 공종별 투입 물량 일람</div>
    </div>
    <div class="card excel clickable" onclick="setSubTab('building')" style="grid-column: span 2; ${state.activeSubTab === "building" ? "border-color:var(--excel-green); box-shadow:var(--shadow-md);" : ""}">
      <div class="card-lb">집계 분류 2</div><div class="card-val" style="font-size:15px;">동별 집계표 (Building Summary)</div><div class="card-unit">각 자재 품목의 동별(본관동, 공장동...) 배분 물량 일람</div>
    </div>`;
  
  window.setSubTab = (subtab) => { state.activeSubTab = subtab; renderActiveTab(); };
  const aggData = generateAggregationData(project);
  
  if (state.activeSubTab === "trade") {
    $("gridHeader").innerHTML = `
      <tr>
        <th>코드</th><th>품명</th><th>규격</th><th>단위</th><th class="num">순물량</th><th class="num">할증(%)</th><th class="num highlight-cell">할증포함</th>
        <th class="num">창호</th><th class="num">내부</th><th class="num">조적</th><th class="num">외부</th><th class="num">계단</th><th class="num">철골</th><th class="num">가설</th><th class="num">토공</th><th class="num">공용</th>
      </tr>`;
    const items = Object.values(aggData.byTrade);
    if (items.length === 0) {
      $("gridBody").innerHTML = `<tr><td colspan="16" class="empty-state">집계할 물량이 없습니다. 공종별 산출서에 데이터를 추가하세요.</td></tr>`;
    } else {
      $("gridBody").innerHTML = items.map(item => `
        <tr>
          <td><span class="badge badge-green">${item.code}</span></td><td><b>${item.name}</b></td><td class="muted">${item.spec}</td><td>${item.unit}</td>
          <td class="num">${fmt(item.qty)}</td><td class="num">${item.wasteRate}%</td><td class="num highlight-cell">${fmt(item.wasteQty)}</td>
          <td class="num">${item.trades.changho > 0 ? fmt(item.trades.changho) : "-"}</td>
          <td class="num">${item.trades.neibu > 0 ? fmt(item.trades.neibu) : "-"}</td>
          <td class="num">${item.trades.jojeok > 0 ? fmt(item.trades.jojeok) : "-"}</td>
          <td class="num">${item.trades.oebu > 0 ? fmt(item.trades.oebu) : "-"}</td>
          <td class="num">${item.trades.gyedan > 0 ? fmt(item.trades.gyedan) : "-"}</td>
          <td class="num">${item.trades.cheolgol > 0 ? fmt(item.trades.cheolgol) : "-"}</td>
          <td class="num">${item.trades.gaseol > 0 ? fmt(item.trades.gaseol) : "-"}</td>
          <td class="num">${item.trades.togong > 0 ? fmt(item.trades.togong) : "-"}</td>
          <td class="num">${item.trades.gongyong > 0 ? fmt(item.trades.gongyong) : "-"}</td>
        </tr>`).join("");
    }
  } else {
    const bList = state.buildings.filter(b => b.projectId === project.id);
    let bHeaders = bList.map(b => `<th class="num">${b.name}</th>`).join("");
    $("gridHeader").innerHTML = `<tr><th>코드</th><th>품명</th><th>규격</th><th>단위</th><th class="num highlight-cell">합계 물량</th>${bHeaders}<th>비고</th></tr>`;
    
    const items = Object.values(aggData.byBuilding);
    if (items.length === 0) {
      $("gridBody").innerHTML = `<tr><td colspan="${5 + bList.length}" class="empty-state">집계할 물량이 없습니다.</td></tr>`;
    } else {
      $("gridBody").innerHTML = items.map(item => {
        let bCells = bList.map(b => `<td class="num">${item.buildings[b.id] > 0 ? fmt(item.buildings[b.id]) : "-"}</td>`).join("");
        return `<tr><td><span class="badge badge-green">${item.code}</span></td><td><b>${item.name}</b></td><td class="muted">${item.spec}</td><td>${item.unit}</td><td class="num highlight-cell">${fmt(item.qty)}</td>${bCells}<td class="muted">동별 분할물량</td></tr>`;
      }).join("");
    }
  }
  $("bottomSummaryPanel").classList.add("hidden");
}

function exportToExcel() {
  const project = getActiveProject();
  if (!project) return alert("프로젝트가 지정되지 않았습니다.");
  const wb = XLSX.utils.book_new();
  const aggData = generateAggregationData(project);
  
  // 1. 공종별집계표
  const tradeAOA = [
    ["공 종 별 집 계 표"],
    [`[ ${project.name} ]`],
    ["코드", "품명", "규격", "단위", "물량", "할증(%)", "물량(할증포함)", "창호물량", "내부물량", "조적물량", "외부물량", "계단물량", "철골물량", "가설물량", "토공물량", "공용물량"]
  ];
  Object.values(aggData.byTrade).forEach(item => {
    tradeAOA.push([
      item.code, item.name, item.spec, item.unit, item.qty, item.wasteRate, item.wasteQty,
      item.trades.changho || 0, item.trades.neibu || 0, item.trades.jojeok || 0, item.trades.oebu || 0,
      item.trades.gyedan || 0, item.trades.cheolgol || 0, item.trades.gaseol || 0, item.trades.togong || 0,
      item.trades.gongyong || 0
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tradeAOA), "공종별집계표");
  
  // 2. 동별집계표
  const bList = state.buildings.filter(b => b.projectId === project.id);
  const bNames = bList.map(b => b.name);
  const buildingAOA = [
    ["동 별 집 계 표"],
    [`[ ${project.name} ]`],
    ["코드", "품명", "규격", "단위", "합계", ...bNames, "비고"]
  ];
  Object.values(aggData.byBuilding).forEach(item => {
    const row = [item.code, item.name, item.spec, item.unit, item.qty];
    bList.forEach(b => row.push(item.buildings[b.id] || 0));
    row.push("동별 분할");
    buildingAOA.push(row);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildingAOA), "동별집계표");
  
  // 3. 개별 공종 산출서들
  const trades = ["changho", "neibu", "jojeok", "oebu", "gyedan", "cheolgol", "gaseol", "togong", "gongyong"];
  trades.forEach(tKey => {
    const list = (state.takeoffs[tKey] || []).filter(item => {
      const b = state.buildings.find(bl => bl.id === item.buildingId);
      return b && b.projectId === project.id;
    });
    
    let wsAOA = [];
    if (tKey === "changho") {
      wsAOA.push(["창 호 산 출 서"], [`[ ${project.name} ]`], ["부위", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcChangho(item, project.decimals);
        wsAOA.push([`창호명 : ${item.name}`, `가로:${item.W}`, `세로:${item.H}`, `수량:${item.count}`, `구분:${item.dwType}`]);
        wsAOA.push(["본체", item.name, `${item.W}x${item.H}`, "EA", `가로x세로x수량`, c.totalArea]);
        wsAOA.push(["부자재", "창호주위 발포우레탄 충전", "10m 이하", "M", "둘레 보정", c.foam]);
        wsAOA.push(["부자재", "수밀코킹", "삼각 10mm", "M", "양면 코킹", c.silicone]);
      });
    } else if (tKey === "neibu" || tKey === "gongyong") {
      wsAOA.push(["내 부 산 출 서"], [`[ ${project.name} ]`], ["실명/부위", "층", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcNeibu(item, project.decimals);
        wsAOA.push([`실명 : ${item.name}`, `수량:${item.count}`, `규격:${item.W}x${item.L}x${item.H}`]);
        if (item.finFloor !== "f_none") wsAOA.push(["바닥", item.floor, getMaterialName("floor", item.finFloor), "㎡", "W * L * count", c.floorArea]);
        if (item.finWall !== "w_none") wsAOA.push(["벽체", item.floor, getMaterialName("wall", item.finWall), "㎡", "(둘레 * H - 공제) * count", c.wallNet]);
        if (item.finCeil !== "c_none") wsAOA.push(["천장", item.floor, getMaterialName("ceil", item.finCeil), "㎡", "W * L * count", c.ceilArea]);
        if (item.base) wsAOA.push(["걸레받이", item.floor, "걸레받이 몰딩", "M", "(둘레 - 문폭) * count", c.baseLen]);
        if (item.mold) wsAOA.push(["몰딩", item.floor, "천장 몰딩", "M", "둘레 * count", c.moldLen]);
      });
    } else if (tKey === "jojeok") {
      wsAOA.push(["조 적 산 출 서"], [`[ ${project.name} ]`], ["벽체명", "층", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcJojeok(item, project.decimals);
        wsAOA.push([item.wallName, item.floor, getMaterialName("jojeok", item.thickness), "㎡", `(가로 ${item.W}*H ${item.H} - 공제)*${item.count}`, c.netArea]);
        wsAOA.push(["벽돌자재", item.floor, "시멘트벽돌", "매", `순면적 ${c.netArea}*매수계수`, c.brickQty]);
      });
    } else if (tKey === "oebu") {
      wsAOA.push(["외 부 산 출 서"], [`[ ${project.name} ]`], ["측면", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcOebu(item, project.decimals);
        wsAOA.push([item.side, item.name, item.spec, "㎡", `(W ${item.W} * H ${item.H} - 공제)*${item.count}`, c.netArea]);
      });
    } else if (tKey === "gyedan") {
      wsAOA.push(["계 단 산 출 서"], [`[ ${project.name} ]`], ["계단명", "구간", "부위", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcGyedan(item, project.decimals);
        wsAOA.push([item.name, item.floor, `단수:${item.steps}단`]);
        wsAOA.push([item.name, item.floor, "디딤판 마감", "㎡", "단수*가로*세로 + 참", c.totalFloor]);
        wsAOA.push([item.name, item.floor, "벽체 마감", "㎡", "옆판 도장", c.wallArea]);
      });
    } else if (tKey === "cheolgol") {
      wsAOA.push(["철 골 산 출 서"], [`[ ${project.name} ]`], ["부재명", "규격", "단위", "단위중량(kg/m)", "길이(m)", "수량", "총중량(TON)"]);
      list.forEach(item => {
        const c = calcCheolgol(item, project.decimals);
        wsAOA.push([item.name, item.spec, "TON", item.unitWeight, item.length, item.count, c.weightTon]);
      });
    } else if (tKey === "gaseol") {
      wsAOA.push(["가 설 산 출 서"], [`[ ${project.name} ]`], ["항목명", "규격", "단위", "산식", "수량"]);
      list.forEach(item => wsAOA.push([item.name, item.spec, item.unit, item.formula || "직접", item.qty]));
    } else if (tKey === "togong") {
      wsAOA.push(["토 공 산 출 서"], [`[ ${project.name} ]`], ["작업분류", "규격", "단위", "산식", "체적(㎥)"]);
      list.forEach(item => {
        const c = calcTogong(item, project.decimals);
        wsAOA.push([item.name, item.spec, item.unit, item.W ? "W*L*D*count" : "수동", c.volume]);
      });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsAOA), tabToName(tKey) + "산출서");
  });
  
  XLSX.writeFile(wb, `${project.name}_마감산출서.xlsx`);
}

function handleFormCancel() {
  state.editId = null;
  renderActiveTab();
}

// ── 상세 테이블 산출 렌더링 ─────────────────────
function renderTradeSummary(tab, list, project) {
  const container = $("bottomSummaryWrap");
  $("bottomSummaryTitle").textContent = `${tabToName(tab)} 자재 집계 (할증률 연동)`;
  if (list.length === 0) {
    container.innerHTML = `<p class="empty-state">집계할 데이터가 없습니다.</p>`;
    return;
  }
  
  const aggregated = {};
  const add = (name, unit, qty, cat) => {
    if (qty <= 0) return;
    const rates = project.wasteRates;
    const pct = rates[cat] !== undefined ? rates[cat] : 0;
    if (!aggregated[name]) aggregated[name] = { name, unit, qty: 0, pct, cat };
    aggregated[name].qty += qty;
  };
  
  if (tab === "changho") {
    list.forEach(item => {
      const c = calcChangho(item, project.decimals);
      add(`창호프레임 [${item.name}]`, "EA", item.count, "oebu");
      add("창호주위 발포우레탄 충진", "M", c.foam, "len");
      add("창호 수밀코킹 (삼각실리콘)", "M", c.silicone, "len");
    });
  } else if (tab === "neibu" || tab === "gongyong") {
    list.forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") add(getMaterialName("floor", item.finFloor), "㎡", c.floorArea, "floor");
      if (item.finWall !== "w_none") add(getMaterialName("wall", item.finWall), "㎡", c.wallNet, "wall");
      if (item.finCeil !== "c_none") add(getMaterialName("ceil", item.finCeil), "㎡", c.ceilArea, "ceil");
      if (item.base) add("걸레받이 설치", "M", c.baseLen, "len");
      if (item.mold) add("천장 몰딩 설치", "M", c.moldLen, "len");
    });
  } else if (tab === "jojeok") {
    list.forEach(item => {
      const c = calcJojeok(item, project.decimals);
      add(getMaterialName("jojeok", item.thickness), "㎡", c.netArea, "brick");
      add("시멘트 벽돌 자재", "매", c.brickQty, "brick");
    });
  } else if (tab === "oebu") {
    list.forEach(item => {
      const c = calcOebu(item, project.decimals);
      add(item.name, item.unit, c.netArea, "oebu");
    });
  } else if (tab === "gyedan") {
    list.forEach(item => {
      const c = calcGyedan(item, project.decimals);
      if (item.nameFloor !== "f_none") add(getMaterialName("floor", item.nameFloor) + " (계단디딤판)", "㎡", c.totalFloor, "floor");
      if (item.nameWall !== "w_none") add(getMaterialName("wall", item.nameWall) + " (계단벽체)", "㎡", c.wallArea, "wall");
      if (item.nameCeil !== "c_none") add(getMaterialName("ceil", item.nameCeil) + " (계단천장)", "㎡", c.ceilArea, "ceil");
    });
  } else if (tab === "cheolgol") {
    list.forEach(item => {
      const c = calcCheolgol(item, project.decimals);
      add(item.spec, "TON", c.weightTon, "steel");
    });
  } else if (tab === "gaseol") {
    list.forEach(item => add(item.name + ` [${item.spec}]`, item.unit, item.qty, "gaseol"));
  } else if (tab === "togong") {
    list.forEach(item => {
      const c = calcTogong(item, project.decimals);
      add(item.name + ` [${item.spec}]`, item.unit, c.volume, "togong");
    });
  }
  
  const rows = Object.values(aggregated).map(item => {
    const wasteQty = roundVal(item.qty * (1 + item.pct / 100), project.decimals);
    return `<tr><td><b>${item.name}</b></td><td><span class="badge badge-gray">${item.unit}</span></td><td class="num">${fmt(item.qty)}</td><td class="num">${item.pct}%</td><td class="num highlight-cell">${fmt(wasteQty)}</td></tr>`;
  }).join("");
  
  container.innerHTML = `
    <table class="sub-table">
      <thead><tr><th>자재 품명 및 세부 공종</th><th>단위</th><th class="num">순수 물량</th><th class="num">기본 할증률</th><th class="num highlight-cell">할증 후 수량</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// ── 집계조회 및 엑셀 내보내기 통합 로직 ──────────────────────
function generateAggregationData(project) {
  const bList = state.buildings.filter(b => b.projectId === project.id);
  const result = { byTrade: {}, byBuilding: {} };
  
  const addValue = (code, name, spec, unit, qty, tradeKey, buildingId, wasteCat) => {
    if (qty <= 0) return;
    const wasteRate = project.wasteRates[wasteCat] || 0;
    const wasteQty = roundVal(qty * (1 + wasteRate / 100), project.decimals);
    
    if (!result.byTrade[code]) {
      result.byTrade[code] = {
        code, name, spec, unit, qty: 0, wasteRate, wasteQty: 0,
        trades: { changho: 0, neibu: 0, jojeok: 0, oebu: 0, gyedan: 0, cheolgol: 0, gaseol: 0, togong: 0, gongyong: 0 }
      };
    }
    result.byTrade[code].qty += qty;
    result.byTrade[code].wasteQty += wasteQty;
    result.byTrade[code].trades[tradeKey] += qty;
    
    if (!result.byBuilding[code]) {
      result.byBuilding[code] = { code, name, spec, unit, qty: 0, buildings: {} };
      bList.forEach(b => { result.byBuilding[code].buildings[b.id] = 0; });
    }
    result.byBuilding[code].qty += qty;
    result.byBuilding[code].buildings[buildingId] += qty;
  };
  
  bList.forEach(b => {
    (state.takeoffs.changho || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcChangho(item, project.decimals);
      addValue("CH-" + item.name, `창호 [${item.name}]`, item.notes || "창호규격", item.count, "changho", b.id, "oebu");
      addValue("CH-FOAM", "창호주위 발포우레탄 충전", "10mm 내외", c.foam, "changho", b.id, "len");
      addValue("CH-SILICONE", "수밀코킹 (삼각실리콘)", "삼각 10mm", c.silicone, "changho", b.id, "len");
    });
    
    (state.takeoffs.neibu || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") addValue("FL-" + item.finFloor, getMaterialName("floor", item.finFloor), "바닥마감재", c.floorArea, "neibu", b.id, "floor");
      if (item.finWall !== "w_none") addValue("WL-" + item.finWall, getMaterialName("wall", item.finWall), "벽마감재", c.wallNet, "neibu", b.id, "wall");
      if (item.finCeil !== "c_none") addValue("CL-" + item.finCeil, getMaterialName("ceil", item.finCeil), "천장마감재", c.ceilArea, "neibu", b.id, "ceil");
      if (item.base) addValue("BASEBOARD", "걸레받이 설치", "M", c.baseLen, "neibu", b.id, "len");
      if (item.mold) addValue("MOLDING", "천장 몰딩 설치", "M", c.moldLen, "neibu", b.id, "len");
    });
    
    (state.takeoffs.jojeok || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcJojeok(item, project.decimals);
      addValue(item.thickness, getMaterialName("jojeok", item.thickness), "m2 기준 쌓기", c.netArea, "jojeok", b.id, "brick");
      addValue(item.thickness + "-BRICK", "시멘트 벽돌 자재 수량", "매", c.brickQty, "jojeok", b.id, "brick");
    });
    
    (state.takeoffs.oebu || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcOebu(item, project.decimals);
      addValue("OB-" + (item.finId || item.name), item.name, item.spec, c.netArea, "oebu", b.id, "oebu");
    });
    
    (state.takeoffs.gyedan || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcGyedan(item, project.decimals);
      if (item.nameFloor !== "f_none") addValue("FL-" + item.nameFloor, getMaterialName("floor", item.nameFloor) + " (계단바닥)", "㎡", c.totalFloor, "gyedan", b.id, "floor");
      if (item.nameWall !== "w_none") addValue("WL-" + item.nameWall, getMaterialName("wall", item.nameWall) + " (계단벽면)", "㎡", c.wallArea, "gyedan", b.id, "wall");
      if (item.nameCeil !== "c_none") addValue("CL-" + item.nameCeil, getMaterialName("ceil", item.nameCeil) + " (계단천장)", "㎡", c.ceilArea, "gyedan", b.id, "ceil");
    });
    
    (state.takeoffs.cheolgol || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcCheolgol(item, project.decimals);
      addValue("SG-" + item.name, item.spec, "TON", c.weightTon, "cheolgol", b.id, "steel");
    });
    
    (state.takeoffs.gaseol || []).filter(item => item.buildingId === b.id).forEach(item => {
      addValue("GS-" + item.name, item.name, item.spec, item.qty, "gaseol", b.id, "gaseol");
    });
    
    (state.takeoffs.togong || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcTogong(item, project.decimals);
      addValue("TG-" + item.name, item.name, item.spec, c.volume, "togong", b.id, "togong");
    });
    
    (state.takeoffs.gongyong || []).filter(item => item.buildingId === b.id).forEach(item => {
      const c = calcNeibu(item, project.decimals);
      if (item.finFloor !== "f_none") addValue("FL-" + item.finFloor, getMaterialName("floor", item.finFloor) + " (공용)", "바닥마감재", c.floorArea, "gongyong", b.id, "floor");
      if (item.finWall !== "w_none") addValue("WL-" + item.finWall, getMaterialName("wall", item.finWall) + " (공용)", "벽마감재", c.wallNet, "gongyong", b.id, "wall");
      if (item.finCeil !== "c_none") addValue("CL-" + item.finCeil, getMaterialName("ceil", item.finCeil) + " (공용)", "천장마감재", c.ceilArea, "gongyong", b.id, "ceil");
    });
  });
  return result;
}

function renderAggregationTab(project, building) {
  $("gridTitle").textContent = `프로젝트 전체 집계표 [${project.name}]`;
  $("gridCount").textContent = "";
  
  const cardsContainer = $("summaryCards");
  cardsContainer.innerHTML = `
    <div class="card excel clickable" onclick="setSubTab('trade')" style="grid-column: span 2; ${state.activeSubTab === "trade" ? "border-color:var(--excel-green); box-shadow:var(--shadow-md);" : ""}">
      <div class="card-lb">집계 분류 1</div><div class="card-val" style="font-size:15px;">공종별 집계표 (Trade Summary)</div><div class="card-unit">전체 자재 품목의 할증 계산 및 공종별 투입 물량 일람</div>
    </div>
    <div class="card excel clickable" onclick="setSubTab('building')" style="grid-column: span 2; ${state.activeSubTab === "building" ? "border-color:var(--excel-green); box-shadow:var(--shadow-md);" : ""}">
      <div class="card-lb">집계 분류 2</div><div class="card-val" style="font-size:15px;">동별 집계표 (Building Summary)</div><div class="card-unit">각 자재 품목의 동별(본관동, 공장동...) 배분 물량 일람</div>
    </div>`;
  
  window.setSubTab = (subtab) => { state.activeSubTab = subtab; renderActiveTab(); };
  const aggData = generateAggregationData(project);
  
  if (state.activeSubTab === "trade") {
    $("gridHeader").innerHTML = `
      <tr>
        <th>코드</th><th>품명</th><th>규격</th><th>단위</th><th class="num">순물량</th><th class="num">할증(%)</th><th class="num highlight-cell">할증포함</th>
        <th class="num">창호</th><th class="num">내부</th><th class="num">조적</th><th class="num">외부</th><th class="num">계단</th><th class="num">철골</th><th class="num">가설</th><th class="num">토공</th><th class="num">공용</th>
      </tr>`;
    const items = Object.values(aggData.byTrade);
    if (items.length === 0) {
      $("gridBody").innerHTML = `<tr><td colspan="16" class="empty-state">집계할 물량이 없습니다. 공종별 산출서에 데이터를 추가하세요.</td></tr>`;
    } else {
      $("gridBody").innerHTML = items.map(item => `
        <tr>
          <td><span class="badge badge-green">${item.code}</span></td><td><b>${item.name}</b></td><td class="muted">${item.spec}</td><td>${item.unit}</td>
          <td class="num">${fmt(item.qty)}</td><td class="num">${item.wasteRate}%</td><td class="num highlight-cell">${fmt(item.wasteQty)}</td>
          <td class="num">${item.trades.changho > 0 ? fmt(item.trades.changho) : "-"}</td>
          <td class="num">${item.trades.neibu > 0 ? fmt(item.trades.neibu) : "-"}</td>
          <td class="num">${item.trades.jojeok > 0 ? fmt(item.trades.jojeok) : "-"}</td>
          <td class="num">${item.trades.oebu > 0 ? fmt(item.trades.oebu) : "-"}</td>
          <td class="num">${item.trades.gyedan > 0 ? fmt(item.trades.gyedan) : "-"}</td>
          <td class="num">${item.trades.cheolgol > 0 ? fmt(item.trades.cheolgol) : "-"}</td>
          <td class="num">${item.trades.gaseol > 0 ? fmt(item.trades.gaseol) : "-"}</td>
          <td class="num">${item.trades.togong > 0 ? fmt(item.trades.togong) : "-"}</td>
          <td class="num">${item.trades.gongyong > 0 ? fmt(item.trades.gongyong) : "-"}</td>
        </tr>`).join("");
    }
  } else {
    const bList = state.buildings.filter(b => b.projectId === project.id);
    let bHeaders = bList.map(b => `<th class="num">${b.name}</th>`).join("");
    $("gridHeader").innerHTML = `<tr><th>코드</th><th>품명</th><th>규격</th><th>단위</th><th class="num highlight-cell">합계 물량</th>${bHeaders}<th>비고</th></tr>`;
    
    const items = Object.values(aggData.byBuilding);
    if (items.length === 0) {
      $("gridBody").innerHTML = `<tr><td colspan="${5 + bList.length}" class="empty-state">집계할 물량이 없습니다.</td></tr>`;
    } else {
      $("gridBody").innerHTML = items.map(item => {
        let bCells = bList.map(b => `<td class="num">${item.buildings[b.id] > 0 ? fmt(item.buildings[b.id]) : "-"}</td>`).join("");
        return `<tr><td><span class="badge badge-green">${item.code}</span></td><td><b>${item.name}</b></td><td class="muted">${item.spec}</td><td>${item.unit}</td><td class="num highlight-cell">${fmt(item.qty)}</td>${bCells}<td class="muted">동별 분할물량</td></tr>`;
      }).join("");
    }
  }
  $("bottomSummaryPanel").classList.add("hidden");
}

function exportToExcel() {
  const project = getActiveProject();
  if (!project) return alert("프로젝트가 지정되지 않았습니다.");
  const wb = XLSX.utils.book_new();
  const aggData = generateAggregationData(project);
  
  // 1. 공종별집계표
  const tradeAOA = [
    ["공 종 별 집 계 표"],
    [`[ ${project.name} ]`],
    ["코드", "품명", "규격", "단위", "물량", "할증(%)", "물량(할증포함)", "창호물량", "내부물량", "조적물량", "외부물량", "계단물량", "철골물량", "가설물량", "토공물량", "공용물량"]
  ];
  Object.values(aggData.byTrade).forEach(item => {
    tradeAOA.push([
      item.code, item.name, item.spec, item.unit, item.qty, item.wasteRate, item.wasteQty,
      item.trades.changho || 0, item.trades.neibu || 0, item.trades.jojeok || 0, item.trades.oebu || 0,
      item.trades.gyedan || 0, item.trades.cheolgol || 0, item.trades.gaseol || 0, item.trades.togong || 0,
      item.trades.gongyong || 0
    ]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tradeAOA), "공종별집계표");
  
  // 2. 동별집계표
  const bList = state.buildings.filter(b => b.projectId === project.id);
  const bNames = bList.map(b => b.name);
  const buildingAOA = [
    ["동 별 집 계 표"],
    [`[ ${project.name} ]`],
    ["코드", "품명", "규격", "단위", "합계", ...bNames, "비고"]
  ];
  Object.values(aggData.byBuilding).forEach(item => {
    const row = [item.code, item.name, item.spec, item.unit, item.qty];
    bList.forEach(b => row.push(item.buildings[b.id] || 0));
    row.push("동별 분할");
    buildingAOA.push(row);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildingAOA), "동별집계표");
  
  // 3. 개별 공종 산출서들
  const trades = ["changho", "neibu", "jojeok", "oebu", "gyedan", "cheolgol", "gaseol", "togong", "gongyong"];
  trades.forEach(tKey => {
    const list = (state.takeoffs[tKey] || []).filter(item => {
      const b = state.buildings.find(bl => bl.id === item.buildingId);
      return b && b.projectId === project.id;
    });
    
    let wsAOA = [];
    if (tKey === "changho") {
      wsAOA.push(["창 호 산 출 서"], [`[ ${project.name} ]`], ["부위", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcChangho(item, project.decimals);
        wsAOA.push([`창호명 : ${item.name}`, `가로:${item.W}`, `세로:${item.H}`, `수량:${item.count}`, `구분:${item.dwType}`]);
        wsAOA.push(["본체", item.name, `${item.W}x${item.H}`, "EA", `가로x세로x수량`, c.totalArea]);
        wsAOA.push(["부자재", "창호주위 발포우레탄 충전", "10m 이하", "M", "둘레 보정", c.foam]);
        wsAOA.push(["부자재", "수밀코킹", "삼각 10mm", "M", "양면 코킹", c.silicone]);
      });
    } else if (tKey === "neibu" || tKey === "gongyong") {
      wsAOA.push(["내 부 산 출 서"], [`[ ${project.name} ]`], ["실명/부위", "층", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcNeibu(item, project.decimals);
        wsAOA.push([`실명 : ${item.name}`, `수량:${item.count}`, `규격:${item.W}x${item.L}x${item.H}`]);
        if (item.finFloor !== "f_none") wsAOA.push(["바닥", item.floor, getMaterialName("floor", item.finFloor), "㎡", "W * L * count", c.floorArea]);
        if (item.finWall !== "w_none") wsAOA.push(["벽체", item.floor, getMaterialName("wall", item.finWall), "㎡", "(둘레 * H - 공제) * count", c.wallNet]);
        if (item.finCeil !== "c_none") wsAOA.push(["천장", item.floor, getMaterialName("ceil", item.finCeil), "㎡", "W * L * count", c.ceilArea]);
        if (item.base) wsAOA.push(["걸레받이", item.floor, "걸레받이 몰딩", "M", "(둘레 - 문폭) * count", c.baseLen]);
        if (item.mold) wsAOA.push(["몰딩", item.floor, "천장 몰딩", "M", "둘레 * count", c.moldLen]);
      });
    } else if (tKey === "jojeok") {
      wsAOA.push(["조 적 산 출 서"], [`[ ${project.name} ]`], ["벽체명", "층", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcJojeok(item, project.decimals);
        wsAOA.push([item.wallName, item.floor, getMaterialName("jojeok", item.thickness), "㎡", `(가로 ${item.W}*H ${item.H} - 공제)*${item.count}`, c.netArea]);
        wsAOA.push(["벽돌자재", item.floor, "시멘트벽돌", "매", `순면적 ${c.netArea}*매수계수`, c.brickQty]);
      });
    } else if (tKey === "oebu") {
      wsAOA.push(["외 부 산 출 서"], [`[ ${project.name} ]`], ["측면", "품명", "규격", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcOebu(item, project.decimals);
        wsAOA.push([item.side, item.name, item.spec, "㎡", `(W ${item.W} * H ${item.H} - 공제)*${item.count}`, c.netArea]);
      });
    } else if (tKey === "gyedan") {
      wsAOA.push(["계 단 산 출 서"], [`[ ${project.name} ]`], ["계단명", "구간", "부위", "단위", "산식", "물량"]);
      list.forEach(item => {
        const c = calcGyedan(item, project.decimals);
        wsAOA.push([item.name, item.floor, `단수:${item.steps}단`]);
        wsAOA.push([item.name, item.floor, "디딤판 마감", "㎡", "단수*가로*세로 + 참", c.totalFloor]);
        wsAOA.push([item.name, item.floor, "벽체 마감", "㎡", "옆판 도장", c.wallArea]);
      });
    } else if (tKey === "cheolgol") {
      wsAOA.push(["철 골 산 출 서"], [`[ ${project.name} ]`], ["부재명", "규격", "단위", "단위중량(kg/m)", "길이(m)", "수량", "총중량(TON)"]);
      list.forEach(item => {
        const c = calcCheolgol(item, project.decimals);
        wsAOA.push([item.name, item.spec, "TON", item.unitWeight, item.length, item.count, c.weightTon]);
      });
    } else if (tKey === "gaseol") {
      wsAOA.push(["가 설 산 출 서"], [`[ ${project.name} ]`], ["항목명", "규격", "단위", "산식", "수량"]);
      list.forEach(item => wsAOA.push([item.name, item.spec, item.unit, item.formula || "직접", item.qty]));
    } else if (tKey === "togong") {
      wsAOA.push(["토 공 산 출 서"], [`[ ${project.name} ]`], ["작업분류", "규격", "단위", "산식", "체적(㎥)"]);
      list.forEach(item => {
        const c = calcTogong(item, project.decimals);
        wsAOA.push([item.name, item.spec, item.unit, item.W ? "W*L*D*count" : "수동", c.volume]);
      });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsAOA), tabToName(tKey) + "산출서");
  });
  
  XLSX.writeFile(wb, `${project.name}_마감산출서.xlsx`);
}

function renderActiveTab() {
  renderSidebarForm();
  const tab = state.activeTab;
  const project = getActiveProject();
  const building = getActiveBuilding();
  
  $("summaryCards").innerHTML = "";
  $("bottomSummaryPanel").classList.remove("hidden");
  
  if (tab === "summary") {
    renderAggregationTab(project, building);
  } else {
    renderTradeTakeoffTab(tab, project, building);
  }
}

function renderTradeTakeoffTab(tab, project, building) {
  const gridTitle = $("gridTitle");
  const gridCount = $("gridCount");
  const gridHeader = $("gridHeader");
  const gridBody = $("gridBody");
  
  if (!building) {
    gridTitle.textContent = `${tabToName(tab)} 산출 상세 목록`;
    gridCount.textContent = "";
    gridHeader.innerHTML = "";
    gridBody.innerHTML = `<tr><td colspan="20" class="empty-state">선택된 동이 없습니다. 동개요를 먼저 등록하세요.</td></tr>`;
    $("bottomSummaryWrap").innerHTML = `<p class="empty-state">동을 선택해야 집계가 표시됩니다.</p>`;
    return;
  }
  
  gridTitle.textContent = `${building.name} — ${tabToName(tab)} 산출 상세 목록`;
  
  const list = (state.takeoffs[tab] || []).filter(item => item.buildingId === building.id);
  gridCount.textContent = `(총 ${list.length}건)`;
  
  let headerHtml = "";
  let bodyHtml = "";
  
  if (list.length === 0) {
    if (tab === "changho") {
      headerHtml = `<tr><th>창호코드</th><th>창호명</th><th>구분</th><th>가로 W(m)</th><th>세로 H(m)</th><th>수량</th><th>면적(㎡)</th><th>벽공제</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "neibu" || tab === "gongyong") {
      headerHtml = `<tr><th>층</th><th>실명</th><th>규격 (W×L×H)</th><th>실수량</th><th>바닥(㎡)</th><th>벽체(㎡)</th><th>천장(㎡)</th><th>걸레받이(m)</th><th>몰딩(m)</th><th class="center">관리</th></tr>`;
    } else if (tab === "jojeok") {
      headerHtml = `<tr><th>층</th><th>벽체명</th><th>가로(m)</th><th>높이(m)</th><th>수량</th><th>두께</th><th>순면적(㎡)</th><th>벽돌수량(매)</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "oebu") {
      headerHtml = `<tr><th>측면</th><th>외벽자재</th><th>규격</th><th>가로(m)</th><th>높이(m)</th><th>개소</th><th>공제면적</th><th>순면적(㎡)</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "gyedan") {
      headerHtml = `<tr><th>계단명</th><th>구간</th><th>규격 (W×L)</th><th>단수</th><th>참면적(㎡)</th><th>수량</th><th>계단바닥(㎡)</th><th>계단벽체(㎡)</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "cheolgol") {
      headerHtml = `<tr><th>부재명</th><th>규격/형상</th><th>단위중량(kg/m)</th><th>길이(m)</th><th>수량</th><th>총중량(TON)</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "gaseol") {
      headerHtml = `<tr><th>항목명</th><th>규격</th><th>단위</th><th>수량</th><th>산식</th><th>비고</th><th class="center">관리</th></tr>`;
    } else if (tab === "togong") {
      headerHtml = `<tr><th>작업분류</th><th>규격</th><th>규격 (W×L×D)</th><th>수량</th><th>체적(㎥)</th><th>비고</th><th class="center">관리</th></tr>`;
    }
    gridHeader.innerHTML = headerHtml;
    gridBody.innerHTML = `<tr><td colspan="20" class="empty-state">해당 동에 등록된 산출 데이터가 없습니다. 좌측 폼에서 입력해 저장하세요.</td></tr>`;
    renderTradeSummary(tab, [], project);
    return;
  }
  
  if (tab === "changho") {
    headerHtml = `<tr><th>창호코드</th><th>창호명</th><th>구분</th><th>가로 W(m)</th><th>세로 H(m)</th><th>수량</th><th>면적(㎡)</th><th>벽공제</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcChangho(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td><span class="badge badge-gray">${item.code || ''}</span></td>
          <td><b>${item.name}</b></td>
          <td>${item.dwType}</td>
          <td class="num">${fmt(item.W)}</td>
          <td class="num">${fmt(item.H)}</td>
          <td class="num">${item.count}</td>
          <td class="num highlight-cell">${fmt(c.totalArea)}</td>
          <td class="center">${item.isDeducted ? 'Y' : 'N'}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "neibu" || tab === "gongyong") {
    headerHtml = `<tr><th>층</th><th>실명</th><th>규격 (W×L×H)</th><th>실수량</th><th>바닥(㎡)</th><th>벽체(㎡)</th><th>천장(㎡)</th><th>걸레받이(m)</th><th>몰딩(m)</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcNeibu(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td>${item.floor}</td>
          <td><b>${item.name}</b></td>
          <td class="muted">${fmt(item.W, 1)}×${fmt(item.L, 1)}×${fmt(item.H, 1)}</td>
          <td class="num">${item.count}</td>
          <td class="num">${fmt(c.floorArea)}</td>
          <td class="num">${fmt(c.wallNet)}</td>
          <td class="num">${fmt(c.ceilArea)}</td>
          <td class="num">${fmt(c.baseLen)}</td>
          <td class="num">${fmt(c.moldLen)}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "jojeok") {
    headerHtml = `<tr><th>층</th><th>벽체명</th><th>가로(m)</th><th>높이(m)</th><th>수량</th><th>두께</th><th>순면적(㎡)</th><th>벽돌수량(매)</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcJojeok(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td>${item.floor}</td>
          <td><b>${item.wallName}</b></td>
          <td class="num">${fmt(item.W)}</td>
          <td class="num">${fmt(item.H)}</td>
          <td class="num">${item.count}</td>
          <td>${getMaterialName("jojeok", item.thickness)}</td>
          <td class="num highlight-cell">${fmt(c.netArea)}</td>
          <td class="num">${c.brickQty.toLocaleString()}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "oebu") {
    headerHtml = `<tr><th>측면</th><th>외벽자재</th><th>규격</th><th>가로(m)</th><th>높이(m)</th><th>개소</th><th>공제면적</th><th>순면적(㎡)</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcOebu(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td>${item.side}</td>
          <td><b>${item.name}</b></td>
          <td class="muted">${item.spec}</td>
          <td class="num">${fmt(item.W)}</td>
          <td class="num">${fmt(item.H)}</td>
          <td class="num">${item.count}</td>
          <td class="num">${fmt(item.deductArea)}</td>
          <td class="num highlight-cell">${fmt(c.netArea)}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "gyedan") {
    headerHtml = `<tr><th>계단명</th><th>구간</th><th>규격 (W×L)</th><th>단수</th><th>참면적(㎡)</th><th>수량</th><th>계단바닥(㎡)</th><th>계단벽체(㎡)</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcGyedan(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td><b>${item.name}</b></td>
          <td>${item.floor}</td>
          <td class="muted">${fmt(item.treadW)}×${fmt(item.treadL)}</td>
          <td class="num">${item.steps}</td>
          <td class="num">${fmt(item.landingArea)}</td>
          <td class="num">${item.count}</td>
          <td class="num highlight-cell">${fmt(c.totalFloor)}</td>
          <td class="num">${fmt(c.wallArea)}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "cheolgol") {
    headerHtml = `<tr><th>부재명</th><th>규격/형상</th><th>단위중량(kg/m)</th><th>길이(m)</th><th>수량</th><th>총중량(TON)</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcCheolgol(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td><b>${item.name}</b></td>
          <td>${item.spec}</td>
          <td class="num">${fmt(item.unitWeight, 1)}</td>
          <td class="num">${fmt(item.length)}</td>
          <td class="num">${item.count}</td>
          <td class="num highlight-cell">${fmt(c.weightTon, 3)}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "gaseol") {
    headerHtml = `<tr><th>항목명</th><th>규격</th><th>단위</th><th>수량</th><th>산식</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td><b>${item.name}</b></td>
          <td>${item.spec}</td>
          <td class="center">${item.unit}</td>
          <td class="num highlight-cell">${fmt(item.qty)}</td>
          <td class="muted">${item.formula || ''}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  } else if (tab === "togong") {
    headerHtml = `<tr><th>작업분류</th><th>규격</th><th>규격 (W×L×D)</th><th>수량</th><th>체적(㎥)</th><th>비고</th><th class="center">관리</th></tr>`;
    bodyHtml = list.map(item => {
      const c = calcTogong(item, project.decimals);
      return `
        <tr class="${state.editId === item.id ? 'editing-row' : ''}">
          <td><b>${item.name}</b></td>
          <td>${item.spec}</td>
          <td class="muted">${item.W ? `${fmt(item.W)}×${fmt(item.L)}×${fmt(item.D)}` : '수동입력'}</td>
          <td class="num">${item.count || 1}</td>
          <td class="num highlight-cell">${fmt(c.volume)}</td>
          <td class="muted">${item.notes || ''}</td>
          <td class="center">
            <button class="row-action-btn" onclick="editTakeoff('${item.id}')">수정</button>
            <button class="row-action-btn danger" onclick="deleteTakeoff('${item.id}')">삭제</button>
          </td>
        </tr>`;
    }).join("");
  }
  
  gridHeader.innerHTML = headerHtml;
  gridBody.innerHTML = bodyHtml;
  
  renderTradeSummary(tab, list, project);
}

// Edit & Delete handlers
window.editTakeoff = (id) => {
  state.editId = id;
  renderActiveTab();
};

window.deleteTakeoff = (id) => {
  if (!confirm("해당 데이터를 삭제하시겠습니까?")) return;
  const tab = state.activeTab;
  state.takeoffs[tab] = (state.takeoffs[tab] || []).filter(item => item.id !== id);
  renderActiveTab();
};

// ── 초기화 및 이벤트 리스너 바인딩 ─────────────────
document.addEventListener("DOMContentLoaded", () => {
  switchView("registry");

  $("btnNewProject").addEventListener("click", createProject);
  $("btnDeleteProject").addEventListener("click", deleteProject);
  $("btnSaveProject").addEventListener("click", saveProject);
  $("btnOpenProject").addEventListener("click", openProject);
  $("btnBackToRegistry").addEventListener("click", () => switchView("registry"));
  $("btnExportExcel").addEventListener("click", exportToExcel);

  $("btnAddBuilding").addEventListener("click", addBuilding);

  $("btnSubmit").addEventListener("click", handleFormSubmit);
  $("btnCancel").addEventListener("click", handleFormCancel);

  $("txtSearch").addEventListener("input", (e) => renderProjectList(e.target.value));
  $("searchType").addEventListener("change", () => renderProjectList($("txtSearch").value));

  document.querySelectorAll(".btab").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const targetTab = e.currentTarget.getAttribute("data-btab");
      state.activeRegistryTab = targetTab;
      
      document.querySelectorAll(".btab").forEach(b => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      
      document.querySelectorAll(".btab-content").forEach(panel => {
        if (panel.id === `tabContent_${targetTab}`) {
          panel.classList.remove("hidden");
        } else {
          panel.classList.add("hidden");
        }
      });
    });
  });

  document.querySelectorAll("#mainTabs .tab-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const tab = e.currentTarget.getAttribute("data-tab");
      state.activeTab = tab;
      
      document.querySelectorAll("#mainTabs .tab-btn").forEach(b => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      
      renderActiveTab();
    });
  });

  $("selBuilding").addEventListener("change", (e) => {
    state.currentBuildingId = e.target.value;
    renderActiveTab();
  });

  const fields = [
    { id: "regPCode", key: "code" },
    { id: "regPName", key: "name" },
    { id: "regPDate", key: "date" },
    { id: "regPAuthor", key: "author" },
    { id: "regPDesigner", key: "designer" },
    { id: "regPBuildingArea", key: "buildingArea", type: "number" },
    { id: "regPGrossArea", key: "grossArea", type: "number" },
    { id: "regPHeight", key: "height", type: "number" },
    { id: "regPLocation", key: "location" },
    { id: "regPPeriod", key: "period" },
    { id: "regPClient", key: "client" },
    { id: "regPExterior", key: "exterior" },
    { id: "regPStructure", key: "structure" },
    { id: "regPDecimals", key: "decimals" },
    { id: "regPNotes", key: "notes" }
  ];

  fields.forEach(field => {
    $(field.id).addEventListener("input", (e) => {
      const project = getActiveProject();
      if (project) {
        let val = e.target.value;
        if (field.type === "number") val = parseFloat(val) || 0;
        project[field.key] = val;
        
        if (field.key === "code") {
          const listPCode = $("listPCode");
          if (listPCode) listPCode.value = val;
        }
        if (field.key === "name") {
          const listPName = $("listPName");
          if (listPName) listPName.value = val;
        }
      }
    });
  });
});
