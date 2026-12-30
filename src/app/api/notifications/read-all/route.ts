import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Notification } from "@/lib/models";

export async function PUT() {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await connectDB();
    const user = await User.findOne({ email: session.user.email }).select("_id").lean();
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    await Notification.updateMany({ userId: user._id, isRead: false }, { isRead: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PUT /api/notifications/read-all error:", error);
    return NextResponse.json({ error: "Failed to update notifications" }, { status: 500 });
  }
}
