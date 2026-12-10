import { cloneTemplate, todayLocalKey } from "../data/templates.js";

const STORAGE_KEY = "wayfare_sync_state_v1";

function createDefaultState() {
  const initialTrip = cloneTemplate("vt1", todayLocalKey());
  initialTrip.id = "trip-vt-default";
  return {
    activeTab: "overview",
    currentRole: "owner",
    activeTripId: initialTrip.id,
    trips: [initialTrip],
    syncQueue: [],
    authUser: null,
    firebaseConfig: {
      apiKey: "",
      authDomain: "",
      projectId: "",
      appId: ""
    },
    blobEndpoint: "/api/upload-image"
  };
}

function parseMinutes(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function getActivityWarnings(activities = []) {
  return activities.map((act, idx) => {
    const warnings = [];
    if (act.needsConfirm) warnings.push("Cần xác nhận");
    if (act.pricePerKgWarning) warnings.push("Hỏi giá theo kg trước khi gọi");

    const curStart = parseMinutes(act.time);
    const curEnd = parseMinutes(act.endTime);
    if (curStart !== null && curEnd !== null && curEnd < curStart) {
      warnings.push("Giờ kết thúc sớm hơn giờ bắt đầu");
    }

    if (idx > 0) {
      const prev = activities[idx - 1];
      const prevEnd = parseMinutes(prev.endTime) ?? parseMinutes(prev.time);
      if (prevEnd !== null && curStart !== null) {
        const diff = curStart - prevEnd;
        if (diff < 0) warnings.push("Trùng giờ với mục trước");
        else if (diff < 15) warnings.push(`Khoảng nghỉ/di chuyển ngắn (${diff} phút)`);
      }
    }
    return warnings;
  });
}

export function createStore() {
  let state = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.trips) || parsed.trips.length === 0) {
        return createDefaultState();
      }
      return {
        ...createDefaultState(),
        ...parsed,
        firebaseConfig: {
          ...createDefaultState().firebaseConfig,
          ...(parsed.firebaseConfig || {})
        },
        activeTripId: parsed.activeTripId || parsed.trips[0].id
      };
    } catch {
      return createDefaultState();
    }
  })();

  const listeners = new Set();

  function canMutate(required = "editor") {
    const rank = { viewer: 1, editor: 2, owner: 3 };
    return (rank[state.currentRole] || 1) >= (rank[required] || 2);
  }

  function persist(actionType, detail, syncPayload = null) {
    state.syncQueue.unshift({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: actionType,
      detail,
      syncPayload,
      online: navigator.onLine,
      at: new Date().toISOString()
    });
    state.syncQueue = state.syncQueue.slice(0, 30);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Bỏ qua lỗi quota lưu trữ
    }
  }

  function notify() {
    listeners.forEach((fn) => fn(getState()));
  }

  function getState() {
    return state;
  }

  function getActiveTrip() {
    return state.trips.find((t) => t.id === state.activeTripId) || state.trips[0];
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function dispatch(action) {
    const { type, payload } = action || {};
    if (!type) return { ok: false, message: "Thiếu loại thao tác" };

    if (type === "SET_TAB") {
      state.activeTab = payload === "settings" ? "overview" : payload;
      notify();
      return { ok: true };
    }

    if (type === "SET_ROLE") {
      state.currentRole = ["owner", "editor", "viewer"].includes(payload) ? payload : "viewer";
      persist("SET_ROLE", `Vai trò: ${state.currentRole}`);
      notify();
      return { ok: true };
    }

    if (type === "SET_AUTH_USER") {
      state.authUser = payload || null;
      notify();
      return { ok: true };
    }

    if (type === "SELECT_TRIP") {
      const exists = state.trips.some((t) => t.id === payload);
      if (!exists) return { ok: false, message: "Không tìm thấy chuyến đi" };
      state.activeTripId = payload;
      persist("SELECT_TRIP", payload);
      notify();
      return { ok: true };
    }

    if (type === "CREATE_FROM_TEMPLATE") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể tạo chuyến đi" };
      const created = cloneTemplate(payload?.templateKey || "vt1", payload?.startDate);
      if (payload?.title?.trim()) created.title = payload.title.trim();
      if (payload?.origin?.trim()) created.origin = payload.origin.trim();
      if (payload?.destination?.trim()) created.destination = payload.destination.trim();
      if (payload?.durationDays) created.durationDays = Math.max(1, Number(payload.durationDays) || 1);
      if (state.authUser?.uid) {
        created.ownerId = state.authUser.uid;
        created.memberIds = [state.authUser.uid];
        created.membersMap = { [state.authUser.uid]: "owner" };
        created.membersMeta = [
          { uid: state.authUser.uid, displayName: state.authUser.displayName || "Owner", email: state.authUser.email || "", role: "owner" }
        ];
      }
      state.trips.unshift(created);
      state.activeTripId = created.id;
      persist("CREATE_FROM_TEMPLATE", created.title, { trip: created });
      notify();
      return { ok: true, trip: created };
    }

    if (type === "UPDATE_TRIP_META") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể sửa chuyến đi" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false, message: "Không có chuyến đi đang chọn" };
      Object.assign(trip, {
        title: (payload.title ?? trip.title).trim() || trip.title,
        startDate: payload.startDate || trip.startDate,
        durationDays: Math.max(1, Number(payload.durationDays) || trip.durationDays || 1),
        origin: (payload.origin ?? trip.origin).trim(),
        destination: (payload.destination ?? trip.destination).trim(),
        transport: (payload.transport ?? trip.transport).trim(),
        membersCount: Math.max(1, Number(payload.membersCount) || trip.membersCount || 1),
        budgetMin: Math.max(0, Number(payload.budgetMin) || 0),
        budgetMax: Math.max(0, Number(payload.budgetMax) || 0),
        goal: payload.goal ?? trip.goal,
        updatedAt: new Date().toISOString()
      });
      persist("UPDATE_TRIP_META", trip.title, { tripId: trip.id, patch: { ...trip } });
      notify();
      return { ok: true };
    }

    if (type === "SET_COVER_IMAGE") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể đổi ảnh cover" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false, message: "Không có chuyến đi đang chọn" };
      trip.coverImage = {
        url: String(payload?.url || "").trim(),
        pathname: String(payload?.pathname || "").trim(),
        sourceName: String(payload?.sourceName || "Ảnh đã tải").trim(),
        uploadedAt: new Date().toISOString()
      };
      trip.updatedAt = new Date().toISOString();
      persist("SET_COVER_IMAGE", trip.coverImage.sourceName, {
        tripId: trip.id,
        patch: { coverImage: trip.coverImage }
      });
      notify();
      return { ok: true };
    }

    if (type === "TOGGLE_ARCHIVE") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được lưu trữ/khôi phục chuyến đi" };
      const trip = state.trips.find((t) => t.id === payload);
      if (!trip) return { ok: false, message: "Không tìm thấy chuyến đi" };
      trip.isArchived = !trip.isArchived;
      trip.updatedAt = new Date().toISOString();
      persist("TOGGLE_ARCHIVE", `${trip.title} -> archived=${trip.isArchived}`, {
        tripId: trip.id,
        patch: { isArchived: trip.isArchived }
      });
      notify();
      return { ok: true };
    }

    if (type === "SET_VISIBILITY") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được đổi chế độ hiển thị" };
      const trip = state.trips.find((t) => t.id === payload?.tripId);
      if (!trip) return { ok: false, message: "Không tìm thấy chuyến đi" };
      if (["private", "link", "public"].includes(payload.visibility)) {
        trip.visibility = payload.visibility;
        trip.updatedAt = new Date().toISOString();
        persist("SET_VISIBILITY", `${trip.title}: ${trip.visibility}`, {
          tripId: trip.id,
          patch: { visibility: trip.visibility }
        });
        notify();
      }
      return { ok: true };
    }

    if (type === "DELETE_TRIP") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được xóa chuyến đi" };
      if (state.trips.length <= 1) {
        return { ok: false, message: "Cần giữ lại ít nhất 1 chuyến đi trong workspace" };
      }
      const idx = state.trips.findIndex((t) => t.id === payload);
      if (idx === -1) return { ok: false, message: "Không tìm thấy chuyến đi" };
      const removed = state.trips[idx];
      state.trips.splice(idx, 1);
      if (state.activeTripId === removed.id) {
        state.activeTripId = state.trips[0].id;
      }
      persist("DELETE_TRIP", removed.title, { tripId: removed.id });
      notify();
      return { ok: true };
    }

    if (type === "UPSERT_MEMBER") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được mời/cập nhật thành viên" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      const uid = String(payload?.member?.uid || "").trim();
      if (!trip || !uid) return { ok: false, message: "Thiếu thông tin chuyến đi hoặc UID thành viên" };
      const role = ["owner", "editor", "viewer"].includes(payload.member.role) ? payload.member.role : "editor";
      const displayName = String(payload.member.displayName || "").trim() || `Thành viên (${uid.slice(0, 6)})`;
      const email = String(payload.member.email || "").trim();
      const memberIds = Array.from(new Set([...(trip.memberIds || []), uid]));
      const membersMap = { ...(trip.membersMap || {}), [uid]: role };
      const existingMeta = Array.isArray(trip.membersMeta) ? trip.membersMeta.filter((m) => m.uid !== uid) : [];
      const membersMeta = [...existingMeta, { uid, displayName, email, role }];
      trip.memberIds = memberIds;
      trip.membersMap = membersMap;
      trip.membersMeta = membersMeta;
      trip.updatedAt = new Date().toISOString();
      persist("UPSERT_MEMBER", `${uid} (${role})`, {
        tripId: trip.id,
        patch: { memberIds, membersMap, membersMeta }
      });
      notify();
      return { ok: true, trip };
    }

    if (type === "SET_MEMBER_ROLE") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được đổi vai trò thành viên" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      const targetUid = String(payload?.targetUid || "").trim();
      const nextRole = ["owner", "editor", "viewer"].includes(payload?.role) ? payload.role : "viewer";
      if (!trip || !targetUid) return { ok: false, message: "Thiếu UID thành viên" };
      if (trip.ownerId === targetUid && nextRole !== "owner") {
        return { ok: false, message: "Không thể hạ quyền của chủ sở hữu chính" };
      }
      const membersMap = { ...(trip.membersMap || {}), [targetUid]: nextRole };
      const membersMeta = (Array.isArray(trip.membersMeta) ? trip.membersMeta : []).map((m) =>
        m.uid === targetUid ? { ...m, role: nextRole } : m
      );
      trip.membersMap = membersMap;
      trip.membersMeta = membersMeta;
      trip.updatedAt = new Date().toISOString();
      persist("SET_MEMBER_ROLE", `${targetUid} -> ${nextRole}`, {
        tripId: trip.id,
        patch: { membersMap, membersMeta }
      });
      notify();
      return { ok: true, trip };
    }

    if (type === "GENERATE_INVITE") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được tạo mã mời" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      if (!trip) return { ok: false, message: "Không tìm thấy chuyến đi" };
      const code = `WF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const mode = payload?.mode === "approval" ? "approval" : "auto";
      const defaultRole = ["viewer", "editor"].includes(payload?.defaultRole) ? payload.defaultRole : "viewer";
      trip.invite = {
        code,
        enabled: true,
        mode,
        defaultRole,
        updatedAt: new Date().toISOString()
      };
      trip.updatedAt = new Date().toISOString();
      persist("GENERATE_INVITE", `${trip.title}: ${code} (${mode}/${defaultRole})`, {
        tripId: trip.id,
        patch: { invite: trip.invite }
      });
      notify();
      return { ok: true, invite: trip.invite };
    }

    if (type === "UPDATE_INVITE_SETTINGS") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được chỉnh cấu hình mời" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      if (!trip) return { ok: false, message: "Không tìm thấy chuyến đi" };
      const prev = trip.invite || { code: "", enabled: false, mode: "auto", defaultRole: "viewer" };
      const code = prev.code || `WF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      trip.invite = {
        code,
        enabled: payload?.enabled !== undefined ? Boolean(payload.enabled) : Boolean(prev.enabled),
        mode: payload?.mode === "approval" ? "approval" : (payload?.mode === "auto" ? "auto" : (prev.mode || "auto")),
        defaultRole: ["viewer", "editor"].includes(payload?.defaultRole) ? payload.defaultRole : (prev.defaultRole || "viewer"),
        updatedAt: new Date().toISOString()
      };
      trip.updatedAt = new Date().toISOString();
      persist("UPDATE_INVITE_SETTINGS", `${trip.title}: enabled=${trip.invite.enabled}`, {
        tripId: trip.id,
        patch: { invite: trip.invite }
      });
      notify();
      return { ok: true, invite: trip.invite };
    }

    if (type === "REVOKE_INVITE") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được thu hồi link mời" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      if (!trip) return { ok: false, message: "Không tìm thấy chuyến đi" };
      trip.invite = {
        ...(trip.invite || {}),
        code: "",
        enabled: false,
        updatedAt: new Date().toISOString()
      };
      trip.updatedAt = new Date().toISOString();
      persist("REVOKE_INVITE", trip.title, {
        tripId: trip.id,
        patch: { invite: trip.invite }
      });
      notify();
      return { ok: true };
    }

    if (type === "JOIN_BY_INVITE") {
      const code = String(payload?.code || "").trim().toUpperCase();
      const user = payload?.user || state.authUser;
      if (!code) return { ok: false, message: "Vui lòng nhập mã mời" };
      if (!user?.uid) return { ok: false, message: "Vui lòng đăng nhập Google trước khi tham gia chuyến đi" };

      const trip = state.trips.find((t) => t.invite?.enabled && String(t.invite?.code || "").toUpperCase() === code)
        || (payload?.trip && payload.trip.invite?.enabled && String(payload.trip.invite?.code || "").toUpperCase() === code ? payload.trip : null);

      if (!trip) return { ok: false, message: "Mã mời không hợp lệ hoặc đã bị thu hồi/tắt" };

      if (!state.trips.some((t) => t.id === trip.id)) {
        state.trips.unshift(trip);
      }

      const existingIds = new Set([
        ...(trip.ownerId ? [trip.ownerId] : []),
        ...(Array.isArray(trip.memberIds) ? trip.memberIds : []),
        ...Object.keys(trip.membersMap || {})
      ]);
      if (existingIds.has(user.uid)) {
        state.activeTripId = trip.id;
        notify();
        return { ok: true, status: "already_member", trip };
      }

      if (trip.invite.mode === "approval") {
        const pending = Array.isArray(trip.pendingMembers) ? trip.pendingMembers : [];
        if (!pending.some((p) => p.uid === user.uid)) {
          trip.pendingMembers = [
            ...pending,
            {
              uid: user.uid,
              displayName: user.displayName || `Thành viên (${user.uid.slice(0, 6)})`,
              email: user.email || "",
              requestedAt: new Date().toISOString()
            }
          ];
          trip.updatedAt = new Date().toISOString();
          persist("JOIN_BY_INVITE_PENDING", `${user.uid} -> ${trip.title}`, {
            tripId: trip.id,
            patch: { pendingMembers: trip.pendingMembers }
          });
        }
        notify();
        return { ok: true, status: "pending", trip };
      }

      const assignedRole = ["viewer", "editor"].includes(trip.invite.defaultRole) ? trip.invite.defaultRole : "viewer";
      trip.memberIds = Array.from(new Set([...(trip.memberIds || []), user.uid]));
      trip.membersMap = { ...(trip.membersMap || {}), [user.uid]: assignedRole };
      const otherMeta = Array.isArray(trip.membersMeta) ? trip.membersMeta.filter((m) => m.uid !== user.uid) : [];
      trip.membersMeta = [
        ...otherMeta,
        {
          uid: user.uid,
          displayName: user.displayName || `Thành viên (${user.uid.slice(0, 6)})`,
          email: user.email || "",
          role: assignedRole
        }
      ];
      trip.updatedAt = new Date().toISOString();
      state.activeTripId = trip.id;
      persist("JOIN_BY_INVITE_AUTO", `${user.uid} (${assignedRole}) -> ${trip.title}`, {
        tripId: trip.id,
        patch: { memberIds: trip.memberIds, membersMap: trip.membersMap, membersMeta: trip.membersMeta }
      });
      notify();
      return { ok: true, status: "joined", role: assignedRole, trip };
    }

    if (type === "APPROVE_PENDING_MEMBER") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được duyệt thành viên" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      const targetUid = String(payload?.targetUid || "").trim();
      const role = ["viewer", "editor"].includes(payload?.role) ? payload.role : "viewer";
      if (!trip || !targetUid) return { ok: false, message: "Thiếu thông tin thành viên" };
      const pending = Array.isArray(trip.pendingMembers) ? trip.pendingMembers : [];
      const target = pending.find((p) => p.uid === targetUid);
      trip.pendingMembers = pending.filter((p) => p.uid !== targetUid);
      trip.memberIds = Array.from(new Set([...(trip.memberIds || []), targetUid]));
      trip.membersMap = { ...(trip.membersMap || {}), [targetUid]: role };
      const otherMeta = Array.isArray(trip.membersMeta) ? trip.membersMeta.filter((m) => m.uid !== targetUid) : [];
      trip.membersMeta = [
        ...otherMeta,
        {
          uid: targetUid,
          displayName: target?.displayName || `Thành viên (${targetUid.slice(0, 6)})`,
          email: target?.email || "",
          role
        }
      ];
      trip.updatedAt = new Date().toISOString();
      persist("APPROVE_PENDING_MEMBER", `${targetUid} (${role})`, {
        tripId: trip.id,
        patch: {
          pendingMembers: trip.pendingMembers,
          memberIds: trip.memberIds,
          membersMap: trip.membersMap,
          membersMeta: trip.membersMeta
        }
      });
      notify();
      return { ok: true, trip };
    }

    if (type === "REJECT_PENDING_MEMBER") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được từ chối thành viên" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      const targetUid = String(payload?.targetUid || "").trim();
      if (!trip || !targetUid) return { ok: false, message: "Thiếu thông tin thành viên" };
      trip.pendingMembers = (Array.isArray(trip.pendingMembers) ? trip.pendingMembers : []).filter((p) => p.uid !== targetUid);
      trip.updatedAt = new Date().toISOString();
      persist("REJECT_PENDING_MEMBER", targetUid, {
        tripId: trip.id,
        patch: { pendingMembers: trip.pendingMembers }
      });
      notify();
      return { ok: true, trip };
    }

    if (type === "REMOVE_MEMBER") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được xóa thành viên" };
      const trip = state.trips.find((t) => t.id === payload?.tripId) || getActiveTrip();
      const targetUid = String(payload?.targetUid || "").trim();
      if (!trip || !targetUid) return { ok: false, message: "Thiếu UID thành viên" };
      if (trip.ownerId === targetUid) {
        return { ok: false, message: "Không thể xóa chủ sở hữu chính" };
      }
      const memberIds = (trip.memberIds || []).filter((id) => id !== targetUid);
      const membersMap = { ...(trip.membersMap || {}) };
      delete membersMap[targetUid];
      const membersMeta = (Array.isArray(trip.membersMeta) ? trip.membersMeta : []).filter((m) => m.uid !== targetUid);
      trip.memberIds = memberIds;
      trip.membersMap = membersMap;
      trip.membersMeta = membersMeta;
      trip.updatedAt = new Date().toISOString();
      persist("REMOVE_MEMBER", targetUid, {
        tripId: trip.id,
        patch: { memberIds, membersMap, membersMeta }
      });
      notify();
      return { ok: true, trip };
    }

    if (type === "TOGGLE_ACTIVITY_DONE") {
      const trip = getActiveTrip();
      const act = trip?.activities.find((a) => a.id === payload);
      if (!act) return { ok: false };
      act.done = !act.done;
      persist("TOGGLE_ACTIVITY_DONE", `${act.title}: ${act.done}`, { tripId: trip.id, patch: { activities: trip.activities } });
      notify();
      return { ok: true };
    }

    if (type === "ADD_ACTIVITY") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể thêm hoạt động" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      const title = String(payload?.title || "").trim();
      if (!title) return { ok: false, message: "Vui lòng nhập tên hoạt động" };
      const newAct = {
        id: `act-${Date.now()}`,
        time: payload.time || "08:00",
        endTime: payload.endTime || "09:00",
        title,
        locationName: (payload.locationName || title).trim(),
        mapsQuery: (payload.mapsQuery || payload.locationName || title).trim(),
        notes: (payload.notes || "").trim(),
        needsConfirm: Boolean(payload.needsConfirm),
        pricePerKgWarning: Boolean(payload.pricePerKgWarning),
        done: false,
        selectedOptionId: "opt-default",
        options: [
          {
            id: "opt-default",
            name: (payload.locationName || title).trim(),
            address: (payload.address || "Cần xác nhận địa chỉ").trim(),
            priceRef: (payload.priceRef || "Cần xác nhận giá").trim(),
            needsConfirm: Boolean(payload.needsConfirm)
          }
        ]
      };
      trip.activities.push(newAct);
      persist("ADD_ACTIVITY", newAct.title, { tripId: trip.id, patch: { activities: trip.activities } });
      notify();
      return { ok: true };
    }

    if (type === "UPDATE_ACTIVITY") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể sửa hoạt động" };
      const trip = getActiveTrip();
      const act = trip?.activities.find((a) => a.id === payload?.id);
      if (!trip || !act) return { ok: false, message: "Không tìm thấy chặng cần sửa" };
      const nextTitle = String(payload.title ?? act.title).trim();
      if (!nextTitle) return { ok: false, message: "Vui lòng nhập tên hoạt động" };
      act.time = payload.time || act.time;
      act.endTime = payload.endTime ?? act.endTime;
      act.title = nextTitle;
      act.locationName = String(payload.locationName ?? act.locationName).trim() || nextTitle;
      act.mapsQuery = String(payload.mapsQuery || act.locationName || nextTitle).trim();
      act.notes = String(payload.notes ?? act.notes).trim();
      act.needsConfirm = Boolean(payload.needsConfirm);
      act.pricePerKgWarning = Boolean(payload.pricePerKgWarning);
      trip.updatedAt = new Date().toISOString();
      persist("UPDATE_ACTIVITY", act.title, { tripId: trip.id, patch: { activities: trip.activities } });
      notify();
      return { ok: true };
    }

    if (type === "MOVE_ACTIVITY") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể sắp xếp lịch trình" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      const idx = trip.activities.findIndex((a) => a.id === payload?.id);
      if (idx === -1) return { ok: false };
      const swapIdx = payload?.direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= trip.activities.length) return { ok: false };
      const temp = trip.activities[idx];
      trip.activities[idx] = trip.activities[swapIdx];
      trip.activities[swapIdx] = temp;
      trip.updatedAt = new Date().toISOString();
      persist("MOVE_ACTIVITY", `${temp.title} (${payload.direction})`, {
        tripId: trip.id,
        patch: { activities: trip.activities }
      });
      notify();
      return { ok: true };
    }

    if (type === "DELETE_ACTIVITY") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể xóa hoạt động" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      trip.activities = trip.activities.filter((a) => a.id !== payload);
      persist("DELETE_ACTIVITY", payload, { tripId: trip.id, patch: { activities: trip.activities } });
      notify();
      return { ok: true };
    }

    if (type === "SELECT_ALTERNATIVE") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể đổi lựa chọn" };
      const trip = getActiveTrip();
      const act = trip?.activities.find((a) => a.id === payload?.activityId);
      if (!act) return { ok: false };
      const opt = (act.options || []).find((o) => o.id === payload?.optionId);
      if (!opt) return { ok: false };
      act.selectedOptionId = opt.id;
      act.locationName = opt.name;
      act.mapsQuery = `${opt.name} ${opt.address || trip.destination || ""}`.trim();
      if (opt.needsConfirm) act.needsConfirm = true;
      persist("SELECT_ALTERNATIVE", `${act.title} -> ${opt.name}`, { tripId: trip.id, patch: { activities: trip.activities } });
      notify();
      return { ok: true };
    }

    if (type === "ADD_EXPENSE") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể thêm chi phí" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      const amount = Number(payload?.amount || 0);
      const title = String(payload?.title || "").trim();
      if (!title || amount <= 0) return { ok: false, message: "Nhập tên khoản chi và số tiền > 0" };
      trip.expenses.push({
        id: `exp-${Date.now()}`,
        title,
        amount,
        payer: (payload.payer || "Thành viên 1").trim(),
        category: payload.category || "Ăn uống"
      });
      persist("ADD_EXPENSE", `${title}: ${amount}`, { tripId: trip.id, patch: { expenses: trip.expenses } });
      notify();
      return { ok: true };
    }

    if (type === "DELETE_EXPENSE") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể xóa chi phí" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      trip.expenses = trip.expenses.filter((e) => e.id !== payload);
      persist("DELETE_EXPENSE", payload, { tripId: trip.id, patch: { expenses: trip.expenses } });
      notify();
      return { ok: true };
    }

    if (type === "TOGGLE_CHECKLIST") {
      const trip = getActiveTrip();
      const item = trip?.checklist.find((c) => c.id === payload);
      if (!item) return { ok: false };
      item.checked = !item.checked;
      persist("TOGGLE_CHECKLIST", item.label, { tripId: trip.id, patch: { checklist: trip.checklist } });
      notify();
      return { ok: true };
    }

    if (type === "ADD_CHECKLIST") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể thêm checklist" };
      const trip = getActiveTrip();
      const label = String(payload?.label || "").trim();
      if (!trip || !label) return { ok: false };
      trip.checklist.push({
        id: `chk-${Date.now()}`,
        group: payload.group || "Chuẩn bị",
        label,
        checked: false
      });
      persist("ADD_CHECKLIST", label, { tripId: trip.id, patch: { checklist: trip.checklist } });
      notify();
      return { ok: true };
    }

    if (type === "UPDATE_NOTES") {
      if (!canMutate("editor")) return { ok: false, message: "Quyền viewer không thể sửa ghi chú" };
      const trip = getActiveTrip();
      if (!trip) return { ok: false };
      trip.notes = String(payload ?? "");
      persist("UPDATE_NOTES", "Cập nhật ghi chú chuyến đi", { tripId: trip.id, patch: { notes: trip.notes } });
      notify();
      return { ok: true };
    }

    if (type === "IMPORT_JSON") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được nhập ghi đè dữ liệu JSON" };
      const data = payload;
      if (!data || !Array.isArray(data.trips) || data.trips.length === 0) {
        return { ok: false, message: "JSON không hợp lệ: thiếu danh sách trips" };
      }
      state = {
        ...createDefaultState(),
        ...data,
        trips: data.trips,
        activeTripId: data.activeTripId || data.trips[0].id
      };
      persist("IMPORT_JSON", `Nhập ${state.trips.length} chuyến đi`);
      notify();
      return { ok: true };
    }

    if (type === "SAVE_CLOUD_SETTINGS") {
      if (!canMutate("owner")) return { ok: false, message: "Chỉ owner mới được lưu cấu hình Cloud" };
      if (payload?.firebaseConfig) {
        state.firebaseConfig = { ...state.firebaseConfig, ...payload.firebaseConfig };
      }
      if (payload?.blobEndpoint) {
        state.blobEndpoint = String(payload.blobEndpoint).trim() || "/api/upload-image";
      }
      persist("SAVE_CLOUD_SETTINGS", "Cập nhật cấu hình Firebase & Vercel Blob");
      notify();
      return { ok: true };
    }

    if (type === "CLEAR_SYNC_QUEUE") {
      state.syncQueue = [];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Bỏ qua lỗi
      }
      notify();
      return { ok: true };
    }

    return { ok: false, message: "Thao tác chưa hỗ trợ" };
  }

  return { getState, getActiveTrip, subscribe, dispatch };
}
