import { createStore, getActivityWarnings } from "./state/store.js";
import { createCloudGateway, hasValidFirebaseConfig } from "./storage/firebaseSync.js";
import { createCalendarModal } from "./ui/calendarModal.js";
import { createMembersModal } from "./ui/membersModal.js";
import { todayLocalKey } from "./data/templates.js";
import { resolveCloudConfig } from "./config/cloudConfig.js";

const store = createStore();
const cloud = createCloudGateway();
const viewRoot = document.getElementById("viewRoot");
const sheetRoot = document.getElementById("sheetModalRoot");
const toastRoot = document.getElementById("toastRoot");
let unsubAuth = () => {};
let unsubTrips = () => {};
let uploadingCover = false;

function esc(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtVnd(n) {
  return `${Number(n || 0).toLocaleString("vi-VN")} VNĐ`;
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

const calendarModal = createCalendarModal(document.getElementById("calendarModalRoot"), {
  onSelectTrip: (id) => {
    const res = store.dispatch({ type: "SELECT_TRIP", payload: id });
    if (res.ok) toast("Đã chuyển chuyến đi");
  },
  onCreateFromDate: async (templateKey, startDate) => {
    const res = store.dispatch({ type: "CREATE_FROM_TEMPLATE", payload: { templateKey, startDate } });
    if (!res.ok) return toast(res.message || "Không thể tạo");
    toast(`Đã tạo chuyến mới ngày ${startDate}`);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      try {
        await cloud.upsertTrip(st.firebaseConfig, res.trip, st.authUser.uid);
      } catch {
        toast("Đã lưu cục bộ, sẽ đồng bộ Firestore khi ổn định");
      }
    }
  },
  onToggleArchive: async (tripId) => {
    const res = store.dispatch({ type: "TOGGLE_ARCHIVE", payload: tripId });
    if (!res.ok) return toast(res.message);
    const st = store.getState();
    const t = st.trips.find((x) => x.id === tripId);
    if (navigator.onLine && st.authUser?.uid && t && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.patchTrip(st.firebaseConfig, tripId, { isArchived: t.isArchived }).catch(() => {});
    }
  },
  onChangeVisibility: async (tripId, visibility) => {
    const res = store.dispatch({ type: "SET_VISIBILITY", payload: { tripId, visibility } });
    if (!res.ok) return toast(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.patchTrip(st.firebaseConfig, tripId, { visibility }).catch(() => {});
    }
  }
});

const membersModal = createMembersModal(sheetRoot, {
  onInviteMember: async (tripId, member) => {
    const res = store.dispatch({ type: "UPSERT_MEMBER", payload: { tripId, member } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.addMemberToTrip(st.firebaseConfig, tripId, member).catch(() => {});
    }
  },
  onChangeMemberRole: async (tripId, targetUid, role) => {
    const prevTrip = store.getState().trips.find((t) => t.id === tripId);
    const res = store.dispatch({ type: "SET_MEMBER_ROLE", payload: { tripId, targetUid, role } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.setMemberRoleInTrip(st.firebaseConfig, tripId, prevTrip, targetUid, role).catch(() => {});
    }
  },
  onRemoveMember: async (tripId, targetUid) => {
    const prevTrip = store.getState().trips.find((t) => t.id === tripId);
    const res = store.dispatch({ type: "REMOVE_MEMBER", payload: { tripId, targetUid } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.removeMemberFromTrip(st.firebaseConfig, tripId, prevTrip, targetUid).catch(() => {});
    }
  },
  onGenerateInvite: async (tripId, opts) => {
    const res = store.dispatch({ type: "GENERATE_INVITE", payload: { tripId, ...opts } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.updateInviteConfig(st.firebaseConfig, tripId, res.invite).catch(() => {});
    }
  },
  onUpdateInviteSettings: async (tripId, opts) => {
    const res = store.dispatch({ type: "UPDATE_INVITE_SETTINGS", payload: { tripId, ...opts } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.updateInviteConfig(st.firebaseConfig, tripId, res.invite).catch(() => {});
    }
  },
  onRevokeInvite: async (tripId) => {
    const res = store.dispatch({ type: "REVOKE_INVITE", payload: { tripId } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    const t = st.trips.find((x) => x.id === tripId);
    if (navigator.onLine && st.authUser?.uid && t && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.updateInviteConfig(st.firebaseConfig, tripId, t.invite).catch(() => {});
    }
  },
  onApprovePending: async (tripId, targetUid, role) => {
    const prevTrip = store.getState().trips.find((t) => t.id === tripId);
    const pendingItem = (prevTrip?.pendingMembers || []).find((p) => p.uid === targetUid);
    const res = store.dispatch({ type: "APPROVE_PENDING_MEMBER", payload: { tripId, targetUid, role } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && pendingItem && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.approvePendingMember(st.firebaseConfig, tripId, pendingItem, role).catch(() => {});
    }
  },
  onRejectPending: async (tripId, targetUid) => {
    const prevTrip = store.getState().trips.find((t) => t.id === tripId);
    const pendingItem = (prevTrip?.pendingMembers || []).find((p) => p.uid === targetUid);
    const res = store.dispatch({ type: "REJECT_PENDING_MEMBER", payload: { tripId, targetUid } });
    if (!res.ok) throw new Error(res.message);
    const st = store.getState();
    if (navigator.onLine && st.authUser?.uid && pendingItem && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.rejectPendingMember(st.firebaseConfig, tripId, pendingItem).catch(() => {});
    }
  }
});

function openEditActivitySheet(trip, act) {
  const isViewer = store.getState().currentRole === "viewer";
  sheetRoot.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Sửa lịch trình">
      <div class="modal-sheet">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <strong>Sửa chặng — ${esc(act.title)}</strong>
          <button type="button" class="btn" id="closeEditActBtn">✕</button>
        </div>
        <form id="editActForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
          <input class="input" type="time" name="time" value="${esc(act.time || "08:00")}" required ${isViewer ? "disabled" : ""} />
          <input class="input" type="time" name="endTime" value="${esc(act.endTime || "")}" ${isViewer ? "disabled" : ""} />
          <input class="input" name="title" value="${esc(act.title)}" placeholder="Tên hoạt động *" required ${isViewer ? "disabled" : ""} />
          <input class="input" name="locationName" value="${esc(act.locationName || "")}" placeholder="Địa điểm" ${isViewer ? "disabled" : ""} />
          <textarea class="textarea" name="notes" rows="3" style="grid-column:1 / -1;" placeholder="Ghi chú">${esc(act.notes || "")}</textarea>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;">
            <input type="checkbox" name="needsConfirm" ${act.needsConfirm ? "checked" : ""} ${isViewer ? "disabled" : ""} />
            Cần xác nhận
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;">
            <input type="checkbox" name="pricePerKgWarning" ${act.pricePerKgWarning ? "checked" : ""} ${isViewer ? "disabled" : ""} />
            Cảnh báo hỏi giá theo kg
          </label>
          <div class="actions-row" style="grid-column:1 / -1;margin-top:4px;">
            <button type="submit" class="btn btn--primary" ${isViewer ? "disabled" : ""}>Lưu thay đổi</button>
            <button type="button" class="btn" id="cancelEditActBtn">Hủy</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const closeSheet = () => { sheetRoot.innerHTML = ""; };
  sheetRoot.querySelector("#closeEditActBtn")?.addEventListener("click", closeSheet);
  sheetRoot.querySelector("#cancelEditActBtn")?.addEventListener("click", closeSheet);
  sheetRoot.querySelector(".modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.classList.contains("modal-backdrop")) closeSheet();
  });
  sheetRoot.querySelector("#editActForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = store.dispatch({
      type: "UPDATE_ACTIVITY",
      payload: {
        id: act.id,
        time: String(fd.get("time") || ""),
        endTime: String(fd.get("endTime") || ""),
        title: String(fd.get("title") || ""),
        locationName: String(fd.get("locationName") || ""),
        notes: String(fd.get("notes") || ""),
        needsConfirm: fd.get("needsConfirm") === "on",
        pricePerKgWarning: fd.get("pricePerKgWarning") === "on"
      }
    });
    if (!res.ok) return toast(res.message || "Không thể cập nhật");
    closeSheet();
    toast("Đã cập nhật lịch trình");
    const st = store.getState();
    const updatedTrip = store.getActiveTrip();
    if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.patchTrip(st.firebaseConfig, updatedTrip.id, { activities: updatedTrip.activities }).catch(() => {});
    }
  });
}

function openAlternativeSheet(trip, act) {
  const isViewer = store.getState().currentRole === "viewer";
  sheetRoot.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true">
      <div class="modal-sheet">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <strong>Lựa chọn thay thế — ${esc(act.title)}</strong>
          <button type="button" class="btn" id="closeSheetBtn">✕</button>
        </div>
        <div class="warn-box">Ghi chú hiện tại được giữ nguyên: "${esc(act.notes || "Không có ghi chú")}"</div>
        ${(act.options || []).map((opt) => {
          const active = opt.id === act.selectedOptionId;
          return `
            <div class="activity-item">
              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong>${esc(opt.name)}</strong>
                  <div class="muted">${esc(opt.address || "")} · ${esc(opt.priceRef || "")}</div>
                </div>
                ${opt.needsConfirm ? `<span class="tag">Cần xác nhận</span>` : ""}
              </div>
              <div class="actions-row" style="margin-top:8px;">
                <button type="button" class="btn ${active ? "btn--ghost" : "btn--primary"}" data-pick-opt="${opt.id}" ${isViewer ? "disabled" : ""}>
                  ${active ? "Đang chọn" : "Chọn phương án này"}
                </button>
                <a class="btn btn--ghost" style="text-decoration:none;" target="_blank" rel="noopener"
                   href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${opt.name} ${opt.address || trip.destination || ""}`)}">
                  Mở Maps
                </a>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;

  sheetRoot.querySelector("#closeSheetBtn")?.addEventListener("click", () => { sheetRoot.innerHTML = ""; });
  sheetRoot.querySelector(".modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.classList.contains("modal-backdrop")) sheetRoot.innerHTML = "";
  });
  sheetRoot.querySelectorAll("[data-pick-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = store.dispatch({
        type: "SELECT_ALTERNATIVE",
        payload: { activityId: act.id, optionId: btn.getAttribute("data-pick-opt") }
      });
      if (res.ok) {
        toast("Đã đổi địa điểm và giữ nguyên ghi chú");
        openAlternativeSheet(store.getActiveTrip(), store.getActiveTrip().activities.find((x) => x.id === act.id));
      } else {
        toast(res.message);
      }
    });
  });
}

function renderOverview(state, trip) {
  const doneCount = trip.activities.filter((a) => a.done).length;
  const totalActs = trip.activities.length;
  const pct = totalActs ? Math.round((doneCount / totalActs) * 100) : 0;
  const spent = trip.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const isViewer = state.currentRole === "viewer";
  const coverUrl = trip.coverImage?.url || "";

  return `
    <section class="card">
      <div class="hero-banner">
        <div class="hero-banner__meta">${esc(trip.startDate)} · ${esc(trip.transport)} · ${trip.membersCount} người · ${esc(trip.visibility)}${trip.isArchived ? " · Đã lưu trữ" : ""}</div>
        <h1 class="hero-banner__title">${esc(trip.title)}</h1>
        <div class="hero-banner__meta">${esc(trip.origin)} → ${esc(trip.destination)}</div>
      </div>

      ${coverUrl ? `
        <img src="${esc(coverUrl)}" alt="${esc(trip.title)}" class="cover-preview" />
        <div class="muted" style="margin-bottom:10px;">Ảnh Vercel Blob: ${esc(trip.coverImage?.sourceName || coverUrl)}</div>
      ` : `
        <div class="cover-fallback">Chưa có ảnh cover trên Vercel Blob (hỗ trợ JPEG/PNG/WebP tối đa 5MB qua /api/upload-image).</div>
      `}

      <div class="actions-row" style="margin-bottom:12px;">
        <label class="btn btn--ghost" style="cursor:pointer;" ${isViewer || uploadingCover ? "aria-disabled='true'" : ""}>
          ${uploadingCover ? "Đang tải ảnh..." : "Tải ảnh cover (Vercel Blob)"}
          <input type="file" id="coverFileInput" accept="image/jpeg,image/png,image/webp" style="display:none;" ${isViewer || uploadingCover ? "disabled" : ""} />
        </label>
      </div>

      <div class="stats-grid">
        <div class="stat-box"><div class="stat-box__label">Xuất phát</div><div class="stat-box__value">${esc(trip.origin)}</div></div>
        <div class="stat-box"><div class="stat-box__label">Điểm đến</div><div class="stat-box__value">${esc(trip.destination)}</div></div>
        <div class="stat-box"><div class="stat-box__label">Khung giờ</div><div class="stat-box__value">${esc(trip.timeWindow || "Cần xác nhận")}</div></div>
        <div class="stat-box"><div class="stat-box__label">Ngân sách tham khảo</div><div class="stat-box__value">${fmtVnd(trip.budgetMin)} – ${fmtVnd(trip.budgetMax)}</div></div>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:0.85rem;font-weight:700;">
        <span>Tiến độ hoàn thành (${doneCount}/${totalActs} chặng)</span>
        <span>${pct}%</span>
      </div>
      <div style="margin:6px 0 12px;font-size:0.85rem;">
        Chi phí thực tế đã ghi: <strong>${fmtVnd(spent)}</strong>
      </div>

      <div class="actions-row">
        <button type="button" class="btn btn--primary" data-go-tab="timeline">Mở lịch trình</button>
        <button type="button" class="btn btn--ghost" id="openCalFromOverview">Lịch chuyến đi</button>
        <button type="button" class="btn btn--ghost" id="exportJsonBtn">Xuất JSON</button>
        <label class="btn btn--ghost" style="cursor:pointer;">
          Nhập JSON
          <input type="file" id="importJsonInput" accept="application/json,.json" style="display:none;" ${state.currentRole === "owner" ? "" : "disabled"} />
        </label>
      </div>

      <div style="margin-top:14px;">
        <strong>Mục tiêu chuyến đi</strong>
        <p class="muted" style="margin:4px 0 0;">${esc(trip.goal || "")}</p>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">Chỉnh sửa thông tin chuyến đi</h2>
      <form id="metaForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;">
        <input class="input" name="title" value="${esc(trip.title)}" placeholder="Tên chuyến đi" ${isViewer ? "disabled" : ""} />
        <input class="input" type="date" name="startDate" value="${esc(trip.startDate || todayLocalKey())}" ${isViewer ? "disabled" : ""} />
        <input class="input" type="number" min="1" name="durationDays" value="${trip.durationDays || 1}" placeholder="Số ngày" ${isViewer ? "disabled" : ""} />
        <input class="input" name="origin" value="${esc(trip.origin)}" placeholder="Điểm xuất phát" ${isViewer ? "disabled" : ""} />
        <input class="input" name="destination" value="${esc(trip.destination)}" placeholder="Điểm đến" ${isViewer ? "disabled" : ""} />
        <input class="input" name="transport" value="${esc(trip.transport)}" placeholder="Phương tiện" ${isViewer ? "disabled" : ""} />
        <button type="submit" class="btn btn--primary" ${isViewer ? "disabled" : ""}>Lưu thông tin</button>
      </form>
    </section>
  `;
}

function renderTimeline(state, trip) {
  const warningsList = getActivityWarnings(trip.activities);
  const isViewer = state.currentRole === "viewer";

  return `
    <section class="card">
      <h2 class="card__title">Thêm hoạt động mới</h2>
      <form id="addActForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;">
        <input class="input" type="time" name="time" value="08:00" required ${isViewer ? "disabled" : ""} />
        <input class="input" type="time" name="endTime" value="09:00" ${isViewer ? "disabled" : ""} />
        <input class="input" name="title" placeholder="Tên hoạt động *" required ${isViewer ? "disabled" : ""} />
        <input class="input" name="locationName" placeholder="Địa điểm" ${isViewer ? "disabled" : ""} />
        <input class="input" name="notes" placeholder="Ghi chú" ${isViewer ? "disabled" : ""} />
        <button type="submit" class="btn btn--primary" ${isViewer ? "disabled" : ""}>+ Thêm chặng</button>
      </form>
    </section>

    <section class="card">
      <h2 class="card__title">Lịch trình (${trip.activities.length} chặng)</h2>
      ${trip.activities.map((act, i) => {
        const warns = warningsList[i] || [];
        return `
          <article class="activity-item ${act.done ? "is-done" : ""}">
            <div class="activity-item__top">
              <div>
                <strong>${esc(act.time)}${act.endTime ? `–${esc(act.endTime)}` : ""} · ${esc(act.title)}</strong>
                <div class="muted">Địa điểm: ${esc(act.locationName || "Cần xác nhận")}</div>
                ${act.notes ? `<div style="font-size:0.85rem;margin-top:4px;">Ghi chú: ${esc(act.notes)}</div>` : ""}
              </div>
              <div class="act-head-controls">
                <label class="done-check" title="Đánh dấu hoàn thành">
                  <input type="checkbox" data-toggle-done="${act.id}" ${act.done ? "checked" : ""} />
                </label>
                <div class="menu-wrap">
                  <button type="button" class="btn btn--ghost menu-btn" data-act-menu-btn="${act.id}" aria-label="Tùy chọn chặng" aria-expanded="false">⋮</button>
                  <div class="menu-dropdown" data-act-menu="${act.id}" role="menu">
                    <button type="button" class="menu-item" data-move-act="${act.id}" data-dir="up" ${isViewer || i === 0 ? "disabled" : ""}>↑ Di chuyển lên</button>
                    <button type="button" class="menu-item" data-move-act="${act.id}" data-dir="down" ${isViewer || i === trip.activities.length - 1 ? "disabled" : ""}>↓ Di chuyển xuống</button>
                    <button type="button" class="menu-item" data-edit-act="${act.id}" ${isViewer ? "disabled" : ""}>✎ Sửa lịch trình</button>
                    <button type="button" class="menu-item menu-item--danger" data-del-act="${act.id}" ${isViewer ? "disabled" : ""}>✕ Xóa</button>
                  </div>
                </div>
              </div>
            </div>
            ${warns.length ? `<div class="warn-box">${warns.map(esc).join(" · ")}</div>` : ""}
            <div class="actions-row" style="margin-top:8px;">
              ${(act.options && act.options.length > 0) ? `<button type="button" class="btn btn--ghost" data-open-alt="${act.id}">Lựa chọn thay thế (${act.options.length})</button>` : ""}
              <a class="btn btn--ghost" style="text-decoration:none;" target="_blank" rel="noopener"
                 href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(act.mapsQuery || act.locationName || trip.destination)}">
                Google Maps
              </a>
            </div>
          </article>
        `;
      }).join("")}
    </section>
  `;
}

function renderMap(trip) {
  return `
    <section class="card">
      <h2 class="card__title">Bản đồ &amp; Điểm dừng theo thứ tự</h2>
      ${trip.activities.map((act, idx) => {
        const q = encodeURIComponent(act.mapsQuery || act.locationName || trip.destination);
        const prev = idx > 0 ? encodeURIComponent(trip.activities[idx - 1].mapsQuery || trip.activities[idx - 1].locationName || trip.origin) : "";
        return `
          <div class="activity-item">
            <strong>${idx + 1}. ${esc(act.locationName || act.title)}</strong>
            <div class="muted">${esc(act.time)} · ${esc(act.notes || "")}</div>
            <div class="actions-row" style="margin-top:8px;">
              <a class="btn btn--primary" style="text-decoration:none;" target="_blank" rel="noopener"
                 href="https://www.google.com/maps/search/?api=1&query=${q}">Tìm điểm</a>
              ${prev ? `<a class="btn btn--ghost" style="text-decoration:none;" target="_blank" rel="noopener"
                 href="https://www.google.com/maps/dir/?api=1&origin=${prev}&destination=${q}&travelmode=driving">Chỉ đường từ điểm trước</a>` : ""}
            </div>
          </div>
        `;
      }).join("")}
    </section>
  `;
}

function renderBudget(state, trip) {
  const total = trip.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const perHead = Math.round(total / Math.max(1, Number(trip.membersCount) || 1));
  const isViewer = state.currentRole === "viewer";

  return `
    <section class="card">
      <h2 class="card__title">Chi phí &amp; Chia tiền</h2>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-box__label">Ngân sách tham khảo</div><div class="stat-box__value">${fmtVnd(trip.budgetMin)} – ${fmtVnd(trip.budgetMax)}</div></div>
        <div class="stat-box"><div class="stat-box__label">Đã chi thực tế</div><div class="stat-box__value">${fmtVnd(total)}</div></div>
        <div class="stat-box"><div class="stat-box__label">Chia đều (${trip.membersCount} người)</div><div class="stat-box__value">~${fmtVnd(perHead)}/người</div></div>
      </div>

      <form id="expForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px;">
        <input class="input" name="title" placeholder="Khoản chi (vd: Ăn sáng) *" required ${isViewer ? "disabled" : ""} />
        <input class="input" type="number" min="1000" step="1000" name="amount" placeholder="Số tiền (VNĐ) *" required ${isViewer ? "disabled" : ""} />
        <input class="input" name="payer" value="Thành viên 1" placeholder="Người trả" ${isViewer ? "disabled" : ""} />
        <button type="submit" class="btn btn--primary" ${isViewer ? "disabled" : ""}>+ Ghi chi phí</button>
      </form>

      ${trip.expenses.map((e) => `
        <div class="activity-item" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <strong>${esc(e.title)}</strong>
            <div class="muted">${fmtVnd(e.amount)} · Trả bởi: ${esc(e.payer)}</div>
          </div>
          <button type="button" class="btn" data-del-exp="${e.id}" ${isViewer ? "disabled" : ""}>Xóa</button>
        </div>
      `).join("")}
    </section>
  `;
}

function renderNotes(state, trip) {
  const isViewer = state.currentRole === "viewer";
  return `
    <section class="card">
      <h2 class="card__title">Ghi chú chuyến đi</h2>
      <textarea id="tripNotesArea" class="textarea" rows="4" ${isViewer ? "disabled" : ""}>${esc(trip.notes || "")}</textarea>
      <div class="actions-row" style="margin-top:8px;">
        <button type="button" class="btn btn--primary" id="saveNotesBtn" ${isViewer ? "disabled" : ""}>Lưu ghi chú</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">Checklist chuẩn bị</h2>
      <form id="chkForm" class="actions-row" style="margin-bottom:10px;">
        <input class="input" name="label" placeholder="Thêm mục cần chuẩn bị..." required ${isViewer ? "disabled" : ""} />
        <button type="submit" class="btn btn--primary" ${isViewer ? "disabled" : ""}>+ Thêm</button>
      </form>
      ${trip.checklist.map((c) => `
        <div class="activity-item" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <strong style="${c.checked ? "text-decoration:line-through;color:var(--muted);" : ""}">${esc(c.label)}</strong>
            <div class="muted">${esc(c.group || "Chuẩn bị")}</div>
          </div>
          <button type="button" class="btn btn--ghost" data-toggle-chk="${c.id}">${c.checked ? "Đã xong" : "Đánh dấu"}</button>
        </div>
      `).join("")}
    </section>
  `;
}

function renderSettings(state) {
  const isOwner = state.currentRole === "owner";
  const cfg = state.firebaseConfig || {};
  const user = state.authUser;
  const activeTrip = state.trips.find((t) => t.id === state.activeTripId) || state.trips[0];
  const memberCount = (activeTrip?.memberIds || []).length || 1;

  return `
    <section class="card">
      <h2 class="card__title">Firebase Auth &amp; Firestore + Vercel Blob</h2>
      <div class="actions-row" style="margin-bottom:12px;">
        <button type="button" class="btn btn--ghost" id="openMembersModalBtn">
          Quản lý thành viên &amp; Invite Link (${memberCount})
        </button>
      </div>

      <form id="joinInviteForm" class="actions-row" style="margin-bottom:12px;">
        <input class="input" name="code" placeholder="Nhập mã mời (vd: WF-AB12CD)" style="max-width:240px;" />
        <button type="submit" class="btn btn--primary">Tham gia bằng mã mời</button>
      </form>

      <div class="actions-row" style="margin-bottom:12px;">
        ${user ? `
          <span class="status-badge">Đã đăng nhập: ${esc(user.displayName)} (${esc(user.uid)})</span>
          <button type="button" class="btn" id="logoutGoogleBtn">Đăng xuất</button>
        ` : `
          <button type="button" class="btn btn--primary" id="loginGoogleBtn">Đăng nhập Google (Firebase Auth)</button>
        `}
      </div>

      ${!user ? `
        <form id="emailAuthForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:12px;">
          <input class="input" type="email" name="email" placeholder="Email đăng nhập" autocomplete="email" required />
          <input class="input" type="password" name="password" placeholder="Mật khẩu (≥ 6 ký tự)" autocomplete="current-password" required />
          <div class="actions-row" style="grid-column:1 / -1;">
            <button type="submit" class="btn btn--primary" data-auth-mode="login">Đăng nhập Email</button>
            <button type="button" class="btn btn--ghost" id="registerEmailBtn">Tạo tài khoản Email</button>
          </div>
        </form>
      ` : ""}

      <form id="cloudConfigForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-bottom:12px;">
        <input class="input" name="apiKey" value="${esc(cfg.apiKey || "")}" placeholder="Firebase apiKey" ${isOwner ? "" : "disabled"} />
        <input class="input" name="authDomain" value="${esc(cfg.authDomain || "")}" placeholder="authDomain" ${isOwner ? "" : "disabled"} />
        <input class="input" name="projectId" value="${esc(cfg.projectId || "")}" placeholder="projectId" ${isOwner ? "" : "disabled"} />
        <input class="input" name="appId" value="${esc(cfg.appId || "")}" placeholder="appId" ${isOwner ? "" : "disabled"} />
        <input class="input" name="blobEndpoint" value="${esc(state.blobEndpoint || "/api/upload-image")}" placeholder="/api/upload-image" ${isOwner ? "" : "disabled"} />
        <button type="submit" class="btn btn--primary" ${isOwner ? "" : "disabled"}>Lưu cấu hình Cloud</button>
      </form>

      <div class="actions-row">
        <button type="button" class="btn btn--ghost" id="clearQueueBtn">Xóa lịch sử queue</button>
      </div>

      <div class="muted" style="margin-top:10px;">Hàng đợi đồng bộ cục bộ (${state.syncQueue.length} mục):</div>
      <pre style="background:#12201b;color:#e4f1ec;padding:10px;border-radius:12px;overflow-x:auto;font-size:0.78rem;">${esc(JSON.stringify(state.syncQueue.slice(0, 8), null, 2))}</pre>
    </section>

    <section class="card">
      <h2 class="card__title">Quản lý chuyến đi (${state.trips.length})</h2>
      ${state.trips.map((t) => `
        <div class="activity-item">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <strong>${esc(t.title)}</strong> ${t.id === state.activeTripId ? `<span class="tag">Đang chọn</span>` : ""} ${t.isArchived ? `<span class="tag">Lưu trữ</span>` : ""}
              <div class="muted">${esc(t.startDate)} · ${esc(t.origin)} → ${esc(t.destination)} · ${esc(t.visibility)}</div>
            </div>
            <div class="actions-row">
              <button type="button" class="btn btn--primary" data-pick-trip="${t.id}">Mở</button>
              <button type="button" class="btn" data-arch-trip="${t.id}" ${isOwner ? "" : "disabled"}>${t.isArchived ? "Khôi phục" : "Lưu trữ"}</button>
              <button type="button" class="btn" data-del-trip="${t.id}" ${isOwner ? "" : "disabled"}>Xóa</button>
            </div>
          </div>
        </div>
      `).join("")}
    </section>
  `;
}

function attachFirebaseListeners() {
  unsubAuth();
  unsubTrips();
  const cfg = store.getState().firebaseConfig;
  if (!hasValidFirebaseConfig(cfg)) return;

  unsubAuth = cloud.observeAuth(cfg, (user) => {
    store.dispatch({ type: "SET_AUTH_USER", payload: user });
    unsubTrips();
    if (user?.uid) {
      unsubTrips = cloud.subscribeUserTrips(cfg, user.uid, (cloudTrips) => {
        if (Array.isArray(cloudTrips) && cloudTrips.length > 0) {
          const st = store.getState();
          const mergedMap = new Map(st.trips.map((t) => [t.id, t]));
          cloudTrips.forEach((ct) => mergedMap.set(ct.id, ct));
          store.dispatch({
            type: "IMPORT_JSON",
            payload: { ...st, trips: Array.from(mergedMap.values()) }
          });
        }
      });
    }
  });
}

async function handleJoinByInviteCode(code) {
  const st = store.getState();
  const user = st.authUser;
  if (!user?.uid) {
    toast("Vui lòng đăng nhập Google trước khi tham gia chuyến đi");
    return;
  }
  let cloudTrip = null;
  if (navigator.onLine && hasValidFirebaseConfig(st.firebaseConfig)) {
    cloudTrip = await cloud.fetchTripByInviteCode(st.firebaseConfig, code).catch(() => null);
  }
  const res = store.dispatch({
    type: "JOIN_BY_INVITE",
    payload: { code, user, trip: cloudTrip }
  });
  if (!res.ok) return toast(res.message);

  if (navigator.onLine && hasValidFirebaseConfig(st.firebaseConfig)) {
    await cloud.joinTripByInvite(st.firebaseConfig, res.trip.id, user, res.trip.invite).catch(() => {});
  }

  if (res.status === "pending") {
    toast("Đã gửi yêu cầu tham gia. Vui lòng chờ owner duyệt.");
  } else if (res.status === "already_member") {
    toast("Bạn đã là thành viên của chuyến đi này.");
  } else {
    toast(`Đã tham gia chuyến đi với quyền ${res.role}.`);
  }
}

function renderAll() {
  const state = store.getState();
  const trip = store.getActiveTrip();

  document.getElementById("headerTripTitle").textContent = trip.title;
  document.getElementById("headerTripMeta").textContent = `${trip.startDate} · ${trip.destination} ▾`;
  document.getElementById("roleSimSelect").value = state.currentRole;
  document.getElementById("netBadge").textContent = navigator.onLine ? "Online" : "Offline";
  document.getElementById("authBadge").textContent = state.authUser ? state.authUser.displayName : "Khách";

  document.querySelectorAll("[data-tab]").forEach((el) => {
    el.classList.toggle("is-active", el.getAttribute("data-tab") === state.activeTab);
  });

  if (state.activeTab === "timeline") viewRoot.innerHTML = renderTimeline(state, trip);
  else if (state.activeTab === "map") viewRoot.innerHTML = renderMap(trip);
  else if (state.activeTab === "budget") viewRoot.innerHTML = renderBudget(state, trip);
  else if (state.activeTab === "notes") viewRoot.innerHTML = renderNotes(state, trip);
  else viewRoot.innerHTML = renderOverview(state, trip);

  bindViewEvents(state, trip);
  calendarModal.update(state);
  membersModal.update(trip, state);
}

function bindViewEvents(state, trip) {
  viewRoot.querySelector("#coverFileInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadingCover = true;
    renderAll();
    try {
      const uploaded = await cloud.uploadImageToBlob(file, state.blobEndpoint || "/api/upload-image");
      const res = store.dispatch({ type: "SET_COVER_IMAGE", payload: uploaded });
      if (res.ok) {
        toast("Đã tải ảnh cover lên Vercel Blob");
        const st = store.getState();
        if (navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
          await cloud.patchTrip(st.firebaseConfig, trip.id, { coverImage: uploaded }).catch(() => {});
        }
      } else {
        toast(res.message);
      }
    } catch (err) {
      toast(err?.message || "Lỗi tải ảnh cover");
    } finally {
      uploadingCover = false;
      e.target.value = "";
      renderAll();
    }
  });

  viewRoot.querySelector("#openMembersModalBtn")?.addEventListener("click", () => {
    membersModal.open(store.getActiveTrip(), store.getState());
  });

  viewRoot.querySelector("#joinInviteForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") || "").trim();
    if (!code) return toast("Vui lòng nhập mã mời");
    await handleJoinByInviteCode(code);
    e.currentTarget.reset();
  });

  viewRoot.querySelectorAll("[data-go-tab]").forEach((b) => {
    b.addEventListener("click", () => store.dispatch({ type: "SET_TAB", payload: b.getAttribute("data-go-tab") }));
  });
  viewRoot.querySelector("#openCalFromOverview")?.addEventListener("click", () => {
    calendarModal.open(store.getState(), trip.startDate);
  });
  viewRoot.querySelector("#exportJsonBtn")?.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(store.getState(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wayfare-sync-${todayLocalKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Đã xuất file JSON");
  });
  viewRoot.querySelector("#importJsonInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = store.dispatch({ type: "IMPORT_JSON", payload: parsed });
      toast(res.ok ? "Đã nhập dữ liệu JSON" : res.message);
    } catch {
      toast("File JSON không hợp lệ");
    }
    e.target.value = "";
  });
  viewRoot.querySelector("#metaForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = store.dispatch({ type: "UPDATE_TRIP_META", payload: Object.fromEntries(fd.entries()) });
    toast(res.ok ? "Đã lưu thông tin chuyến đi" : res.message);
    const st = store.getState();
    if (res.ok && navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
      await cloud.upsertTrip(st.firebaseConfig, store.getActiveTrip(), st.authUser.uid).catch(() => {});
    }
  });
  viewRoot.querySelector("#addActForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = store.dispatch({ type: "ADD_ACTIVITY", payload: Object.fromEntries(fd.entries()) });
    toast(res.ok ? "Đã thêm chặng" : res.message);
  });
  viewRoot.querySelectorAll("[data-toggle-done]").forEach((cb) => {
    cb.addEventListener("change", () => store.dispatch({ type: "TOGGLE_ACTIVITY_DONE", payload: cb.getAttribute("data-toggle-done") }));
  });
  viewRoot.querySelectorAll("[data-act-menu-btn]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-act-menu-btn");
      const targetMenu = viewRoot.querySelector(`[data-act-menu="${id}"]`);
      const wasOpen = targetMenu?.classList.contains("is-open");
      viewRoot.querySelectorAll(".menu-dropdown.is-open").forEach((m) => m.classList.remove("is-open"));
      if (targetMenu && !wasOpen) targetMenu.classList.add("is-open");
    });
  });
  viewRoot.querySelectorAll("[data-move-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-move-act");
      const direction = btn.getAttribute("data-dir");
      const res = store.dispatch({ type: "MOVE_ACTIVITY", payload: { id, direction } });
      if (!res.ok && res.message) toast(res.message);
    });
  });
  viewRoot.querySelectorAll("[data-edit-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = trip.activities.find((a) => a.id === btn.getAttribute("data-edit-act"));
      if (act) openEditActivitySheet(trip, act);
    });
  });
  viewRoot.querySelectorAll("[data-open-alt]").forEach((b) => {
    b.addEventListener("click", () => {
      const act = trip.activities.find((a) => a.id === b.getAttribute("data-open-alt"));
      if (act) openAlternativeSheet(trip, act);
    });
  });
  viewRoot.querySelectorAll("[data-del-act]").forEach((b) => {
    b.addEventListener("click", () => {
      const actId = b.getAttribute("data-del-act");
      const act = trip.activities.find((a) => a.id === actId);
      const label = act ? `"${act.title}"` : "chặng này";
      if (!window.confirm(`Bạn có chắc muốn xóa ${label} khỏi lịch trình?`)) return;
      const res = store.dispatch({ type: "DELETE_ACTIVITY", payload: actId });
      toast(res.ok ? "Đã xóa chặng khỏi lịch trình" : res.message);
    });
  });
  viewRoot.querySelector("#expForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = store.dispatch({ type: "ADD_EXPENSE", payload: Object.fromEntries(fd.entries()) });
    toast(res.ok ? "Đã ghi chi phí" : res.message);
  });
  viewRoot.querySelectorAll("[data-del-exp]").forEach((b) => {
    b.addEventListener("click", () => {
      const res = store.dispatch({ type: "DELETE_EXPENSE", payload: b.getAttribute("data-del-exp") });
      if (!res.ok) toast(res.message);
    });
  });
  viewRoot.querySelector("#saveNotesBtn")?.addEventListener("click", () => {
    const val = viewRoot.querySelector("#tripNotesArea")?.value ?? "";
    const res = store.dispatch({ type: "UPDATE_NOTES", payload: val });
    toast(res.ok ? "Đã lưu ghi chú" : res.message);
  });
  viewRoot.querySelector("#chkForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = store.dispatch({ type: "ADD_CHECKLIST", payload: Object.fromEntries(fd.entries()) });
    if (res.ok) e.currentTarget.reset();
    else toast(res.message);
  });
  viewRoot.querySelectorAll("[data-toggle-chk]").forEach((b) => {
    b.addEventListener("click", () => store.dispatch({ type: "TOGGLE_CHECKLIST", payload: b.getAttribute("data-toggle-chk") }));
  });
  viewRoot.querySelectorAll("[data-pick-trip]").forEach((b) => {
    b.addEventListener("click", () => store.dispatch({ type: "SELECT_TRIP", payload: b.getAttribute("data-pick-trip") }));
  });
  viewRoot.querySelectorAll("[data-arch-trip]").forEach((b) => {
    b.addEventListener("click", () => {
      const res = store.dispatch({ type: "TOGGLE_ARCHIVE", payload: b.getAttribute("data-arch-trip") });
      if (!res.ok) toast(res.message);
    });
  });
  viewRoot.querySelectorAll("[data-del-trip]").forEach((b) => {
    b.addEventListener("click", async () => {
      const targetId = b.getAttribute("data-del-trip");
      const res = store.dispatch({ type: "DELETE_TRIP", payload: targetId });
      toast(res.ok ? "Đã xóa chuyến đi" : res.message);
      const st = store.getState();
      if (res.ok && navigator.onLine && st.authUser?.uid && hasValidFirebaseConfig(st.firebaseConfig)) {
        await cloud.removeTrip(st.firebaseConfig, targetId).catch(() => {});
      }
    });
  });

  viewRoot.querySelector("#loginGoogleBtn")?.addEventListener("click", async () => {
    try {
      const user = await cloud.loginGoogle(store.getState().firebaseConfig);
      store.dispatch({ type: "SET_AUTH_USER", payload: user });
      toast(`Chào ${user.displayName}`);
      attachFirebaseListeners();
    } catch (err) {
      toast(err?.message || "Đăng nhập Google thất bại");
    }
  });

  async function handleEmailAuth(mode, formEl) {
    const fd = new FormData(formEl);
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const cfg = store.getState().firebaseConfig;

    try {
      const user = mode === "register"
        ? await cloud.registerEmailPassword(cfg, email, password)
        : await cloud.loginEmailPassword(cfg, email, password);
      store.dispatch({ type: "SET_AUTH_USER", payload: user });
      toast(mode === "register" ? `Đã tạo tài khoản ${user.displayName}` : `Chào ${user.displayName}`);
      attachFirebaseListeners();
    } catch (err) {
      toast(err?.message || "Xác thực Email/Mật khẩu thất bại");
    }
  }

  const emailAuthForm = viewRoot.querySelector("#emailAuthForm");
  emailAuthForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    handleEmailAuth("login", e.currentTarget);
  });

  viewRoot.querySelector("#registerEmailBtn")?.addEventListener("click", () => {
    if (!emailAuthForm) return;
    if (!emailAuthForm.reportValidity()) return;
    handleEmailAuth("register", emailAuthForm);
  });

  viewRoot.querySelector("#logoutGoogleBtn")?.addEventListener("click", async () => {
    await cloud.logout(store.getState().firebaseConfig).catch(() => {});
    store.dispatch({ type: "SET_AUTH_USER", payload: null });
    toast("Đã đăng xuất");
  });

  viewRoot.querySelector("#cloudConfigForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = Object.fromEntries(fd.entries());
    const res = store.dispatch({
      type: "SAVE_CLOUD_SETTINGS",
      payload: {
        firebaseConfig: {
          apiKey: String(raw.apiKey || "").trim(),
          authDomain: String(raw.authDomain || "").trim(),
          projectId: String(raw.projectId || "").trim(),
          appId: String(raw.appId || "").trim()
        },
        blobEndpoint: String(raw.blobEndpoint || "/api/upload-image").trim()
      }
    });
    toast(res.ok ? "Đã lưu cấu hình Cloud" : res.message);
    if (res.ok) attachFirebaseListeners();
  });

  viewRoot.querySelector("#clearQueueBtn")?.addEventListener("click", () => {
    store.dispatch({ type: "CLEAR_SYNC_QUEUE" });
    toast("Đã xóa hàng đợi cục bộ");
  });
}

document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    store.dispatch({ type: "SET_TAB", payload: btn.getAttribute("data-tab") });
  });
});

document.getElementById("openCalendarBtn")?.addEventListener("click", () => {
  calendarModal.open(store.getState(), store.getActiveTrip()?.startDate);
});

document.getElementById("roleSimSelect")?.addEventListener("change", (e) => {
  store.dispatch({ type: "SET_ROLE", payload: e.target.value });
});

window.addEventListener("online", renderAll);
window.addEventListener("offline", renderAll);
store.subscribe(renderAll);
attachFirebaseListeners();
renderAll();

document.addEventListener("click", () => {
  document.querySelectorAll(".menu-dropdown.is-open").forEach((m) => m.classList.remove("is-open"));
});
const urlParams = new URLSearchParams(window.location.search);
const urlInviteCode = urlParams.get("invite");
if (urlInviteCode) {
  store.dispatch({ type: "SET_TAB", payload: "settings" });
  setTimeout(() => {
    const inp = document.querySelector("#joinInviteForm input[name='code']");
    if (inp) inp.value = urlInviteCode;
    if (store.getState().authUser?.uid) {
      handleJoinByInviteCode(urlInviteCode);
    } else {
      toast("Đã nhận mã mời từ link. Hãy đăng nhập Google và bấm Tham gia.");
    }
  }, 150);
}

async function bootstrapCloudConfig() {
  const resolved = await resolveCloudConfig(store.getState());
  if (hasValidFirebaseConfig(resolved.firebaseConfig)) {
    store.dispatch({
      type: "SAVE_CLOUD_SETTINGS",
      payload: {
        firebaseConfig: resolved.firebaseConfig,
        blobEndpoint: resolved.blobEndpoint
      }
    });
    attachFirebaseListeners();
    renderAll();
  }
}

bootstrapCloudConfig();
