import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";

function parseOptionalHttpUrl(
  value: unknown,
  fieldName: string
): { valid: true; url: string | undefined } | { valid: false; error: string } {
  if (value === null || value === undefined) {
    return { valid: true, url: undefined };
  }
  if (typeof value !== "string") {
    return { valid: false, error: `Invalid ${fieldName}` };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: true, url: undefined };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: `${fieldName} must use http:// or https://` };
    }
    return { valid: true, url: trimmed };
  } catch {
    return { valid: false, error: `${fieldName} must be a valid http:// or https:// URL` };
  }
}

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { name, bio, githubUrl, linkedinUrl, avatar, resumeUrl, skills, domains } = body;

  if (githubUrl !== undefined) {
    const parsedGithub = parseOptionalHttpUrl(githubUrl, "githubUrl");
    if (!parsedGithub.valid) {
      return NextResponse.json({ error: parsedGithub.error }, { status: 400 });
    }
    user.githubUrl = parsedGithub.url;
  }

  if (linkedinUrl !== undefined) {
    const parsedLinkedin = parseOptionalHttpUrl(linkedinUrl, "linkedinUrl");
    if (!parsedLinkedin.valid) {
      return NextResponse.json({ error: parsedLinkedin.error }, { status: 400 });
    }
    user.linkedinUrl = parsedLinkedin.url;
  }

  if (typeof name === "string" && name.trim()) user.name = name.trim();
  user.bio = typeof bio === "string" ? bio.trim() || undefined : undefined;
  if (typeof avatar === "string" && avatar) user.avatar = avatar;
  if (resumeUrl !== undefined) {
    user.resumeUrl = typeof resumeUrl === "string" && resumeUrl ? resumeUrl : undefined;
  }
  if (Array.isArray(skills)) {
    user.skills = skills.filter((s): s is string => typeof s === "string");
  }
  if (Array.isArray(domains)) {
    user.domains = domains.filter((d): d is string => typeof d === "string");
  }
  await user.save();
  return NextResponse.json({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    bio: user.bio,
    githubUrl: user.githubUrl,
    linkedinUrl: user.linkedinUrl,
    resumeUrl: user.resumeUrl,
    skills: user.skills,
    domains: user.domains,
    points: user.points,
    badges: user.badges,
    plan: user.plan,
  });
}
