const ALLOWED_IMAGE_DATA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_RESUME_DATA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

const MAX_URL_LENGTH = 2048;
const MAX_MEDIA_BYTES = 2 * 1024 * 1024;
// 2 MB raw -> ~2.67 MB base64 + data header overhead
const MAX_DATA_URL_LENGTH = Math.ceil((MAX_MEDIA_BYTES * 4) / 3) + 128;

export function normalizeQueryParam(
  value: string | string[] | undefined,
  maxLength = 200
): string {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return "";
  return first.trim().slice(0, maxLength);
}

export function sanitizeCallbackPath(
  value: unknown,
  fallback = "/dashboard"
): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return fallback;
  return trimmed;
}

export function parseHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(value: unknown): boolean {
  return parseHttpUrl(value) !== null;
}

function hasValidMagicBytes(mime: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (mime === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.toString("ascii", 0, 4) === "RIFF" &&
      buf.toString("ascii", 8, 12) === "WEBP"
    );
  }
  if (mime === "application/pdf") {
    return buf.length >= 5 && buf.toString("ascii", 0, 5) === "%PDF-";
  }
  return false;
}

export function parseAllowedMediaUrl(
  value: unknown,
  kind: "avatar" | "resume"
): { valid: boolean; value?: string; error?: string } {
  if (value === null || value === "") {
    return { valid: true, value: undefined };
  }
  if (typeof value !== "string") {
    return { valid: false, error: `Invalid ${kind} URL.` };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: true, value: undefined };
  }

  if (trimmed.startsWith("data:")) {
    if (trimmed.length > MAX_DATA_URL_LENGTH) {
      return { valid: false, error: `${kind} file exceeds 2MB limit.` };
    }
    const match = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
    if (!match) {
      return { valid: false, error: `Invalid ${kind} data format.` };
    }
    const mime = match[1].toLowerCase();
    const allowlist =
      kind === "avatar" ? ALLOWED_IMAGE_DATA_MIMES : ALLOWED_RESUME_DATA_MIMES;
    if (!allowlist.has(mime)) {
      return {
        valid: false,
        error:
          kind === "avatar"
            ? "Avatar must be PNG, JPEG, or WebP."
            : "Resume must be PDF, PNG, JPEG, or WebP.",
      };
    }
    const raw = Buffer.from(match[2], "base64");
    if (raw.length === 0 || raw.length > MAX_MEDIA_BYTES) {
      return { valid: false, error: `${kind} file exceeds 2MB limit.` };
    }
    if (!hasValidMagicBytes(mime, raw)) {
      return {
        valid: false,
        error: `${kind} file content does not match its declared type.`,
      };
    }
    return { valid: true, value: `data:${mime};base64,${match[2]}` };
  }

  const httpUrl = parseHttpUrl(trimmed);
  if (!httpUrl) {
    return {
      valid: false,
      error: `${kind} must be an http(s) URL or a valid uploaded file.`,
    };
  }
  return { valid: true, value: httpUrl };
}

export function isSafeMediaOrHttpUrl(
  value: unknown,
  kind: "avatar" | "resume"
): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith("data:")) {
    const match = /^data:([a-z0-9.+/-]+);base64,[A-Za-z0-9+/=]+$/i.exec(trimmed);
    if (!match) return false;
    const allowlist =
      kind === "avatar" ? ALLOWED_IMAGE_DATA_MIMES : ALLOWED_RESUME_DATA_MIMES;
    return (
      allowlist.has(match[1].toLowerCase()) &&
      trimmed.length <= MAX_DATA_URL_LENGTH
    );
  }
  return isSafeHttpUrl(trimmed);
}

export function parseValidDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function sanitizeStringArray(
  value: unknown,
  options: { maxItems: number; maxItemLength: number; dedupeCaseInsensitive?: boolean }
): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > options.maxItemLength) continue;
    const key = options.dedupeCaseInsensitive ? trimmed.toLowerCase() : trimmed;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= options.maxItems) break;
  }
  return result;
}
