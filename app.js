(function () {
  const T = window.TEAMS;
  const $ = (id) => document.getElementById(id);
  let ME = localStorage.getItem("kbo_team");
  if (!T[ME]) ME = "DOO";
  let GAMES = [], byDate = {}, minM = 2, maxM = 9, curM = 2;

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const today = new Date();
  const todayStr = ymd(today.getFullYear(), today.getMonth(), today.getDate());

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // 선택한 팀의 경기만 골라서 준비 (schedule.js 는 전 구단 목록이라 가벼움, 상세 기록은 경기를 열 때 1개씩 로드)
  function setTeam(code) {
    ME = code;
    localStorage.setItem("kbo_team", code);
    GAMES = (window.SCHEDULE || [])
      .filter((s) => s.home === ME || s.away === ME)
      .map((s) => ({ ...s, status: "final", total: { away: { r: s.ar }, home: { r: s.hr } } }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    byDate = {};
    GAMES.forEach((g) => (byDate[g.date] = byDate[g.date] || []).push(g));
    const first = GAMES[0] ? GAMES[0].date : "2026-03-28";
    const last = GAMES[GAMES.length - 1] ? GAMES[GAMES.length - 1].date : "2026-10-31";
    minM = +first.slice(5, 7) - 1; maxM = +last.slice(5, 7) - 1;
    curM = clamp(today.getFullYear() === 2026 ? today.getMonth() : minM, minM, maxM);
    document.documentElement.style.setProperty("--navy", T[ME].color);
    document.title = "야구보자";
  }

  // 경기 상세 기록 지연 로딩: data/game/<id>.js 를 그 경기를 열 때만 불러옴
  const detailLoads = {};
  function loadDetail(g) {
    if (g.batters) return Promise.resolve(g);
    if (!detailLoads[g.id]) {
      detailLoads[g.id] = new Promise((resolve, reject) => {
        // 네트워크가 잠깐 끊겨도 최대 3번까지 다시 시도한다
        const attempt = (n) => {
          const s = document.createElement("script");
          s.src = "data/game/" + g.id + ".js" + (n ? "?r=" + Date.now() : "");
          s.onload = () => {
            if (window.GAME_DATA && window.GAME_DATA[g.id]) { Object.assign(g, window.GAME_DATA[g.id]); resolve(g); }
            else if (n < 2) { s.remove(); setTimeout(() => attempt(n + 1), 400); }
            else { delete detailLoads[g.id]; reject(new Error("no data " + g.id)); }
          };
          s.onerror = () => {
            s.remove();
            if (n < 2) setTimeout(() => attempt(n + 1), 400 * (n + 1));
            else { delete detailLoads[g.id]; reject(new Error("load fail " + g.id)); }
          };
          document.head.appendChild(s);
        };
        attempt(0);
      });
    }
    return detailLoads[g.id];
  }

  // ----- 헬퍼 -----
  function emblem(code, size) {
    const t = T[code];
    const fs = Math.round(size * (t.short.length > 2 ? 0.28 : 0.38));
    const fb = `<span class="fb" style="font-size:${fs}px">${t.short}</span>`;
    const inner = t.logo ? `<img src="${t.logo}" alt="${t.name}" onerror="this.parentNode.style.background='${t.color}';this.outerHTML=this.parentNode.dataset.fb">` : fb;
    return `<span class="emblem" title="${t.name}" data-fb='${fb}' style="width:${size}px;height:${size}px;background:${t.logo ? "#fff" : t.color};color:${t.text}">${inner}</span>`;
  }
  function result(g) {
    if (g.status !== "final") return null;
    const my = g.home === ME ? g.total.home.r : g.total.away.r;
    const op = g.home === ME ? g.total.away.r : g.total.home.r;
    return my > op ? "W" : my < op ? "L" : "D";
  }
  const RES_KO = { W: "승", L: "패", D: "무" };
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];

  // 네이버 포지션 표기 → 영문. 여러 글자("주좌" 등)는 경기 중 맡은 포지션 순서라서 글자마다 칸을 나눠 보여줌
  const POSMAP = { 포: "C", 一: "1B", 二: "2B", 三: "3B", 유: "SS", 좌: "LF", 중: "CF", 우: "RF", 지: "DH", 투: "P", 타: "PH", 주: "PR" };
  const posCells = (s) => `<span class="poss">${[...String(s || "")].map((ch) => `<span class="pos">${POSMAP[ch] || ch}</span>`).join("")}</span>`;

  // ----- 직관 기록 저장 (브라우저 localStorage) -----
  const lsKey = () => "att2026_" + ME; // 팀별로 따로 저장
  const loadAtt = () => {
    try {
      let v = JSON.parse(localStorage.getItem(lsKey()));
      if (!v && ME === "DOO") v = JSON.parse(localStorage.getItem("doosan2026_attended")); // 이전 두산 버전 기록 이어받기
      return v || [];
    } catch (e) { return []; }
  };
  const saveAtt = (a) => localStorage.setItem(lsKey(), JSON.stringify(a));
  const isAtt = (id) => loadAtt().includes(id);
  function toggleAtt(id) {
    const a = loadAtt(), i = a.indexOf(id);
    if (i >= 0) {
      a.splice(i, 1);
      try { const inf = JSON.parse(localStorage.getItem("attinfo2026_" + ME)) || {}; delete inf[id]; localStorage.setItem("attinfo2026_" + ME, JSON.stringify(inf)); } catch (e) {}
      try { const ph = JSON.parse(localStorage.getItem("attphoto2026_" + ME)) || {}; delete ph[id]; localStorage.setItem("attphoto2026_" + ME, JSON.stringify(ph)); } catch (e) {}
    } else a.push(id);
    saveAtt(a);
  }

  // ----- 달력 -----
  function renderCalendar() {
    const y = 2026;
    $("monthTitle").textContent = `${y}년 ${curM + 1}월`;
    $("prevMonth").disabled = curM <= minM;
    $("nextMonth").disabled = curM >= maxM;

    const firstDow = new Date(y, curM, 1).getDay();
    const days = new Date(y, curM + 1, 0).getDate();
    let html = "";
    for (let i = 0; i < firstDow; i++) html += `<div class="cell empty"></div>`;
    let w = 0, l = 0, d = 0;
    for (let day = 1; day <= days; day++) {
      const ds = ymd(y, curM, day);
      const gs = byDate[ds];
      const cls = ds === todayStr ? " today" : "";
      if (!gs) { html += `<div class="cell noGame${cls}"><span class="day">${day}</span></div>`; continue; }
      const g = gs[0];
      const isHome = g.home === ME;
      const opp = isHome ? g.away : g.home;
      const r = result(g);
      if (r === "W") w++; else if (r === "L") l++; else if (r === "D") d++;
      const my = isHome ? (g.total && g.total.home.r) : (g.total && g.total.away.r);
      const op = isHome ? (g.total && g.total.away.r) : (g.total && g.total.home.r);
      html += `<div class="cell game ${isHome ? "home" : "away"}${cls}" data-id="${g.id}" tabindex="0" role="button" aria-label="${ds} ${T[opp].short}전">
        <span class="day">${day}</span>
        ${r ? `<span class="res ${r}">${RES_KO[r]}</span>` : ""}
        <span class="emblem-wrap">${emblem(opp, 38)}</span>
        ${r ? `<span class="score">${my} : ${op}</span>` : `<span class="time">${g.time}</span>`}
        <span class="where">${g.stadium}</span>
      </div>`;
    }
    $("calGrid").innerHTML = html;
    const played = w + l + d;
    $("monthSummary").innerHTML = played
      ? `이달 <b>${played}</b>경기 · <b>${w}승 ${l}패${d ? " " + d + "무" : ""}</b>`
      : "이달 예정된 경기";
  }

  $("prevMonth").onclick = () => goMonth(-1);
  $("nextMonth").onclick = () => goMonth(1);
  // 달력도 좌우로 밀거나 ← → 키로 달을 넘김
  const goMonth = (d) => {
    const n = curM + d;
    if (n < minM || n > maxM) return;
    curM = n; renderCalendar();
    const b = $("calGrid"); // 밀리는 방향으로 슬라이드 효과
    b.classList.remove("slide-l", "slide-r"); void b.offsetWidth;
    b.classList.add(d > 0 ? "slide-l" : "slide-r");
  };
  // 폰(터치)은 touch 이벤트, 마우스는 pointer 이벤트로 처리 (폰 브라우저가 pointer 제스처를 가로채는 경우 대비)
  let swipe = null;
  const swStart = (x, y) => { swipe = { x, y }; };
  const swEnd = (x, y) => {
    if (!swipe) return;
    const dx = x - swipe.x, dy = y - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) goMonth(dx < 0 ? 1 : -1); // 왼쪽으로 밀면 다음 달
  };
  const cv = $("calendarView");
  cv.addEventListener("touchstart", (e) => { const t = e.touches[0]; swStart(t.clientX, t.clientY); }, { passive: true });
  cv.addEventListener("touchend", (e) => { const t = e.changedTouches[0]; swEnd(t.clientX, t.clientY); }, { passive: true });
  cv.addEventListener("touchcancel", () => { swipe = null; }, { passive: true });
  cv.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") swStart(e.clientX, e.clientY); });
  cv.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") swEnd(e.clientX, e.clientY); });
  document.addEventListener("keydown", (e) => {
    if ($("calendarView").hidden || e.target.closest("input,textarea,select")) return;
    if (e.key === "ArrowRight") goMonth(1);
    if (e.key === "ArrowLeft") goMonth(-1);
  });
  $("calGrid").addEventListener("click", (e) => {
    const c = e.target.closest(".cell.game");
    if (c) location.hash = "#/game/" + c.dataset.id;
  });
  $("calGrid").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const c = e.target.closest(".cell.game");
      if (c) { e.preventDefault(); location.hash = "#/game/" + c.dataset.id; }
    }
  });

  // ----- 경기 상세 -----
  function renderGame(g) {
    const dt = new Date(g.date + "T00:00:00");
    const r = result(g);
    const t = g.total;
    $("gameHead").innerHTML = `
      <div class="meta">${g.date.replace(/-/g, ".")} (${DOW[dt.getDay()]}) ${g.time} · ${g.stadium}</div>
      <div class="vs">
        <div class="side">${emblem(g.away, 56)}<b>${T[g.away].short}</b><span class="tag">원정</span></div>
        <div class="big">${t ? t.away.r : "-"} <small>:</small> ${t ? t.home.r : "-"}</div>
        <div class="side">${emblem(g.home, 56)}<b>${T[g.home].short}</b><span class="tag">홈</span></div>
      </div>
      ${r ? `<div class="meta" style="margin:10px 0 0">${T[ME].short} ${RES_KO[r]}</div>` : `<div class="meta" style="margin:10px 0 0">경기 예정</div>`}`;

    // 페이지 0 : 스코어 + 라인업
    if (g.status !== "final") {
      $("page0").innerHTML = `<div class="card empty-note">경기 시작 전입니다.<br>경기가 끝나면 스코어와 라인업이 표시됩니다.</div>`;
      $("page1").innerHTML = `<div class="card empty-note">아직 선수 기록이 없습니다.</div>`;
      return;
    }
    const N = Math.max(9, g.inning.away.length, g.inning.home.length);
    const innHead = Array.from({ length: N }, (_, i) => `<th>${i + 1}</th>`).join("");
    const row = (side) => {
      const cells = Array.from({ length: N }, (_, i) => {
        const v = g.inning[side][i];
        if (v === undefined) return `<td class="zero">${side === "home" && i === 8 && i === g.inning.home.length ? "X" : "-"}</td>`;
        return `<td class="${v ? "" : "zero"}">${v}</td>`;
      }).join("");
      return `<tr><td>${T[g[side]].short}</td>${cells}<td class="rhe">${t[side].r}</td><td class="rhe">${t[side].h}</td><td class="rhe">${t[side].e}</td><td class="rhe">${t[side].b}</td></tr>`;
    };
    const lineup = (side) => `
      <div class="card">
        <div class="tname">${emblem(g[side], 24)} ${T[g[side]].name}</div>
        <table><thead><tr><th>타순</th><th>포지션</th><th class="nm">선수</th></tr></thead><tbody>
        ${g.lineup[side].map((p) => `<tr><td>${p.order}</td><td>${posCells(p.pos)}</td><td class="nm">${p.name}</td></tr>`).join("")}
        </tbody></table>
      </div>`;
    $("page0").innerHTML = `
      <div id="playBox"></div>
      <div class="card"><h3>이닝별 스코어</h3><div class="tbl-wrap"><table class="score-tbl">
        <thead><tr><th>팀</th>${innHead}<th>R</th><th>H</th><th>E</th><th>B</th></tr></thead>
        <tbody>${row("away")}${row("home")}</tbody></table></div></div>
      <h3 style="margin:14px 2px 8px">라인업</h3>
      <div class="lineups">${lineup("away")}${lineup("home")}</div>`;

    if (window.PlayAnim) PlayAnim.mount($("playBox"), g);

    // 페이지 1 : 선수 기록 (팀 선택)
    mountRecords($("page1"), g);
  }

  // 선수 기록지(팀 선택 + 타자/투수 표). 경기 상세 페이지와 직관 페이지에서 같이 씀
  function mountRecords(box, g) {
    box.innerHTML = `
      <div class="team-switch">
        ${["away", "home"].map((s) => `<button data-side="${s}">${emblem(g[s], 22)} ${T[g[s]].short}</button>`).join("")}
      </div>
      <div class="records"></div>`;
    const rec = box.querySelector(".records");
    const showSide = (side) => {
      box.querySelectorAll(".team-switch button").forEach((b) => b.classList.toggle("active", b.dataset.side === side));
      // 대타 등으로 타순에 들어갔지만 타석에 서지 않은 투수 행은 표시하지 않음
      const bs = g.batters[side].filter((b) => !(b.pos === "투" && !b.ab && !b.bb && !b.r && !b.h && !b.rbi)), ps = g.pitchers[side];
      const seen = new Set();
      const isSub = bs.map((b) => (seen.has(b.order) ? true : (seen.add(b.order), false))); // 같은 타순의 두 번째부터 교체 출전
      const sum = (k) => bs.reduce((a, b) => a + b[k], 0);
      const avg = (b) => { // 마지막 경기 기준 시즌 타율로 통일
        const v = (window.LAST_AVG || {})[g[side] + ":" + b.name];
        const x = v != null ? v : b.avg;
        return x == null ? "-" : x.toFixed(3).replace(/^0/, "");
      };
      const NI = Math.max(9, ...bs.map((b) => b.inn.length));
      const innTh = Array.from({ length: NI }, (_, i) => `<th class="ir">${i + 1}</th>`).join("");
      const innTd = (b) => Array.from({ length: NI }, (_, i) => `<td class="ir">${b.inn[i] || ""}</td>`).join("");
      const notes = (g.notes || []).map((n) => `<tr><th>${n.how}</th><td class="nm" style="white-space:normal">${n.result}</td></tr>`).join("");
      rec.innerHTML = `
        <div class="card"><h3>타자 기록</h3><div class="tbl-wrap"><table class="bat-tbl">
          <thead><tr><th>타순</th><th>포지션</th><th class="nm">선수</th><th>타수</th><th>득점</th><th>안타</th><th>타점</th><th>볼넷</th><th>삼진</th><th>홈런</th><th>도루</th><th>시즌 타율</th>${innTh}</tr></thead>
          <tbody>${bs.map((b, i) => `<tr class="${isSub[i] ? "subrow" : ""}"><td class="ord">${isSub[i] ? '<span class="up" title="교체 출전">↑</span>' : b.order}</td><td>${posCells(b.pos)}</td><td class="nm">${b.name}</td><td>${b.ab}</td><td>${b.r}</td><td>${b.h}</td><td>${b.rbi}</td><td>${b.bb}</td><td>${b.so}</td><td>${b.hr}</td><td>${b.sb}</td><td>${avg(b)}</td>${innTd(b)}</tr>`).join("")}
          <tr class="sum"><td colspan="3">합계</td><td>${sum("ab")}</td><td>${sum("r")}</td><td>${sum("h")}</td><td>${sum("rbi")}</td><td>${sum("bb")}</td><td>${sum("so")}</td><td>${sum("hr")}</td><td>${sum("sb")}</td><td></td><td colspan="${NI}"></td></tr>
          </tbody></table></div></div>
        <div class="card"><h3>투수 기록</h3><div class="tbl-wrap"><table>
          <thead><tr><th class="nm">선수</th><th>결과</th><th>이닝</th><th>피안타</th><th>실점</th><th>자책</th><th>볼넷</th><th>삼진</th><th>타자</th><th>평균자책</th></tr></thead>
          <tbody>${ps.map((p) => `<tr><td class="nm">${p.name}</td><td>${p.dec ? `<span class="dec ${p.dec}">${p.dec}</span>` : "-"}</td><td>${p.ip}</td><td>${p.h}</td><td>${p.r}</td><td>${p.er}</td><td>${p.bb}</td><td>${p.so}</td><td>${p.bf}</td><td>${p.era}</td></tr>`).join("")}</tbody>
        </table></div></div>
        ${notes ? `<div class="card"><h3>경기 기록</h3><table class="notes"><tbody>${notes}</tbody></table></div>` : ""}`;
    };
    box.querySelectorAll(".team-switch button").forEach((b) => (b.onclick = () => showSide(b.dataset.side)));
    showSide(g.home === ME ? "home" : "away");
  }

  // ----- 페이저(좌우 넘기기) -----
  const pager = $("pager");
  const tabs = document.querySelectorAll(".pager-tabs button");
  const goPage = (i) => pager.scrollTo({ left: i * pager.clientWidth, behavior: "smooth" });
  tabs.forEach((b) => (b.onclick = () => goPage(+b.dataset.page)));
  pager.addEventListener("scroll", () => {
    const i = Math.round(pager.scrollLeft / pager.clientWidth);
    tabs.forEach((b, k) => b.classList.toggle("active", k === i));
  });
  document.addEventListener("keydown", (e) => {
    if ($("gameView").hidden || e.target.closest("input,textarea")) return;
    const i = Math.round(pager.scrollLeft / pager.clientWidth);
    if (e.key === "ArrowRight") goPage(Math.min(1, i + 1));
    if (e.key === "ArrowLeft") goPage(Math.max(0, i - 1));
    if (e.key === "Escape") location.hash = "#/calendar";
  });

  // ----- 직관 페이지 -----
  const attended = () => loadAtt().map((id) => GAMES.find((g) => g.id === id)).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));

  // ----- 직관 티켓 (날씨·자리·가격·메모) -----
  const infoKey = () => "attinfo2026_" + ME;
  const loadInfo = () => { try { return JSON.parse(localStorage.getItem(infoKey())) || {}; } catch (e) { return {}; } };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WEATHERS = [["☀️", "맑음"], ["☁️", "흐림"], ["🌧️", "비"]];
  const MAX_PHOTOS = 1;
  const photoKey = () => "attphoto2026_" + ME;
  const loadPhotos = () => { try { return JSON.parse(localStorage.getItem(photoKey())) || {}; } catch (e) { return {}; } };
  const wxOf = (v) => (WEATHERS.find((w) => v.weather && v.weather.startsWith(w[0])) || [])[0];
  const won = (n) => (n === "" || n == null ? "" : Number(n).toLocaleString("ko-KR") + "원");

  function photosHTML(id) {
    const ps = loadPhotos()[id] || [];
    return ps.map((src, i) => `<div class="tk-ph"><img src="${src}" alt="직관 사진"><button type="button" class="tk-phx" data-del="${i}" aria-label="사진 삭제">✕</button></div>`).join("")
      + (ps.length < MAX_PHOTOS ? `<button type="button" class="tk-add" id="tkAdd" aria-label="사진 추가">＋</button>` : "");
  }
  // 사진: 긴 변 1000px 이하로 줄여 JPEG로 저장 (브라우저 localStorage)
  function shrink(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1000 / Math.max(im.width, im.height));
        const c = document.createElement("canvas");
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL("image/jpeg", 0.8));
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(); };
      im.src = url;
    });
  }

  // 티켓 안쪽: 수정 모드(입력칸 + 저장 버튼) / 보기 모드(저장된 내용만, 메모·사진 없으면 가격까지만)
  function ticketInner(g, editing) {
    const v = loadInfo()[g.id] || {};
    const home = g.home === ME, opp = home ? g.away : g.home;
    const dt = new Date(g.date + "T00:00:00");
    const wsel = wxOf(v);
    const photos = (loadPhotos()[g.id] || []).length;
    const head = `<div class="tk-title"><span>⚾ ADMIT ONE</span>${editing
      ? `<button type="button" class="tk-save" data-act="save">저장</button>`
      : `<div class="tk-menu"><button type="button" class="tk-dots" data-act="menu" aria-label="메뉴" aria-haspopup="true">⋮</button>
          <div class="tk-pop" hidden><button type="button" data-act="edit">수정</button><button type="button" data-act="del" class="danger">삭제</button></div></div>`}</div>`;
    const game = `<div><div class="tk-game">${T[ME].short} vs ${T[opp].short}</div>
        <div class="tk-sub">${g.date.replace(/-/g, ".")} (${DOW[dt.getDay()]}) · ${g.stadium}</div></div>`;
    if (editing) {
      return `${head}
        <div class="tk-top">${game}
          <div class="tk-weather" role="radiogroup" aria-label="날씨">
            ${WEATHERS.map((w) => `<button type="button" class="wx${wsel === w[0] ? " on" : ""}" data-w="${w[0]}" title="${w[1]}" role="radio" aria-checked="${wsel === w[0]}">${w[0]}</button>`).join("")}
          </div>
        </div>
        <div class="tk-fields">
          <label>자리<input data-f="seat" type="text" maxlength="40" placeholder="예) 1루 레드석 203블록 5열" value="${esc(v.seat)}"></label>
          <label>가격<span class="won"><input data-f="price" type="number" min="0" step="500" inputmode="numeric" placeholder="0" value="${esc(v.price)}"><i>원</i></span></label>
          <label class="tk-memo">메모<textarea data-f="memo" rows="3" maxlength="300">${esc(v.memo)}</textarea></label>
        </div>
        <div class="tk-photos"><span class="tk-pl">사진</span><div class="tk-pgrid" id="tkPhotos">${photosHTML(g.id)}</div><input type="file" id="tkFile" accept="image/*" hidden></div>`;
    }
    return `${head}
        <div class="tk-top">${game}<div class="tk-weather view">${wsel ? `<span class="wx on">${wsel}</span>` : ""}</div></div>
        <div class="tk-fields view">
          <div class="vf"><span>자리</span><b>${esc(v.seat) || "-"}</b></div>
          <div class="vf"><span>가격</span><b>${won(v.price) || "-"}</b></div>
          ${v.memo ? `<div class="vf tk-memo"><span>메모</span><p>${esc(v.memo)}</p></div>` : ""}
        </div>
        ${photos ? `<div class="tk-photos"><div class="tk-pgrid"><div class="tk-ph"><img src="${loadPhotos()[g.id][0]}" alt="직관 사진"></div></div></div>` : ""}`;
  }
  function ticketHTML(g) {
    // 기록이 없어도 입력 화면을 바로 띄우지 않고 "-"로 보여준다 (⋮ → 수정으로 입력)
    return `<div class="ticket-wrap"><div class="ticket" id="ticket">${ticketInner(g, false)}</div></div>`;
  }
  function bindTicket(g) {
    const t = $("ticket");
    if (!t) return;
    const put = (f, val) => {
      const all = loadInfo();
      (all[g.id] || (all[g.id] = {}))[f] = val;
      localStorage.setItem(infoKey(), JSON.stringify(all));
    };
    const storePhotos = (all) => { try { localStorage.setItem(photoKey(), JSON.stringify(all)); return true; } catch (e) { alert("저장 공간이 부족해서 사진을 저장할 수 없어요."); return false; } };
    if (!document.__tkMenuBound) { document.__tkMenuBound = true; document.addEventListener("click", (e) => { if (!e.composedPath().some((n) => n.classList && n.classList.contains("tk-menu"))) document.querySelectorAll(".tk-pop").forEach((p) => (p.hidden = true)); }); }
    // 티켓이 다 내려온 뒤에는 잘림을 풀어서 ⋮ 팝업이 티켓 밖으로도 보이게 한다
    t.addEventListener("animationend", () => { t.parentElement.classList.add("done"); t.closest(".att-ticket-li").classList.add("done"); });
    const show = (editing) => { t.innerHTML = ticketInner(g, editing); };
    t.addEventListener("input", (e) => { const f = e.target.dataset.f; if (f) put(f, e.target.value); });
    t.addEventListener("click", (e) => {
      const wx = e.target.closest(".wx[data-w]");
      if (wx) {
        const on = !wx.classList.contains("on"); // 다시 누르면 선택 해제
        t.querySelectorAll(".wx").forEach((x) => { x.classList.toggle("on", on && x === wx); x.setAttribute("aria-checked", on && x === wx); });
        put("weather", on ? wx.dataset.w : "");
        return;
      }
      if (e.target.closest("#tkAdd")) { $("tkFile").click(); return; }
      const del = e.target.closest("[data-del]");
      if (del) {
        const all = loadPhotos();
        (all[g.id] || []).splice(+del.dataset.del, 1);
        storePhotos(all); $("tkPhotos").innerHTML = photosHTML(g.id); return;
      }
      const act = e.target.closest("[data-act]");
      if (act) {
        const a = act.dataset.act;
        if (a === "save") { put("saved", true); show(false); }
        else if (a === "edit") show(true);
        else if (a === "menu") { const pop = t.querySelector(".tk-pop"); const open = pop.hidden; pop.innerHTML = `<button type="button" data-act="edit">수정</button><button type="button" data-act="del" class="danger">삭제</button>`; pop.hidden = !open; }
        else if (a === "del") {
          // 브라우저 confirm 대신 팝업 안에서 한 번 더 확인
          t.querySelector(".tk-pop").innerHTML = `<div class="tk-ask">내역을<br>삭제할까요?</div><button type="button" data-act="delok" class="danger">삭제</button><button type="button" data-act="delno">취소</button>`;
        }
        else if (a === "delok") { toggleAtt(g.id); location.hash = "#/attend"; }
        else if (a === "delno") { const pop = t.querySelector(".tk-pop"); pop.innerHTML = `<button type="button" data-act="edit">수정</button><button type="button" data-act="del" class="danger">삭제</button>`; pop.hidden = true; }
      }
    });
    t.addEventListener("change", async (e) => {
      if (e.target.id !== "tkFile") return;
      const all = loadPhotos(), cur = all[g.id] || (all[g.id] = []), before = cur.length;
      for (const f of [...e.target.files]) {
        if (cur.length >= MAX_PHOTOS) break;
        try { cur.push(await shrink(f)); } catch (err) {}
      }
      e.target.value = "";
      if (!storePhotos(all)) cur.length = before;
      $("tkPhotos").innerHTML = photosHTML(g.id);
    });
  }
  function renderAttend(selId) {
    const list = attended();
    let w = 0, l = 0, d = 0, hw = 0, hl = 0, aw = 0, al = 0;
    list.forEach((g) => {
      const r = result(g), home = g.home === ME;
      if (r === "W") { w++; home ? hw++ : aw++; } else if (r === "L") { l++; home ? hl++ : al++; } else d++;
    });
    const pct = (x, y) => (x + y ? (x / (x + y)) * 100 : null);
    const rate = pct(w, l);
    const fmtP = (v) => (v == null ? "-" : v.toFixed(1) + "%");

    $("panelRate").innerHTML = `
      <h2 class="ph">직관 승률</h2>
      <div class="donut" style="--p:${rate == null ? 0 : rate}">
        <div class="donut-in"><b>${rate == null ? "-" : rate.toFixed(1)}<small>%</small></b><span>${list.length}경기 직관</span></div>
      </div>
      <div class="wld"><div><b>${w}</b><span>승</span></div><div><b>${l}</b><span>패</span></div><div><b>${d}</b><span>무</span></div></div>
      <table class="split"><tbody>
        <tr><th>홈 경기</th><td>${hw}승 ${hl}패</td><td>${fmtP(pct(hw, hl))}</td></tr>
        <tr><th>원정 경기</th><td>${aw}승 ${al}패</td><td>${fmtP(pct(aw, al))}</td></tr>
      </tbody></table>
      <p class="note">승률 = 승 ÷ (승+패), 무승부 제외</p>`;

    const items = list.map((g) => {
      const home = g.home === ME, opp = home ? g.away : g.home, r = result(g);
      const my = home ? g.total.home.r : g.total.away.r, op = home ? g.total.away.r : g.total.home.r;
      const dt = new Date(g.date + "T00:00:00");
      return `<li class="att-item ${g.id === selId ? "sel" : ""}" data-id="${g.id}" tabindex="0" role="button">
          <div class="ad">${g.date.slice(5).replace("-", ".")}<small>(${DOW[dt.getDay()]})</small></div>
          ${emblem(opp, 34)}
          <div class="am"><b>vs ${T[opp].short}</b><span>${home ? "홈" : "원정"} · ${g.stadium}</span></div>
          <div class="as">${my} : ${op}</div>
          <span class="res2 ${r}">${RES_KO[r]}</span>        </li>${g.id === selId ? `<li class="att-ticket-li">${ticketHTML(g)}</li>` : ""}`;
    }).join("");
    $("panelList").innerHTML = `
      <h2 class="ph">직관 기록 <small>${list.length}경기</small></h2>
      ${list.length ? `<ul class="att-list">${items}</ul>` : `<div class="empty-note">아직 직관 기록이 없어요.<br><a href="#/calendar">2026 일정·기록</a>에서 경기를 열고<br><b>직관</b> 버튼을 눌러 추가해 보세요.</div>`}`;

    const g = selId && list.find((x) => x.id === selId);
    if (g) bindTicket(g);
    const lay = $("attendLayout");
    if (g) {
      $("panelDetail").querySelector(".inner").innerHTML = `
        <div class="dh"><h2 class="ph">선수 기록</h2><button class="x" id="closeDetail" aria-label="닫기">✕</button></div>
        <div class="dsum">${emblem(g.away, 26)} <b>${T[g.away].short}</b> <span class="sc">${g.total.away.r} : ${g.total.home.r}</span> <b>${T[g.home].short}</b> ${emblem(g.home, 26)}
          <small>${g.date.replace(/-/g, ".")} · ${g.stadium}</small></div>
        <div class="dbody"></div>`;
      const box = $("panelDetail").querySelector(".dbody");
      box.innerHTML = '<div class="empty-note">불러오는 중...</div>';
      loadDetail(g).then(() => { if (box.isConnected) mountRecords(box, g); }).catch(() => { box.innerHTML = '<div class="empty-note">기록을 불러오지 못했어요.</div>'; });
      $("closeDetail").onclick = () => { location.hash = "#/attend"; };
      setTimeout(() => lay.classList.add("has-detail"), 40);
    } else {
      lay.classList.remove("has-detail");
    }
  }
  $("panelList").addEventListener("click", (e) => {
    const it = e.target.closest(".att-item");
    if (it) toggleOpen(it.dataset.id);
  });
  // 선택된 경기를 다시 누르면 티켓과 선수 기록을 닫는다
  function toggleOpen(id) {
    const m = location.hash.match(/^#\/attend\/(.+)$/);
    const cur = m && decodeURIComponent(m[1]);
    location.hash = cur === id ? "#/attend" : "#/attend/" + id;
  }
  $("panelList").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { const it = e.target.closest(".att-item"); if (it) { e.preventDefault(); toggleOpen(it.dataset.id); } }
  });

  // ----- 라우팅 -----
  let curGame = null;
  function syncAttendBtn() {
    const on = curGame && isAtt(curGame.id);
    const b = $("attendBtn");
    b.classList.toggle("on", !!on);
    b.textContent = on ? "✓ 직관 완료" : "+ 직관";
    b.title = on ? "누르면 직관 기록에서 삭제됩니다" : "직관 기록에 추가";
  }
  $("attendBtn").onclick = () => { if (curGame) { toggleAtt(curGame.id); syncAttendBtn(); } };
  $("backBtn").onclick = () => { location.hash = "#/calendar"; };

  function route() {
    const h = location.hash || "#/";
    const gm = h.match(/^#\/game\/(.+)$/);
    const am = h.match(/^#\/attend(?:\/(.+))?$/);
    const g = gm && GAMES.find((x) => x.id === decodeURIComponent(gm[1]));
    const isHome = h === "#/" || h === "#" || h === "";
    const view = g ? "game" : am ? "attend" : isHome ? "home" : "calendar"; // 첫 화면은 팀 선택
    document.body.classList.toggle("is-home", view === "home");
    $("homeView").hidden = view !== "home";
    if (view === "home") {
      $("calendarView").hidden = true; $("gameView").hidden = true; $("attendView").hidden = true;
      document.documentElement.style.setProperty("--navy", "#14182b");
      document.title = "야구보자";
      window.scrollTo(0, 0);
      return;
    }
    document.documentElement.style.setProperty("--navy", T[ME].color);
    $("calendarView").hidden = view !== "calendar";
    $("gameView").hidden = view !== "game";
    $("attendView").hidden = view !== "attend";
    document.querySelector("main").classList.toggle("wide", view === "attend");
    $("navAttend").classList.toggle("active", view === "attend");
    $("navCal").classList.toggle("active", view !== "attend");
    curGame = g || null;
    if (view === "game") {
      $("gameHead").innerHTML = '<div class="meta">불러오는 중...</div>';
      $("page0").innerHTML = ""; $("page1").innerHTML = "";
      loadDetail(g).then(() => { if (curGame === g) renderGame(g); })
        .catch(() => { if (curGame === g) $("gameHead").innerHTML = '<div class="meta">기록을 불러오지 못했어요.</div>'; });
      syncAttendBtn();
      pager.scrollLeft = 0;
      tabs.forEach((b, k) => b.classList.toggle("active", k === 0));
      window.scrollTo(0, 0);
    } else if (view === "calendar") {
      renderCalendar();
    } else {
      const id = am && am[1] ? decodeURIComponent(am[1]) : null;
      renderAttend(id && isAtt(id) ? id : null);
    }
  }
  // 팀 선택 (첫 화면의 카드)
  $("teamGrid").innerHTML = Object.keys(T).map((k) => `<button type="button" class="team-card" data-team="${k}" style="--tc:${T[k].color}">${emblem(k, 64)}<b>${T[k].name}</b></button>`).join("");
  $("teamGrid").addEventListener("click", (e) => {
    const b = e.target.closest(".team-card");
    if (!b) return;
    setTeam(b.dataset.team);
    sessionStorage.setItem("picked", "1"); // 팀을 고른 뒤에는 새로고침해도 첫 화면으로 돌아가지 않음
    location.hash = "#/calendar";
  });
  setTeam(ME);
  window.addEventListener("hashchange", route);
  // 새로 열었을 때(아직 팀을 안 골랐을 때)는 어떤 링크든 첫 화면부터. 고른 뒤 새로고침은 그 자리 유지
  if (!sessionStorage.getItem("picked")) history.replaceState(null, "", location.pathname + location.search + "#/");
  route();
})();







