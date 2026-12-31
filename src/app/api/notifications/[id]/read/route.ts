import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Notification, User } from "@/lib/models";
import { isValidObjectId } from "@/lib/auth-guards";
import { getSafeDatabaseErrorLog } from "@/lib/database-diagnostics";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    void req;
    const { id } = await params;
    const session = await auth();
    if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid notification ID" }, { status: 400 });
    }
    await connectDB();
    const user = await User.findOne({ email: session.user.email }).select("_id").lean();
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const updated = await Notification.findOneAndUpdate(
      { _id: id, userId: user._id },
      { isRead: true },
      { new: true }
    );
    if (!updated) return NextResponse.json({ error: "Notification not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Mark notification read error:", getSafeDatabaseErrorLog(error));
    return NextResponse.json({ error: "Failed to update notification." }, { status: 500 });
  }
}
