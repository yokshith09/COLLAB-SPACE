import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Project } from "@/lib/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { escapeRegex } from "@/lib/utils";

const ALLOWED_STATUSES = new Set(["OPEN", "FULL", "ACTIVE"]);

export async function GET(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const rl = checkRateLimit(`search:${ip}`, 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().slice(0, 80);
  const domain = (searchParams.get("domain") || "").trim().slice(0, 60);
  const status = (searchParams.get("status") || "").trim().toUpperCase();
  const page = Math.min(100, Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1));
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));

  if (!query) return NextResponse.json({ results: [], total: 0, page, limit, totalPages: 0 });

  await connectDB();
  const safeQuery = escapeRegex(query);
  const filter: Record<string, unknown> = {
    status: ALLOWED_STATUSES.has(status) ? status : { $in: ["OPEN", "FULL", "ACTIVE"] },
    isPrivate: { $ne: true },
    $or: [
      { title: { $regex: safeQuery, $options: "i" } },
      { description: { $regex: safeQuery, $options: "i" } },
      { problemStatement: { $regex: safeQuery, $options: "i" } },
      { requiredSkills: { $regex: safeQuery, $options: "i" } },
    ],
  };
  if (domain) filter.domain = domain;

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .select("title description domain status teamSizeMax deadline ownerId")
      .populate("ownerId", "name avatar")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const results = (
    projects as unknown as Array<{
      _id: { toString(): string };
      title: string;
      description: string;
      domain: string;
      status: string;
      teamSizeMax: number;
      deadline?: Date;
      ownerId?: { name?: string; avatar?: string } | null;
    }>
  ).map((p) => ({
    id: p._id.toString(),
    title: p.title,
    description: p.description,
    domain: p.domain,
    status: p.status,
    teamSizeMax: p.teamSizeMax,
    deadline: p.deadline,
    owner: p.ownerId ? { name: p.ownerId.name ?? "Unknown", avatar: p.ownerId.avatar } : null,
  }));

  return NextResponse.json({
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  });
}
