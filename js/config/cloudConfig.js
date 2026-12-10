import { hasValidFirebaseConfig } from "../storage/firebaseSync.js";

export const CODE_CLOUD_CONFIG = {
  firebaseConfig: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: ""
  },
  blobEndpoint: "/api/upload-image"
};

export async function resolveCloudConfig(state = {}) {
  const fromState = state?.firebaseConfig || {};
  const fromCode = CODE_CLOUD_CONFIG.firebaseConfig || {};

  if (hasValidFirebaseConfig(fromState)) {
    return {
      source: "state/localStorage",
      firebaseConfig: { ...fromCode, ...fromState },
      blobEndpoint: state?.blobEndpoint || CODE_CLOUD_CONFIG.blobEndpoint || "/api/upload-image"
    };
  }

  try {
    const res = await fetch("/api/firebase-config", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (hasValidFirebaseConfig(data?.firebaseConfig)) {
        return {
          source: "vercel-env (/api/firebase-config)",
          firebaseConfig: data.firebaseConfig,
          blobEndpoint: data.blobEndpoint || state?.blobEndpoint || CODE_CLOUD_CONFIG.blobEndpoint || "/api/upload-image"
        };
      }
    }
  } catch {
    // Fallback sang CODE_CLOUD_CONFIG khi offline hoặc chạy local
  }

  return {
    source: "CODE_CLOUD_CONFIG",
    firebaseConfig: { ...fromCode, ...fromState },
    blobEndpoint: state?.blobEndpoint || CODE_CLOUD_CONFIG.blobEndpoint || "/api/upload-image"
  };
}
