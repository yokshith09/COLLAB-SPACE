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
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = req.headers.get("authorization") || "";
  return safeTimingEqual(authHeader, `Bearer ${secret}`);
}

export function isValidObjectId(id: string | null | undefined): id is string {
  return typeof id === "string" && mongoose.isValidObjectId(id);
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
