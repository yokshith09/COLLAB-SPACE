import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Note } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const session = await auth();
  const sessionEmail = session?.user?.email;
  const sessionId = session?.user?.id;
  if (!sessionEmail && !sessionId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const user = sessionEmail
    ? await User.findOne({ email: sessionEmail }).select("_id name").lean()
    : sessionId && isValidObjectId(sessionId)
      ? await User.findById(sessionId).select("_id name").lean()
      : null;
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const rl = checkRateLimit(`team-note:${user._id.toString()}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  if (typeof body?.title !== "string" || typeof body?.content !== "string") {
    return NextResponse.json({ error: "Title and content are required" }, { status: 400 });
  }
  const title = body.title.trim();
  const content = body.content.trim();
  if (!title || title.length > 120) {
    return NextResponse.json(
      { error: "Title must be between 1 and 120 characters" },
      { status: 400 }
    );
  }
  if (!content || content.length > 20000) {
    return NextResponse.json(
      { error: "Content must be between 1 and 20,000 characters" },
      { status: 400 }
    );
  }

  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });

  const note = await Note.create({ title, content, projectId, createdBy: user._id });
  return NextResponse.json(
    {
      id: note._id.toString(),
      title: note.title,
      content: note.content,
      projectId: note.projectId.toString(),
      createdBy: user._id.toString(),
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      author: { id: user._id.toString(), name: user.name },
    },
    { status: 201 }
  );
}
