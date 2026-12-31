export function getDatabaseDiagnostic(error: unknown): { code: string; message: string } {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();

  if (msg.includes("e11000") || msg.includes("duplicate key")) {
    return { code: "DUPLICATE_KEY", message: "An account already exists for this email." };
  }
  if (msg.includes("etimedout") || msg.includes("econnrefused") || msg.includes("enotfound")) {
    return { code: "DB_UNREACHABLE", message: "Service is temporarily unavailable. Please try again later." };
  }
  if (msg.includes("authentication failed") || msg.includes("auth failed")) {
    return { code: "DB_AUTH_FAILED", message: "Service is temporarily unavailable. Please try again later." };
  }
  if (msg.includes("ssl") || msg.includes("certificate")) {
    return { code: "DB_SSL", message: "Service is temporarily unavailable. Please try again later." };
  }
  return { code: "DB_ERROR", message: "A database error occurred. Please try again later." };
}

export function getSafeDatabaseErrorLog(error: unknown) {
  const diagnostic = getDatabaseDiagnostic(error);
  return { code: diagnostic.code, message: error instanceof Error ? error.name : "UnknownError" };
}
