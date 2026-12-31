"use server";

import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import { getUserQuotaSummary, type UserQuotaSummary } from "@/lib/ai/rate-limiter";
import { getSafeDatabaseErrorLog } from "@/lib/database-diagnostics";
import { type PlanType } from "@/lib/plans";
import { revalidatePath } from "next/cache";

export async function getUserSubscriptionStatus(): Promise<{
  summary?: UserQuotaSummary;
  error?: string;
}> {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return { error: "Unauthorized" };
    }

    await connectDB();
    const user = await User.findOne({ email: session.user.email });
    if (!user) return { error: "User not found" };

    const summary = await getUserQuotaSummary(user._id.toString());
    return { summary };
  } catch (error: unknown) {
    console.error(
      "Error fetching subscription status:",
      getSafeDatabaseErrorLog(error)
    );
    return { error: "Failed to load subscription details." };
  }
}

export async function upgradeUserPlan(
  targetPlan: PlanType = "PRO",
  billingCycle: "monthly" | "annual" = "monthly"
): Promise<{ success?: boolean; plan?: PlanType; error?: string }> {
  void targetPlan;
  void billingCycle;
  const session = await auth();
  if (!session?.user?.email) {
    return { error: "Please sign in to upgrade your plan." };
  }

  return {
    error:
      "Paid checkout is not enabled yet. Pro upgrades will open once payment verification is connected.",
  };
}

export async function cancelUserSubscription(): Promise<{ success?: boolean; error?: string }> {
  try {
    const session = await auth();
    if (!session?.user?.email) return { error: "Unauthorized" };

    await connectDB();
    const user = await User.findOne({ email: session.user.email });
    if (!user) return { error: "User not found" };

    user.plan = "FREE";
    user.planExpiresAt = undefined;
    await user.save();

    revalidatePath(`/dashboard`);
    revalidatePath(`/pricing`);
    return { success: true };
  } catch (error: unknown) {
    console.error(
      "Error cancelling subscription:",
      getSafeDatabaseErrorLog(error)
    );
    return { error: "Failed to cancel subscription." };
  }
}
