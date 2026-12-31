import crypto from "crypto";
import mongoose from "mongoose";
import { TeamMember } from "@/lib/models";

export function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  return safeTimingEqual(authHeader, `Bearer ${secret}`);
}

export function isValidObjectId(id: string | null | undefined): id is string {
  return typeof id === "string" && mongoose.isValidObjectId(id);
}

export function sameObjectId(
  a: string | mongoose.Types.ObjectId | null | undefined,
  b: string | mongoose.Types.ObjectId | null | undefined
): boolean {
  if (!a || !b) return false;
  const strA = typeof a === "string" ? a : a.toString();
  const strB = typeof b === "string" ? b : b.toString();
  if (!mongoose.isValidObjectId(strA) || !mongoose.isValidObjectId(strB)) {
    return false;
  }
  return new mongoose.Types.ObjectId(strA).equals(new mongoose.Types.ObjectId(strB));
}

export async function getActiveTeamMembership(userId: string, projectId: string) {
  if (!isValidObjectId(userId) || !isValidObjectId(projectId)) {
    return null;
  }
  return TeamMember.findOne({
    userId,
    projectId,
    removedAt: { $exists: false },
  }).lean();
}
