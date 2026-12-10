export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const firebaseConfig = {
    apiKey: process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "AIzaSyCJyEa4EH5hDa52Yz2CBuIHWG-wlQVxhj4",
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN || "demoproject-3bd8d.firebaseapp.com",
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "demoproject-3bd8d",
    appId: process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || "1:1062437936309:web:5329c31e31af32838732fc",
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "demoproject-3bd8d.firebasestorage.app",
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "1062437936309"
  };

  return res.status(200).json({
    firebaseConfig,
    blobEndpoint: process.env.BLOB_UPLOAD_ENDPOINT || "/api/upload-image"
  });
}
