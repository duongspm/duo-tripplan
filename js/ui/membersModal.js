import { getPermissions, getUserTripRole, normalizeRole, ROLES } from "../state/rbac.js";

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function createMembersModal(containerEl, handlers = {}) {
  let isOpen = false;
  let currentTrip = null;
  let stateRef = null;
  let feedback = null;
  let pendingDuplicate = null;

  function getExistingUidSet(trip) {
    return new Set([
      ...(trip?.ownerId ? [trip.ownerId] : []),
      ...(Array.isArray(trip?.memberIds) ? trip.memberIds : []),
      ...Object.keys(trip?.membersMap || {})
    ]);
  }

  function buildRows(trip, authUserId) {
    const uidSet = getExistingUidSet(trip);
    const metaMap = new Map(
      (Array.isArray(trip?.membersMeta) ? trip.membersMeta : []).map((m) => [m.uid, m])
    );

    return Array.from(uidSet).map((uid) => {
      const meta = metaMap.get(uid) || {};
      const role = uid === trip.ownerId
        ? ROLES.OWNER
        : normalizeRole(trip.membersMap?.[uid] || meta.role || ROLES.VIEWER);
      return {
        uid,
        displayName: meta.displayName || (uid === authUserId ? "Bạn" : `Thành viên (${uid.slice(0, 6)})`),
        email: meta.email || "",
        role,
        isPrimaryOwner: uid === trip.ownerId
      };
    });
  }

  function collectSuggestedMembers(trip, state) {
    const existingUids = getExistingUidSet(trip);
    const candidates = new Map();

    if (state?.authUser?.uid && !existingUids.has(state.authUser.uid)) {
      candidates.set(state.authUser.uid, {
        uid: state.authUser.uid,
        displayName: state.authUser.displayName || "Tài khoản hiện tại",
        email: state.authUser.email || "",
        source: "Tài khoản đang đăng nhập"
      });
    }

    const allTrips = Array.isArray(state?.trips) ? state.trips : [];
    for (const otherTrip of allTrips) {
      if (!otherTrip || otherTrip.id === trip?.id) continue;
      const otherMeta = Array.isArray(otherTrip.membersMeta) ? otherTrip.membersMeta : [];
      for (const m of otherMeta) {
        if (m?.uid && !existingUids.has(m.uid) && !candidates.has(m.uid)) {
          candidates.set(m.uid, {
            uid: m.uid,
            displayName: m.displayName || `Thành viên (${m.uid.slice(0, 6)})`,
            email: m.email || "",
            source: `Từ "${otherTrip.title || "Chuyến khác"}"`
          });
        }
      }
      const otherIds = [
        ...(otherTrip.ownerId ? [otherTrip.ownerId] : []),
        ...(Array.isArray(otherTrip.memberIds) ? otherTrip.memberIds : [])
      ];
      for (const uid of otherIds) {
        if (uid && !existingUids.has(uid) && !candidates.has(uid)) {
          candidates.set(uid, {
            uid,
            displayName: `Thành viên (${uid.slice(0, 6)})`,
            email: "",
            source: `Từ "${otherTrip.title || "Chuyến khác"}"`
          });
        }
      }
    }

    return Array.from(candidates.values()).slice(0, 8);
  }

  function buildInviteUrl(trip) {
    const code = trip?.invite?.code;
    if (!code) return "";
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return `${baseUrl}?trip=${encodeURIComponent(trip.id)}&invite=${encodeURIComponent(code)}`;
  }

  function renderFeedbackBox() {
    if (!feedback) return "";
    const cls = feedback.type === "info" ? "activity-item" : "warn-box";
    return `<div class="${cls}" role="status">${esc(feedback.text)}</div>`;
  }

  function renderDuplicatePrompt() {
    if (!pendingDuplicate) return "";
    return `
      <div class="warn-box" style="margin-top:8px;">
        <div>
          UID <strong>${esc(pendingDuplicate.uid)}</strong> đã có trong chuyến đi này. Bạn có muốn cập nhật lại thông tin/vai trò thành <strong>${esc(pendingDuplicate.role)}</strong> không?
        </div>
        <div class="actions-row" style="margin-top:8px;">
          <button type="button" class="btn btn--primary" id="confirmOverwriteMemberBtn">Cập nhật vai trò</button>
          <button type="button" class="btn" id="cancelOverwriteMemberBtn">Hủy</button>
        </div>
      </div>
    `;
  }

  function renderInviteSection(trip, canManage) {
    const inv = trip.invite || { code: "", enabled: false, mode: "auto", defaultRole: "viewer" };
    const inviteUrl = buildInviteUrl(trip);

    return `
      <div style="border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <div style="font-weight:700;font-size:0.9rem;">Chia sẻ qua Invite Link / Mã mời</div>
          <span class="tag">${inv.enabled && inv.code ? "Đang bật" : "Đang tắt / Chưa tạo"}</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:8px;">
          <select class="compact-select" id="inviteModeSelect" ${canManage ? "" : "disabled"}>
            <option value="auto" ${inv.mode !== "approval" ? "selected" : ""}>Gia nhập tự động</option>
            <option value="approval" ${inv.mode === "approval" ? "selected" : ""}>Chờ owner duyệt (pendingMembers)</option>
          </select>
          <select class="compact-select" id="inviteDefaultRoleSelect" ${canManage ? "" : "disabled"}>
            <option value="viewer" ${inv.defaultRole !== "editor" ? "selected" : ""}>Mặc định: viewer (chỉ xem)</option>
            <option value="editor" ${inv.defaultRole === "editor" ? "selected" : ""}>Mặc định: editor (được sửa)</option>
          </select>
        </div>

        ${inv.code ? `
          <div class="activity-item" style="margin-bottom:8px;">
            <div class="muted">Mã mời: <strong>${esc(inv.code)}</strong></div>
            <div class="muted" style="word-break:break-all;margin-top:2px;">${esc(inviteUrl)}</div>
          </div>
        ` : `<div class="muted" style="margin-bottom:8px;">Chưa có mã mời. Nhấn "Tạo mã mời" để chia sẻ chuyến đi này.</div>`}

        <div class="actions-row">
          <button type="button" class="btn btn--primary" id="generateInviteBtn" ${canManage ? "" : "disabled"}>
            ${inv.code ? "Đổi mã mời mới" : "Tạo mã mời"}
          </button>
          ${inv.code ? `
            <button type="button" class="btn btn--ghost" id="toggleInviteBtn" ${canManage ? "" : "disabled"}>
              ${inv.enabled ? "Tắt tạm link" : "Bật lại link"}
            </button>
            <button type="button" class="btn btn--ghost" id="copyInviteLinkBtn">Copy Link</button>
            <button type="button" class="btn btn--ghost" id="copyInviteCodeBtn">Copy Mã</button>
            <button type="button" class="btn" id="revokeInviteBtn" ${canManage ? "" : "disabled"}>Thu hồi</button>
          ` : ""}
        </div>
      </div>
    `;
  }

  function renderPendingSection(trip, canManage) {
    const pending = Array.isArray(trip.pendingMembers) ? trip.pendingMembers : [];
    if (!pending.length) return "";
    return `
      <div style="border:1px solid var(--warn-border);background:var(--warn-bg);border-radius:14px;padding:12px;margin-bottom:12px;">
        <div style="font-weight:700;font-size:0.9rem;margin-bottom:8px;">Yêu cầu chờ duyệt (${pending.length})</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${pending.map((p) => `
            <div class="activity-item" style="background:var(--surface);margin-bottom:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <div>
                  <strong>${esc(p.displayName || "Thành viên mới")}</strong>
                  <span class="tag">${esc(p.uid)}</span>
                  ${p.email ? `<div class="muted">${esc(p.email)}</div>` : ""}
                </div>
                <div class="actions-row">
                  <button type="button" class="btn btn--primary" data-approve-uid="${esc(p.uid)}" data-approve-role="viewer" ${canManage ? "" : "disabled"}>Duyệt (Viewer)</button>
                  <button type="button" class="btn btn--ghost" data-approve-uid="${esc(p.uid)}" data-approve-role="editor" ${canManage ? "" : "disabled"}>Duyệt (Editor)</button>
                  <button type="button" class="btn" data-reject-uid="${esc(p.uid)}" ${canManage ? "" : "disabled"}>Từ chối</button>
                </div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderSuggestedList(suggestions, canManage) {
    if (!suggestions.length) {
      return `<div class="muted" style="margin-top:10px;">Không có UID gợi ý nào khác từ các chuyến đi hiện có.</div>`;
    }
    return `
      <div style="margin-top:10px;">
        <div class="muted" style="font-weight:700;margin-bottom:6px;">UID gợi ý nhanh (${suggestions.length}):</div>
        <div class="actions-row">
          ${suggestions.map((s) => `
            <button
              type="button"
              class="btn btn--ghost"
              data-pick-suggestion="${esc(s.uid)}"
              data-suggestion-name="${esc(s.displayName)}"
              data-suggestion-email="${esc(s.email)}"
              ${canManage ? "" : "disabled"}
              title="${esc(s.source)}"
            >
              + ${esc(s.displayName)} (${esc(s.uid.slice(0, 8))})
            </button>
          `).join("")}
        </div>
      </div>
    `;
  }

  function render() {
    if (!isOpen || !currentTrip || !stateRef) {
      containerEl.innerHTML = "";
      return;
    }

    const myRole = getUserTripRole(currentTrip, stateRef.authUser, stateRef.currentRole);
    const perms = getPermissions(myRole);
    const rows = buildRows(currentTrip, stateRef.authUser?.uid || "");
    const suggestions = collectSuggestedMembers(currentTrip, stateRef);

    containerEl.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Thành viên và phân quyền">
        <div class="modal-sheet">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;">
            <div>
              <h2 class="card__title" style="margin-bottom:2px;">Thành viên &amp; Phân quyền</h2>
              <div class="muted">
                Chuyến: <strong>${esc(currentTrip.title || "")}</strong> · Vai trò hiện tại: <strong>${esc(myRole)}</strong>
              </div>
            </div>
            <button type="button" class="btn" id="closeMembersModalBtn" aria-label="Đóng">✕</button>
          </div>

          ${!perms.canManageMembers ? `
            <div class="warn-box">
              Chỉ <strong>owner</strong> mới được mời thành viên, bật/thu hồi link mời, đổi vai trò hoặc xóa thành viên. Bạn đang ở vai trò <strong>${esc(myRole)}</strong>.
            </div>
          ` : ""}

          ${renderFeedbackBox()}
          ${renderInviteSection(currentTrip, perms.canManageMembers)}
          ${renderPendingSection(currentTrip, perms.canManageMembers)}

          <form id="inviteMemberForm" style="border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:12px;">
            <div style="font-weight:700;font-size:0.9rem;margin-bottom:8px;">Mời trực tiếp theo UID</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
              <input class="input" id="memberUidInput" name="uid" placeholder="UID người dùng *" required ${perms.canManageMembers ? "" : "disabled"} />
              <input class="input" id="memberNameInput" name="displayName" placeholder="Tên hiển thị" ${perms.canManageMembers ? "" : "disabled"} />
              <input class="input" id="memberEmailInput" type="email" name="email" placeholder="Email" ${perms.canManageMembers ? "" : "disabled"} />
              <select class="compact-select" id="memberRoleSelect" name="role" ${perms.canManageMembers ? "" : "disabled"}>
                <option value="editor">editor</option>
                <option value="viewer">viewer</option>
                <option value="owner">owner</option>
              </select>
            </div>
            <div class="actions-row" style="margin-top:8px;">
              <button type="submit" class="btn btn--primary" ${perms.canManageMembers ? "" : "disabled"}>
                + Thêm thành viên
              </button>
            </div>
            ${renderDuplicatePrompt()}
            ${renderSuggestedList(suggestions, perms.canManageMembers)}
          </form>

          <div style="display:flex;flex-direction:column;gap:8px;">
            ${rows.map((m) => `
              <div class="activity-item" style="margin-bottom:0;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                  <div>
                    <strong>${esc(m.displayName)}</strong>
                    <span class="tag">${esc(m.uid)}</span>
                    ${m.email ? `<div class="muted">${esc(m.email)}</div>` : ""}
                  </div>
                  <div class="actions-row">
                    <select
                      class="compact-select"
                      data-member-role="${esc(m.uid)}"
                      aria-label="Vai trò của ${esc(m.displayName)}"
                      ${perms.canManageMembers && !m.isPrimaryOwner ? "" : "disabled"}
                    >
                      <option value="owner" ${m.role === "owner" ? "selected" : ""}>owner</option>
                      <option value="editor" ${m.role === "editor" ? "selected" : ""}>editor</option>
                      <option value="viewer" ${m.role === "viewer" ? "selected" : ""}>viewer</option>
                    </select>
                    <button
                      type="button"
                      class="btn"
                      data-member-remove="${esc(m.uid)}"
                      ${perms.canManageMembers && !m.isPrimaryOwner ? "" : "disabled"}
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  async function commitMember(payload) {
    await handlers.onInviteMember?.(currentTrip.id, payload);
    pendingDuplicate = null;
    feedback = { type: "info", text: `Đã lưu thành viên ${payload.uid} (${payload.role}).` };
    render();
  }

  function bindEvents() {
    containerEl.querySelector("#closeMembersModalBtn")?.addEventListener("click", () => {
      close();
      handlers.onClose?.();
    });

    containerEl.querySelector(".modal-backdrop")?.addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-backdrop")) {
        close();
        handlers.onClose?.();
      }
    });

    containerEl.querySelector("#generateInviteBtn")?.addEventListener("click", async () => {
      const mode = containerEl.querySelector("#inviteModeSelect")?.value || "auto";
      const defaultRole = containerEl.querySelector("#inviteDefaultRoleSelect")?.value || "viewer";
      try {
        await handlers.onGenerateInvite?.(currentTrip.id, { mode, defaultRole });
        feedback = { type: "info", text: "Đã tạo mã mời mới." };
        render();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể tạo mã mời." };
        render();
      }
    });

    containerEl.querySelector("#toggleInviteBtn")?.addEventListener("click", async () => {
      const nextEnabled = !currentTrip.invite?.enabled;
      try {
        await handlers.onUpdateInviteSettings?.(currentTrip.id, { enabled: nextEnabled });
        feedback = { type: "info", text: nextEnabled ? "Đã bật lại link mời." : "Đã tắt tạm link mời." };
        render();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể cập nhật link mời." };
        render();
      }
    });

    containerEl.querySelector("#inviteModeSelect")?.addEventListener("change", async (e) => {
      try {
        await handlers.onUpdateInviteSettings?.(currentTrip.id, { mode: e.target.value });
        feedback = { type: "info", text: "Đã cập nhật chế độ tham gia." };
        render();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể cập nhật chế độ." };
        render();
      }
    });

    containerEl.querySelector("#inviteDefaultRoleSelect")?.addEventListener("change", async (e) => {
      try {
        await handlers.onUpdateInviteSettings?.(currentTrip.id, { defaultRole: e.target.value });
        feedback = { type: "info", text: "Đã cập nhật vai trò mặc định." };
        render();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể cập nhật vai trò mặc định." };
        render();
      }
    });

    containerEl.querySelector("#revokeInviteBtn")?.addEventListener("click", async () => {
      if (!window.confirm("Thu hồi mã mời hiện tại? Link cũ sẽ không thể sử dụng nữa.")) return;
      try {
        await handlers.onRevokeInvite?.(currentTrip.id);
        feedback = { type: "info", text: "Đã thu hồi link mời." };
        render();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể thu hồi link." };
        render();
      }
    });

    containerEl.querySelector("#copyInviteLinkBtn")?.addEventListener("click", async () => {
      const url = buildInviteUrl(currentTrip);
      if (url && navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {});
        feedback = { type: "info", text: "Đã copy Invite Link." };
        render();
      }
    });

    containerEl.querySelector("#copyInviteCodeBtn")?.addEventListener("click", async () => {
      const code = currentTrip.invite?.code;
      if (code && navigator.clipboard) {
        await navigator.clipboard.writeText(code).catch(() => {});
        feedback = { type: "info", text: `Đã copy mã mời ${code}.` };
        render();
      }
    });

    containerEl.querySelectorAll("[data-approve-uid]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetUid = btn.getAttribute("data-approve-uid");
        const role = btn.getAttribute("data-approve-role") || "viewer";
        try {
          await handlers.onApprovePending?.(currentTrip.id, targetUid, role);
          feedback = { type: "info", text: `Đã duyệt ${targetUid} với quyền ${role}.` };
          render();
        } catch (err) {
          feedback = { type: "error", text: err?.message || "Không thể duyệt thành viên." };
          render();
        }
      });
    });

    containerEl.querySelectorAll("[data-reject-uid]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetUid = btn.getAttribute("data-reject-uid");
        try {
          await handlers.onRejectPending?.(currentTrip.id, targetUid);
          feedback = { type: "info", text: `Đã từ chối yêu cầu của ${targetUid}.` };
          render();
        } catch (err) {
          feedback = { type: "error", text: err?.message || "Không thể từ chối." };
          render();
        }
      });
    });

    containerEl.querySelectorAll("[data-pick-suggestion]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uidInput = containerEl.querySelector("#memberUidInput");
        const nameInput = containerEl.querySelector("#memberNameInput");
        const emailInput = containerEl.querySelector("#memberEmailInput");
        if (uidInput) uidInput.value = btn.getAttribute("data-pick-suggestion") || "";
        if (nameInput && !nameInput.value.trim()) {
          nameInput.value = btn.getAttribute("data-suggestion-name") || "";
        }
        if (emailInput && !emailInput.value.trim()) {
          emailInput.value = btn.getAttribute("data-suggestion-email") || "";
        }
        pendingDuplicate = null;
        feedback = { type: "info", text: `Đã điền UID gợi ý ${uidInput?.value || ""}. Nhấn "+ Thêm thành viên" để xác nhận.` };
        render();
      });
    });

    containerEl.querySelector("#inviteMemberForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const payload = {
        uid: String(fd.get("uid") || "").trim(),
        displayName: String(fd.get("displayName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        role: normalizeRole(fd.get("role") || ROLES.EDITOR)
      };
      if (!payload.uid) {
        feedback = { type: "error", text: "Vui lòng nhập UID hợp lệ." };
        render();
        return;
      }

      const existingUids = getExistingUidSet(currentTrip);
      if (existingUids.has(payload.uid)) {
        pendingDuplicate = payload;
        feedback = {
          type: "warn",
          text: `Phát hiện trùng UID "${payload.uid}" trong danh sách thành viên hiện tại.`
        };
        render();
        return;
      }

      try {
        await commitMember(payload);
        e.currentTarget.reset();
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể thêm thành viên." };
        render();
      }
    });

    containerEl.querySelector("#confirmOverwriteMemberBtn")?.addEventListener("click", async () => {
      if (!pendingDuplicate) return;
      try {
        const toSave = { ...pendingDuplicate };
        await commitMember(toSave);
      } catch (err) {
        feedback = { type: "error", text: err?.message || "Không thể cập nhật thành viên." };
        render();
      }
    });

    containerEl.querySelector("#cancelOverwriteMemberBtn")?.addEventListener("click", () => {
      pendingDuplicate = null;
      feedback = { type: "info", text: "Đã hủy thao tác thêm trùng UID." };
      render();
    });

    containerEl.querySelectorAll("[data-member-role]").forEach((sel) => {
      sel.addEventListener("change", async (e) => {
        const targetUid = sel.getAttribute("data-member-role");
        const nextRole = normalizeRole(e.target.value);
        try {
          await handlers.onChangeMemberRole?.(currentTrip.id, targetUid, nextRole);
          feedback = { type: "info", text: `Đã đổi quyền ${targetUid} thành ${nextRole}.` };
          render();
        } catch (err) {
          feedback = { type: "error", text: err?.message || "Không thể đổi vai trò." };
          render();
        }
      });
    });

    containerEl.querySelectorAll("[data-member-remove]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetUid = btn.getAttribute("data-member-remove");
        try {
          await handlers.onRemoveMember?.(currentTrip.id, targetUid);
          feedback = { type: "info", text: `Đã xóa thành viên ${targetUid}.` };
          render();
        } catch (err) {
          feedback = { type: "error", text: err?.message || "Không thể xóa thành viên." };
          render();
        }
      });
    });
  }

  function open(trip, state) {
    currentTrip = trip;
    stateRef = state;
    feedback = null;
    pendingDuplicate = null;
    isOpen = true;
    render();
  }

  function close() {
    isOpen = false;
    pendingDuplicate = null;
    render();
  }

  function update(trip, state) {
    currentTrip = trip;
    stateRef = state;
    if (isOpen) render();
  }

  return { open, close, update };
}
