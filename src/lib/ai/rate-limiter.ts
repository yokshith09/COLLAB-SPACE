import { User, Project } from "@/lib/models";
import { PLANS, type PlanType } from "@/lib/plans";
import { connectDB } from "@/lib/mongoose";

export type QuotaAction =
  | "IDEA_VALIDATION"
  | "PRD_GENERATION"
  | "MILESTONE_GENERATION"
  | "PROJECT_CREATION";

export interface QuotaCheckResult {
  allowed: boolean;
  action: QuotaAction;
  plan: PlanType;
  currentUsage: number;
  limit: number;
  remaining: number;
  resetDate: Date;
  isTrialActive?: boolean;
  trialDaysRemaining?: number;
  error?: string;
}

export interface UserQuotaSummary {
  plan: PlanType;
  planName: string;
  isPro: boolean;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  planExpiresAt?: Date;
  resetDate: Date;
  activeProjects: { current: number; limit: number; percentage: number };
  ideaValidations: { current: number; limit: number; percentage: number };
  prdGenerations: { current: number; limit: number; percentage: number };
  milestoneGenerations: { current: number; limit: number; percentage: number };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * DAY_MS;

function getTrialStatus(createdAt: Date | undefined, now: Date) {
  const createdDate = createdAt ? new Date(createdAt) : null;
  const isValidCreated = Boolean(
    createdDate && !Number.isNaN(createdDate.getTime())
  );
  if (!isValidCreated || !createdDate) {
    return { isTrialActive: false, trialDaysRemaining: 0 };
  }
  const trialEndMs = createdDate.getTime() + THIRTY_DAYS_MS;
  const trialDaysRemaining = Math.max(
    0,
    Math.ceil((trialEndMs - now.getTime()) / DAY_MS)
  );
  return {
    isTrialActive: trialDaysRemaining > 0,
    trialDaysRemaining,
  };
}

function getIsProActive(
  plan: PlanType,
  planExpiresAt: Date | undefined,
  now: Date
): boolean {
  if (plan !== "PRO") return false;
  if (!planExpiresAt) return true;
  const expires = new Date(planExpiresAt);
  if (Number.isNaN(expires.getTime())) return false;
  return expires.getTime() > now.getTime();
}

export async function checkAndConsumeQuota(
  userId: string,
  action: QuotaAction
): Promise<QuotaCheckResult> {
  await connectDB();
  const user = await User.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  const now = new Date();
  const rawPlanType: PlanType = user.plan === "PRO" ? "PRO" : "FREE";
  const isProActive = getIsProActive(rawPlanType, user.planExpiresAt, now);
  const effectivePlan: PlanType = isProActive ? "PRO" : "FREE";
  const { isTrialActive, trialDaysRemaining } = getTrialStatus(
    user.createdAt,
    now
  );

  // Atomically reset the 30-day usage cycle when due or missing.
  const resetCutoff = new Date(now.getTime() - THIRTY_DAYS_MS);
  const resetUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      $or: [
        { "aiUsage.lastResetAt": { $exists: false } },
        { "aiUsage.lastResetAt": { $lte: resetCutoff } },
      ],
    },
    {
      $set: {
        "aiUsage.ideaValidations": 0,
        "aiUsage.prdGenerations": 0,
        "aiUsage.milestoneGenerations": 0,
        "aiUsage.lastResetAt": now,
      },
    },
    { new: true }
  );

  const currentDoc = resetUser ?? user;
  const lastReset = currentDoc.aiUsage?.lastResetAt
    ? new Date(currentDoc.aiUsage.lastResetAt)
    : now;
  const nextResetDate = new Date(lastReset.getTime() + THIRTY_DAYS_MS);

  const effectiveLimits =
    isTrialActive || isProActive ? PLANS.PRO.limits : PLANS.FREE.limits;

  const limitMessage = (currentLimit: number) => {
    const label = action.replace(/_/g, " ").toLowerCase();
    if (isProActive || isTrialActive) {
      return `You've reached your limit of ${currentLimit} for ${label} this cycle.`;
    }
    return `Your 30-day free trial has expired and you've reached the Free limit for ${label}. Upgrade to Pro to continue!`;
  };

  if (action === "PROJECT_CREATION") {
    const limit = effectiveLimits.maxActiveProjects;
    const activeCount = await Project.countDocuments({
      ownerId: user._id,
      status: { $in: ["OPEN", "ACTIVE", "FULL"] },
    });

    if (activeCount >= limit) {
      return {
        allowed: false,
        action,
        plan: effectivePlan,
        currentUsage: activeCount,
        limit,
        remaining: 0,
        resetDate: nextResetDate,
        isTrialActive,
        trialDaysRemaining,
        error: limitMessage(limit),
      };
    }

    return {
      allowed: true,
      action,
      plan: effectivePlan,
      currentUsage: activeCount + 1,
      limit,
      remaining: Math.max(0, limit - (activeCount + 1)),
      resetDate: nextResetDate,
      isTrialActive,
      trialDaysRemaining,
    };
  }

  const actionMeta =
    action === "IDEA_VALIDATION"
      ? {
          field: "aiUsage.ideaValidations",
          key: "ideaValidations" as const,
          limit: effectiveLimits.monthlyIdeaValidations,
        }
      : action === "PRD_GENERATION"
      ? {
          field: "aiUsage.prdGenerations",
          key: "prdGenerations" as const,
          limit: effectiveLimits.monthlyPrdGenerations,
        }
      : {
          field: "aiUsage.milestoneGenerations",
          key: "milestoneGenerations" as const,
          limit: effectiveLimits.monthlyMilestoneGenerations,
        };

  if (actionMeta.limit <= 0) {
    return {
      allowed: false,
      action,
      plan: effectivePlan,
      currentUsage: currentDoc.aiUsage?.[actionMeta.key] || 0,
      limit: actionMeta.limit,
      remaining: 0,
      resetDate: nextResetDate,
      isTrialActive,
      trialDaysRemaining,
      error: limitMessage(actionMeta.limit),
    };
  }

  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      $or: [
        { [actionMeta.field]: { $lt: actionMeta.limit } },
        { [actionMeta.field]: { $exists: false } },
      ],
    },
    { $inc: { [actionMeta.field]: 1 } },
    { new: true }
  );

  if (!updated) {
    const latest = await User.findById(user._id).select("aiUsage").lean();
    const currentUsage = latest?.aiUsage?.[actionMeta.key] ?? actionMeta.limit;
    return {
      allowed: false,
      action,
      plan: effectivePlan,
      currentUsage,
      limit: actionMeta.limit,
      remaining: 0,
      resetDate: nextResetDate,
      isTrialActive,
      trialDaysRemaining,
      error: limitMessage(actionMeta.limit),
    };
  }

  const newUsage = updated.aiUsage?.[actionMeta.key] || 0;
  return {
    allowed: true,
    action,
    plan: effectivePlan,
    currentUsage: newUsage,
    limit: actionMeta.limit,
    remaining: Math.max(0, actionMeta.limit - newUsage),
    resetDate: nextResetDate,
    isTrialActive,
    trialDaysRemaining,
  };
}

export async function getUserQuotaSummary(userId: string): Promise<UserQuotaSummary> {
  await connectDB();
  const user = await User.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  const now = new Date();
  const rawPlanType: PlanType = user.plan === "PRO" ? "PRO" : "FREE";
  const isProActive = getIsProActive(rawPlanType, user.planExpiresAt, now);
  const effectivePlan: PlanType = isProActive ? "PRO" : "FREE";
  const { isTrialActive, trialDaysRemaining } = getTrialStatus(
    user.createdAt,
    now
  );

  const effectiveLimits =
    isTrialActive || isProActive ? PLANS.PRO.limits : PLANS.FREE.limits;
  const planConfig = PLANS[effectivePlan];

  const lastReset = user.aiUsage?.lastResetAt
    ? new Date(user.aiUsage.lastResetAt)
    : new Date(0);
  const resetDate = new Date(lastReset.getTime() + THIRTY_DAYS_MS);

  const activeProjectsCount = await Project.countDocuments({
    ownerId: user._id,
    status: { $in: ["OPEN", "ACTIVE", "FULL"] },
  });

  const ideaVal = user.aiUsage?.ideaValidations || 0;
  const prdGen = user.aiUsage?.prdGenerations || 0;
  const mileGen = user.aiUsage?.milestoneGenerations || 0;
  const pct = (current: number, limit: number) =>
    limit > 0 ? Math.min(100, Math.round((current / limit) * 100)) : 100;

  return {
    plan: effectivePlan,
    planName: isTrialActive ? "30-Day All-Access Free Trial" : planConfig.name,
    isPro: isProActive || isTrialActive,
    isTrialActive,
    trialDaysRemaining,
    planExpiresAt: user.planExpiresAt,
    resetDate,
    activeProjects: {
      current: activeProjectsCount,
      limit: effectiveLimits.maxActiveProjects,
      percentage: pct(activeProjectsCount, effectiveLimits.maxActiveProjects),
    },
    ideaValidations: {
      current: ideaVal,
      limit: effectiveLimits.monthlyIdeaValidations,
      percentage: pct(ideaVal, effectiveLimits.monthlyIdeaValidations),
    },
    prdGenerations: {
      current: prdGen,
      limit: effectiveLimits.monthlyPrdGenerations,
      percentage: pct(prdGen, effectiveLimits.monthlyPrdGenerations),
    },
    milestoneGenerations: {
      current: mileGen,
      limit: effectiveLimits.monthlyMilestoneGenerations,
      percentage: pct(mileGen, effectiveLimits.monthlyMilestoneGenerations),
    },
  };
}
