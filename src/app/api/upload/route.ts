import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSafeDatabaseErrorLog } from "@/lib/database-diagnostics";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_CONTENT_LENGTH_BYTES = 3 * 1024 * 1024;

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  switch (mimeType) {
    case "image/png":
      return (
        buf.length >= 4 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    case "image/jpeg":
      return (
        buf.length >= 3 &&
        buf[0] === 0xff &&
        buf[1] === 0xd8 &&
        buf[2] === 0xff
      );
    case "image/webp":
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "application/pdf":
      return (
        buf.length >= 5 &&
        buf.subarray(0, 5).toString("ascii") === "%PDF-"
      );
    default:
      return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userKey = session.user.id || session.user.email;
    const rateLimit = checkRateLimit(`upload:${userKey}`, 20, 10 * 60_000);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many upload requests. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_CONTENT_LENGTH_BYTES
      ) {
        return NextResponse.json(
          { error: "File too large (max 2MB)" },
          { status: 413 }
        );
      }
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data" },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    const rawType = formData.get("type");
    const uploadType = typeof rawType === "string" ? rawType : "attachment";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File too large (max 2MB)" },
        { status: 400 }
      );
    }

    if (uploadType === "avatar") {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
        return NextResponse.json(
          { error: "Avatar must be PNG, JPEG, or WebP." },
          { status: 400 }
        );
      }
    } else if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported file type. Allowed: PNG, JPEG, WebP, PDF." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { error: "File content does not match declared file type." },
        { status: 400 }
      );
    }

    const base64 = buffer.toString("base64");
    const dataUrl = `data:${file.type};base64,${base64}`;
    if (uploadType === "avatar") {
      await connectDB();
      const user = await User.findOne({ email: session.user.email });
      if (user) {
        user.avatar = dataUrl;
        await user.save();
      }
    } else if (uploadType === "resume") {
      await connectDB();
      const user = await User.findOne({ email: session.user.email });
      if (user) {
        user.resumeUrl = dataUrl;
        await user.save();
      }
    }
    return NextResponse.json({ url: dataUrl });
  } catch (error) {
    console.error("Upload error:", getSafeDatabaseErrorLog(error));
    return NextResponse.json(
      { error: "Failed to process upload." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  return NextResponse.json(
    { error: "File deletion is not yet supported" },
    { status: 501 }
  );
}
