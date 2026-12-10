import { todayLocalKey } from "../data/templates.js";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function parseKey(key) {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return new Date();
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function tripRange(trip) {
  const start = trip.startDate || todayLocalKey();
  const sDate = parseKey(start);
  const days = Math.max(1, Number(trip.durationDays) || 1);
  const eDate = new Date(sDate);
  eDate.setDate(sDate.getDate() + days - 1);
  return { start, end: toKey(eDate), days };
}

function esc(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function createCalendarModal(rootEl, handlers) {
  let openFlag = false;
  let filter = "all";
  let selectedDate = todayLocalKey();
  const initD = parseKey(selectedDate);
  let year = initD.getFullYear();
  let month = initD.getMonth();
  let latestState = null;

  function tripsOn(dayKey, list) {
    return list.filter((t) => {
      const r = tripRange(t);
      return dayKey >= r.start && dayKey <= r.end;
    });
  }

  function render() {
    if (!openFlag || !latestState) {
      rootEl.innerHTML = "";
      return;
    }

    const allTrips = latestState.trips || [];
    const shownTrips = allTrips.filter((t) => {
      if (filter === "active") return !t.isArchived;
      if (filter === "archived") return Boolean(t.isArchived);
      return true;
    });

    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - offset);
    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      cells.push({ key: toKey(d), day: d.getDate() });
    }

    const dayAll = tripsOn(selectedDate, allTrips);
    const dayShown = tripsOn(selectedDate, shownTrips);
    const isViewer = latestState.currentRole === "viewer";
    const isOwner = latestState.currentRole === "owner";

    rootEl.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Lịch chuyến đi">
        <div class="modal-sheet">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <button type="button" class="btn" data-prev>‹</button>
            <strong>Tháng ${month + 1} / ${year}</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn" data-next>›</button>
              <button type="button" class="btn" data-close>✕</button>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            <button type="button" class="btn ${filter === "all" ? "btn--primary" : "btn--ghost"}" data-filter="all">Tất cả (${allTrips.length})</button>
            <button type="button" class="btn ${filter === "active" ? "btn--primary" : "btn--ghost"}" data-filter="active">Đang mở (${allTrips.filter((t) => !t.isArchived).length})</button>
            <button type="button" class="btn ${filter === "archived" ? "btn--primary" : "btn--ghost"}" data-filter="archived">Lưu trữ (${allTrips.filter((t) => t.isArchived).length})</button>
          </div>

          <div class="cal-grid" style="margin-bottom:4px;">
            ${WEEKDAYS.map((w) => `<div style="text-align:center;font-size:0.75rem;font-weight:700;color:var(--muted);">${w}</div>`).join("")}
          </div>

          <div class="cal-grid">
            ${cells.map((c) => {
              const matches = tripsOn(c.key, shownTrips);
              const overlap = tripsOn(c.key, allTrips).length > 1;
              return `
                <button type="button" class="cal-day ${c.key === selectedDate ? "is-selected" : ""}" data-day="${c.key}">
                  <div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:700;">
                    <span>${c.day}</span>
                    ${overlap ? `<span class="tag">Trùng</span>` : ""}
                  </div>
                  ${matches.slice(0, 2).map((t) => `
                    <div class="cal-bar ${t.isArchived ? "cal-bar--archived" : ""}">${esc(t.title)}</div>
                  `).join("")}
                </button>
              `;
            }).join("")}
          </div>

          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
              <strong>Ngày chọn: ${selectedDate}</strong>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <select id="tplPick" class="compact-select" ${isViewer ? "disabled" : ""}>
                  <option value="vt1">Mẫu Vũng Tàu 1 ngày</option>
                  <option value="dl3">Mẫu Đà Lạt 3 ngày</option>
                  <option value="pqw">Mẫu Phú Quốc cuối tuần</option>
                </select>
                <button type="button" class="btn btn--primary" data-create-day ${isViewer ? "disabled" : ""}>+ Tạo vào ngày này</button>
              </div>
            </div>

            ${dayAll.length > 1 ? `
              <div class="warn-box">Có ${dayAll.length} chuyến đi trong ngày ${selectedDate}. Hãy kiểm tra thời gian để tránh trùng lịch.</div>
            ` : ""}

            ${dayShown.length === 0 ? `<div class="muted">Không có chuyến đi hiển thị trong ngày này.</div>` : dayShown.map((t) => {
              const r = tripRange(t);
              const isCur = t.id === latestState.activeTripId;
              return `
                <div class="activity-item">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                    <div>
                      <strong>${esc(t.title)}</strong>
                      <div class="muted">${esc(t.origin)} → ${esc(t.destination)} · ${r.start}${r.days > 1 ? ` → ${r.end}` : ""}</div>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <span class="tag">${esc(t.visibility)}</span>
                      ${t.isArchived ? `<span class="tag">Đã lưu trữ</span>` : ""}
                    </div>
                  </div>
                  <div class="actions-row" style="margin-top:10px;">
                    <button type="button" class="btn ${isCur ? "btn--ghost" : "btn--primary"}" data-open="${t.id}">
                      ${isCur ? "Đang mở" : "Mở chuyến này"}
                    </button>
                    <select class="compact-select" data-vis="${t.id}" ${isOwner ? "" : "disabled"}>
                      <option value="private" ${t.visibility === "private" ? "selected" : ""}>private</option>
                      <option value="link" ${t.visibility === "link" ? "selected" : ""}>link</option>
                      <option value="public" ${t.visibility === "public" ? "selected" : ""}>public</option>
                    </select>
                    <button type="button" class="btn" data-archive="${t.id}" ${isOwner ? "" : "disabled"}>
                      ${t.isArchived ? "Khôi phục" : "Lưu trữ"}
                    </button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;

    rootEl.querySelector("[data-prev]")?.addEventListener("click", () => {
      month -= 1;
      if (month < 0) { month = 11; year -= 1; }
      render();
    });
    rootEl.querySelector("[data-next]")?.addEventListener("click", () => {
      month += 1;
      if (month > 11) { month = 0; year += 1; }
      render();
    });
    rootEl.querySelector("[data-close]")?.addEventListener("click", close);
    rootEl.querySelector(".modal-backdrop")?.addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-backdrop")) close();
    });
    rootEl.querySelectorAll("[data-filter]").forEach((b) => {
      b.addEventListener("click", () => { filter = b.getAttribute("data-filter"); render(); });
    });
    rootEl.querySelectorAll("[data-day]").forEach((b) => {
      b.addEventListener("click", () => { selectedDate = b.getAttribute("data-day"); render(); });
    });
    rootEl.querySelector("[data-create-day]")?.addEventListener("click", () => {
      const tplKey = rootEl.querySelector("#tplPick")?.value || "vt1";
      handlers.onCreateFromDate?.(tplKey, selectedDate);
    });
    rootEl.querySelectorAll("[data-open]").forEach((b) => {
      b.addEventListener("click", () => {
        handlers.onSelectTrip?.(b.getAttribute("data-open"));
        close();
      });
    });
    rootEl.querySelectorAll("[data-vis]").forEach((s) => {
      s.addEventListener("change", (e) => {
        handlers.onChangeVisibility?.(s.getAttribute("data-vis"), e.target.value);
      });
    });
    rootEl.querySelectorAll("[data-archive]").forEach((b) => {
      b.addEventListener("click", () => {
        handlers.onToggleArchive?.(b.getAttribute("data-archive"));
      });
    });
  }

  function open(state, dateKey) {
    latestState = state;
    if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      selectedDate = dateKey;
      const d = parseKey(dateKey);
      year = d.getFullYear();
      month = d.getMonth();
    }
    openFlag = true;
    render();
  }

  function close() {
    openFlag = false;
    render();
  }

  function update(state) {
    latestState = state;
    if (openFlag) render();
  }

  return { open, close, update };
}
