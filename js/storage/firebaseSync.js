import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  deleteField,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function hasValidFirebaseConfig(cfg) {
  return Boolean(cfg && cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

export function createCloudGateway() {
  let app = null;
  let auth = null;
  let db = null;
  const provider = new GoogleAuthProvider();

  function init(cfg) {
    if (!hasValidFirebaseConfig(cfg)) return false;
    app = getApps().length ? getApps()[0] : initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);
    return true;
  }

  function formatAuthUser(user) {
    if (!user) return null;
    const fallbackName = user.email ? user.email.split("@")[0] : "Thành viên";
    return {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || fallbackName
    };
  }

  function observeAuth(cfg, onUser) {
    if (!init(cfg)) return () => {};
    return onAuthStateChanged(auth, (user) => {
      onUser(formatAuthUser(user));
    });
  }

  async function loginGoogle(cfg) {
    if (!init(cfg)) {
      throw new Error("Vui lòng nhập đầy đủ apiKey, authDomain, projectId và appId của Firebase");
    }
    const cred = await signInWithPopup(auth, provider);
    return formatAuthUser(cred.user);
  }

  async function loginEmailPassword(cfg, email, password) {
    if (!init(cfg)) {
      throw new Error("Vui lòng nhập đầy đủ apiKey, authDomain, projectId và appId của Firebase");
    }
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail || !password) {
      throw new Error("Vui lòng nhập đầy đủ Email và Mật khẩu");
    }
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return formatAuthUser(cred.user);
  }

  async function registerEmailPassword(cfg, email, password) {
    if (!init(cfg)) {
      throw new Error("Vui lòng nhập đầy đủ apiKey, authDomain, projectId và appId của Firebase");
    }
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail || !password || password.length < 6) {
      throw new Error("Email hợp lệ và mật khẩu tối thiểu 6 ký tự");
    }
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    return formatAuthUser(cred.user);
  }

  async function logout(cfg) {
    if (!init(cfg)) return;
    await signOut(auth);
  }

  function subscribeUserTrips(cfg, uid, onTrips, onError) {
    if (!init(cfg) || !uid) return () => {};
    const q = query(collection(db, "trips"), where("memberIds", "array-contains", uid));
    return onSnapshot(
      q,
      (snap) => {
        const trips = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onTrips(trips);
      },
      (err) => onError?.(err)
    );
  }

  async function upsertTrip(cfg, trip, uid) {
    if (!init(cfg) || !uid || !trip?.id) return false;
    const docRef = doc(db, "trips", trip.id);
    await setDoc(
      docRef,
      {
        ...trip,
        ownerId: trip.ownerId || uid,
        memberIds: Array.isArray(trip.memberIds) && trip.memberIds.length ? trip.memberIds : [uid],
        membersMap: trip.membersMap && Object.keys(trip.membersMap).length ? trip.membersMap : { [uid]: "owner" },
        syncedAt: serverTimestamp()
      },
      { merge: true }
    );
    return true;
  }

  async function patchTrip(cfg, tripId, patch) {
    if (!init(cfg) || !tripId || !patch) return false;
    await updateDoc(doc(db, "trips", tripId), {
      ...patch,
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function removeTrip(cfg, tripId) {
    if (!init(cfg) || !tripId) return false;
    await deleteDoc(doc(db, "trips", tripId));
    return true;
  }

  async function addMemberToTrip(cfg, tripId, member) {
    if (!init(cfg) || !tripId || !member?.uid) return false;
    const role = ["owner", "editor", "viewer"].includes(member.role) ? member.role : "editor";
    await updateDoc(doc(db, "trips", tripId), {
      memberIds: arrayUnion(member.uid),
      [`membersMap.${member.uid}`]: role,
      membersMeta: arrayUnion({
        uid: member.uid,
        displayName: member.displayName || `Thành viên (${member.uid.slice(0, 6)})`,
        email: member.email || "",
        role
      }),
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function setMemberRoleInTrip(cfg, tripId, trip, targetUid, role) {
    if (!init(cfg) || !tripId || !targetUid) return false;
    const oldMeta = Array.isArray(trip?.membersMeta) ? trip.membersMeta.find((m) => m.uid === targetUid) : null;
    await updateDoc(doc(db, "trips", tripId), {
      [`membersMap.${targetUid}`]: role,
      ...(oldMeta ? { membersMeta: arrayRemove(oldMeta) } : {}),
      syncedAt: serverTimestamp()
    });
    if (oldMeta) {
      await updateDoc(doc(db, "trips", tripId), {
        membersMeta: arrayUnion({ ...oldMeta, role }),
        syncedAt: serverTimestamp()
      });
    }
    return true;
  }

  async function removeMemberFromTrip(cfg, tripId, trip, targetUid) {
    if (!init(cfg) || !tripId || !targetUid) return false;
    const oldMeta = (Array.isArray(trip?.membersMeta) ? trip.membersMeta : []).filter((m) => m.uid === targetUid);
    await updateDoc(doc(db, "trips", tripId), {
      memberIds: arrayRemove(targetUid),
      [`membersMap.${targetUid}`]: deleteField(),
      ...(oldMeta.length ? { membersMeta: arrayRemove(...oldMeta) } : {}),
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function updateInviteConfig(cfg, tripId, invite) {
    if (!init(cfg) || !tripId) return false;
    await updateDoc(doc(db, "trips", tripId), {
      invite,
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function fetchTripByInviteCode(cfg, code) {
    if (!init(cfg) || !code) return null;
    const cleanCode = String(code).trim().toUpperCase();
    const q = query(
      collection(db, "trips"),
      where("invite.code", "==", cleanCode),
      where("invite.enabled", "==", true)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  }

  async function joinTripByInvite(cfg, tripId, user, invite) {
    if (!init(cfg) || !tripId || !user?.uid) return false;
    if (invite?.mode === "approval") {
      await updateDoc(doc(db, "trips", tripId), {
        pendingMembers: arrayUnion({
          uid: user.uid,
          displayName: user.displayName || `Thành viên (${user.uid.slice(0, 6)})`,
          email: user.email || "",
          requestedAt: new Date().toISOString()
        }),
        syncedAt: serverTimestamp()
      });
      return true;
    }

    const assignedRole = ["viewer", "editor"].includes(invite?.defaultRole) ? invite.defaultRole : "viewer";
    await updateDoc(doc(db, "trips", tripId), {
      memberIds: arrayUnion(user.uid),
      [`membersMap.${user.uid}`]: assignedRole,
      membersMeta: arrayUnion({
        uid: user.uid,
        displayName: user.displayName || `Thành viên (${user.uid.slice(0, 6)})`,
        email: user.email || "",
        role: assignedRole
      }),
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function approvePendingMember(cfg, tripId, pendingItem, role) {
    if (!init(cfg) || !tripId || !pendingItem?.uid) return false;
    const assignedRole = ["viewer", "editor"].includes(role) ? role : "viewer";
    await updateDoc(doc(db, "trips", tripId), {
      pendingMembers: arrayRemove(pendingItem),
      memberIds: arrayUnion(pendingItem.uid),
      [`membersMap.${pendingItem.uid}`]: assignedRole,
      membersMeta: arrayUnion({
        uid: pendingItem.uid,
        displayName: pendingItem.displayName || `Thành viên (${pendingItem.uid.slice(0, 6)})`,
        email: pendingItem.email || "",
        role: assignedRole
      }),
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function rejectPendingMember(cfg, tripId, pendingItem) {
    if (!init(cfg) || !tripId || !pendingItem?.uid) return false;
    await updateDoc(doc(db, "trips", tripId), {
      pendingMembers: arrayRemove(pendingItem),
      syncedAt: serverTimestamp()
    });
    return true;
  }

  async function uploadImageToBlob(file, endpoint = "/api/upload-image") {
    if (!file) throw new Error("Chưa chọn file ảnh");
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      throw new Error("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error("File ảnh vượt quá 5MB");
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        "x-file-name": encodeURIComponent(file.name)
      },
      body: file
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Không tải được ảnh lên Vercel Blob (${res.status})`);
    }
    return {
      url: data.url,
      pathname: data.pathname || "",
      sourceName: file.name
    };
  }

  return {
    observeAuth,
    loginGoogle,
    loginEmailPassword,
    registerEmailPassword,
    logout,
    subscribeUserTrips,
    upsertTrip,
    patchTrip,
    removeTrip,
    addMemberToTrip,
    setMemberRoleInTrip,
    removeMemberFromTrip,
    updateInviteConfig,
    fetchTripByInviteCode,
    joinTripByInvite,
    approvePendingMember,
    rejectPendingMember,
    uploadImageToBlob
  };
}
