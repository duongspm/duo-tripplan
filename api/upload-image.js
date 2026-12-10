import { put } from "@vercel/blob";

export const config = {
  api: {
    bodyParser: false
  }
};

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const contentType = String(req.headers["content-type"] || "").split(";")[0].trim();
  const contentLength = Number(req.headers["content-length"] || 0);

  if (!ALLOWED_TYPES.has(contentType)) {
    return res.status(400).json({ error: "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP" });
  }

  if (contentLength > MAX_BYTES) {
    return res.status(413).json({ error: "Ảnh vượt quá giới hạn 5MB" });
  }

  try {
    const rawName = decodeURIComponent(String(req.headers["x-file-name"] || `trip-${Date.now()}.jpg`));
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const pathname = `wayfare-sync/${Date.now()}-${safeName}`;

    const blob = await put(pathname, req, {
      access: "public",
      contentType,
      token: process.env.BLOB_READ_WRITE_TOKEN
    });

    return res.status(200).json({
      url: blob.url,
      pathname: blob.pathname,
      uploadedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error("Vercel Blob upload error:", err);
    return res.status(500).json({ error: "Lỗi khi tải ảnh lên Vercel Blob" });
  }
}
