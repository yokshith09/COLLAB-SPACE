import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User, Message } from "@/lib/models";
import { getActiveTeamMembership, isValidObjectId } from "@/lib/auth-guards";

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

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  if (!isValidObjectId(projectId)) return NextResponse.json([]);
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json([]);
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json([]);
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json([]);
  const messages = await Message.find({ projectId })
    .populate("senderId", "id name avatar")
    .sort({ createdAt: "asc" })
    .lean();
  return NextResponse.json(
    (messages as unknown as PopulatedMessage[]).map((m) => {
      const senderId = m.senderId?._id?.toString() ?? "";
      return {
        id: m._id.toString(),
        content: m.content,
        senderId,
        createdAt: m.createdAt,
        sender: m.senderId
          ? { id: senderId, name: m.senderId.name, avatar: m.senderId.avatar }
          : { id: "", name: "Deleted user", avatar: undefined },
      };
    })
  );
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await connectDB();
  const user = await User.findOne({ email: session.user.email });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!isValidObjectId(projectId)) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }
  if (!content) {
    return NextResponse.json({ error: "Message content is required" }, { status: 400 });
  }
  const membership = await getActiveTeamMembership(user._id.toString(), projectId);
  if (!membership) return NextResponse.json({ error: "Not a team member" }, { status: 403 });
  const message = await Message.create({ content, senderId: user._id, projectId });
  return NextResponse.json({
    ...message.toObject(),
    id: message._id.toString(),
    sender: { id: user._id.toString(), name: user.name, avatar: user.avatar },
  }, { status: 201 });
}
