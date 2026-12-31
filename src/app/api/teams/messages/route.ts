import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Message } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";

interface PopulatedSender {
  _id: { toString(): string };
  name: string;
  avatar?: string;
}

interface PopulatedMessage {
  _id: { toString(): string };
  content: string;
  senderId: PopulatedSender | null;
  createdAt: Date;
}

async function resolveSessionUser() {
  const session = await auth();
  const email = session?.user?.email;
  const id = session?.user?.id;
  if (!email && !id) {
    return { status: 401 as const, user: null };
  }
  await connectDB();
  const user = email
    ? await User.findOne({ email }).select("_id name avatar").lean()
    : id && isValidObjectId(id)
      ? await User.findById(id).select("_id name avatar").lean()
      : null;
  if (!user) {
    return { status: 404 as const, user: null };
  }
  return { status: 200 as const, user };
}

export async function GET(req: Request) {
  const { status, user } = await resolveSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: status === 401 ? "Unauthorized" : "User not found" },
      { status }
    );
  }
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) {
    return NextResponse.json({ error: "Not a team member" }, { status: 403 });
  }
  const messages = await Message.find({ projectId })
    .select("content senderId createdAt")
    .populate("senderId", "name avatar")
    .sort({ createdAt: -1, _id: -1 })
    .limit(200)
    .lean();
  return NextResponse.json(
    (messages as unknown as PopulatedMessage[]).reverse().map((m) => {
      const senderId = m.senderId?._id?.toString() ?? "";
      return {
        id: m._id.toString(),
        content: m.content,
        senderId,
        createdAt: m.createdAt,
        sender: m.senderId
          ? { id: senderId, name: m.senderId.name, avatar: m.senderId.avatar }
          : { id: "", name: "Deleted user" },
      };
    })
  );
}

export async function POST(req: Request) {
  const { status, user } = await resolveSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: status === 401 ? "Unauthorized" : "User not found" },
      { status }
    );
  }

  const rl = checkRateLimit(`team-message:${user._id.toString()}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many messages. Please retry in ${rl.retryAfterSeconds}s.` },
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
  if (typeof body?.content !== "string") {
    return NextResponse.json({ error: "Message content is required" }, { status: 400 });
  }
  const content = body.content.trim();
  if (!content || content.length > 2000) {
    return NextResponse.json(
      { error: "Message content must be between 1 and 2000 characters" },
      { status: 400 }
    );
  }
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });

  const message = await Message.create({ content, senderId: user._id, projectId });
  return NextResponse.json(
    {
      id: message._id.toString(),
      content: message.content,
      senderId: user._id.toString(),
      projectId: message.projectId.toString(),
      createdAt: message.createdAt,
      sender: { id: user._id.toString(), name: user.name, avatar: user.avatar },
    },
    { status: 201 }
  );
}
