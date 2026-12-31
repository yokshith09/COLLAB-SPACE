"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import {
  User,
  Project,
  TeamMember,
  Notification,
  CommunityMember,
} from "@/lib/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSafeDatabaseErrorLog } from "@/lib/database-diagnostics";

interface ActionResult {
  success?: true;
  skill?: string;
  updated?: boolean;
  error?: string;
}

interface LeanProjectIdRef {
  projectId: mongoose.Types.ObjectId;
}

interface LeanCommunityIdRef {
  communityId: mongoose.Types.ObjectId;
}

interface LeanIdDoc {
  _id: mongoose.Types.ObjectId;
}

interface EndorsementEntry {
  skill: string;
  endorsers: string[];
}

function normalizeSkill(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function findMatchingEndorsementIndex(
  endorsements: EndorsementEntry[],
  skillLower: string
): number {
  return endorsements.findIndex(
    (entry) => entry.skill.trim().toLowerCase() === skillLower
  );
}

const ACTION_RATE_WINDOW_MS = 10 * 60_000;

async function usersShareActiveProject(
  currentUserId: string,
  targetUserId: string
): Promise<boolean> {
  const [currentTeams, currentOwned, targetTeams, targetOwned] =
    await Promise.all([
      TeamMember.find({
        userId: currentUserId,
        removedAt: { $exists: false },
      })
        .select("projectId")
        .lean<LeanProjectIdRef[]>(),
      Project.find({ ownerId: currentUserId, status: { $ne: "CANCELLED" } })
        .select("_id")
        .lean<LeanIdDoc[]>(),
      TeamMember.find({
        userId: targetUserId,
        removedAt: { $exists: false },
      })
        .select("projectId")
        .lean<LeanProjectIdRef[]>(),
      Project.find({ ownerId: targetUserId, status: { $ne: "CANCELLED" } })
        .select("_id")
        .lean<LeanIdDoc[]>(),
    ]);

  const currentProjectIds = new Set<string>();
  for (const row of currentTeams) {
    currentProjectIds.add(row.projectId.toString());
  }
  for (const row of currentOwned) {
    currentProjectIds.add(row._id.toString());
  }

  const sharedProjectIds = new Set<string>();
  for (const row of targetTeams) {
    const pid = row.projectId.toString();
    if (currentProjectIds.has(pid)) {
      sharedProjectIds.add(pid);
    }
  }
  for (const row of targetOwned) {
    const pid = row._id.toString();
    if (currentProjectIds.has(pid)) {
      sharedProjectIds.add(pid);
    }
  }

  if (sharedProjectIds.size === 0) {
    return false;
  }

  const activeShared = await Project.exists({
    _id: {
      $in: Array.from(sharedProjectIds).map(
        (id) => new mongoose.Types.ObjectId(id)
      ),
    },
    status: { $ne: "CANCELLED" },
  });

  return Boolean(activeShared);
}

async function usersShareCommunity(
  currentUserId: string,
  targetUserId: string
): Promise<boolean> {
  const [currentMemberships, targetMemberships] = await Promise.all([
    CommunityMember.find({ userId: currentUserId })
      .select("communityId")
      .lean<LeanCommunityIdRef[]>(),
    CommunityMember.find({ userId: targetUserId })
      .select("communityId")
      .lean<LeanCommunityIdRef[]>(),
  ]);

  const currentCommunityIds = new Set<string>(
    currentMemberships.map((row) => row.communityId.toString())
  );

  for (const row of targetMemberships) {
    if (currentCommunityIds.has(row.communityId.toString())) {
      return true;
    }
  }

  return false;
}

export async function endorseSkill(
  targetUserId: string,
  skill: string
): Promise<ActionResult> {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    if (!currentUserId || !mongoose.isValidObjectId(currentUserId)) {
      return { error: "Unauthorized" };
    }

    if (!mongoose.isValidObjectId(targetUserId)) {
      return { error: "Invalid user ID" };
    }

    const trimmedSkill = normalizeSkill(skill);
    if (!trimmedSkill) {
      return { error: "Skill is required" };
    }

    if (currentUserId === targetUserId) {
      return { error: "You cannot endorse yourself" };
    }

    const rl = checkRateLimit(
      `endorse:${currentUserId}`,
      30,
      ACTION_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return { error: "Too many endorsement requests. Please try again later." };
    }

    await connectDB();

    const sharesProject = await usersShareActiveProject(
      currentUserId,
      targetUserId
    );

    if (!sharesProject) {
      return {
        error:
          "You can only endorse team members you have collaborated with on a project.",
      };
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return { error: "User not found" };
    }

    const skillLower = trimmedSkill.toLowerCase();
    const canonicalSkill = (targetUser.skills ?? []).find(
      (item) => item.trim().toLowerCase() === skillLower
    );

    if (!canonicalSkill) {
      return { error: "This skill is not listed on the builder's profile." };
    }

    const existingEndorsements: EndorsementEntry[] = (
      targetUser.endorsements ?? []
    ).map((entry) => ({
      skill: entry.skill,
      endorsers: Array.isArray(entry.endorsers)
        ? entry.endorsers.map((id) => id.toString())
        : [],
    }));

    const matchIndex = findMatchingEndorsementIndex(
      existingEndorsements,
      canonicalSkill.toLowerCase()
    );

    if (matchIndex !== -1) {
      const entry = existingEndorsements[matchIndex];
      if (entry.endorsers.includes(currentUserId)) {
        return { error: "You have already endorsed this skill" };
      }
      entry.skill = canonicalSkill;
      entry.endorsers.push(currentUserId);
    } else {
      existingEndorsements.push({
        skill: canonicalSkill,
        endorsers: [currentUserId],
      });
    }

    targetUser.endorsements = existingEndorsements;
    await targetUser.save();

    const currentUser = await User.findById(currentUserId)
      .select("name")
      .lean<{ name?: string } | null>();

    const message = `${currentUser?.name || "A teammate"} endorsed you for ${canonicalSkill}!`;
    const link = `/profile/${targetUserId}`;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingNotif = await Notification.exists({
      userId: targetUserId,
      type: "skill_endorsement",
      message,
      link,
      createdAt: { $gte: since },
    });
    if (!existingNotif) {
      await Notification.create({
        userId: targetUserId,
        type: "skill_endorsement",
        message,
        link,
      });
    }

    // Gamification hook: 5 points for receiving an endorsement
    const { awardPoints } = await import("@/lib/gamification");
    await awardPoints(targetUserId, 5);

    revalidatePath(`/profile/${targetUserId}`);
    return { success: true, skill: canonicalSkill };
  } catch (error) {
    console.error("Endorse skill error:", getSafeDatabaseErrorLog(error));
    return { error: "Failed to endorse skill. Please try again." };
  }
}

export async function removeEndorsement(
  targetUserId: string,
  skill: string
): Promise<ActionResult> {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    if (!currentUserId || !mongoose.isValidObjectId(currentUserId)) {
      return { error: "Unauthorized" };
    }

    if (!mongoose.isValidObjectId(targetUserId)) {
      return { error: "Invalid user ID" };
    }

    const trimmedSkill = normalizeSkill(skill);
    if (!trimmedSkill) {
      return { error: "Skill is required" };
    }

    if (currentUserId === targetUserId) {
      return { error: "Invalid request" };
    }

    const rl = checkRateLimit(
      `endorse:${currentUserId}`,
      30,
      ACTION_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return { error: "Too many endorsement requests. Please try again later." };
    }

    await connectDB();

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return { error: "User not found" };
    }

    const existingEndorsements: EndorsementEntry[] = (
      targetUser.endorsements ?? []
    ).map((entry) => ({
      skill: entry.skill,
      endorsers: Array.isArray(entry.endorsers)
        ? entry.endorsers.map((id) => id.toString())
        : [],
    }));

    const matchIndex = findMatchingEndorsementIndex(
      existingEndorsements,
      trimmedSkill.toLowerCase()
    );

    if (matchIndex === -1) {
      return { error: "Endorsement not found" };
    }

    const matchedEntry = existingEndorsements[matchIndex];
    const hadEndorsed = matchedEntry.endorsers.includes(currentUserId);
    if (!hadEndorsed) {
      return { error: "You have not endorsed this skill" };
    }

    const removedSkill = matchedEntry.skill;
    const remainingEndorsers = matchedEntry.endorsers.filter(
      (id) => id !== currentUserId
    );

    if (remainingEndorsers.length === 0) {
      existingEndorsements.splice(matchIndex, 1);
    } else {
      matchedEntry.endorsers = remainingEndorsers;
    }

    targetUser.endorsements = existingEndorsements;
    targetUser.points = Math.max(0, (targetUser.points ?? 0) - 5);
    await targetUser.save();

    revalidatePath(`/profile/${targetUserId}`);
    return { success: true, skill: removedSkill };
  } catch (error) {
    console.error("Remove endorsement error:", getSafeDatabaseErrorLog(error));
    return { error: "Failed to remove endorsement. Please try again." };
  }
}

const MAX_TESTIMONIALS = 50;

export async function addTestimonial(
  targetUserId: string,
  relation: string,
  text: string
): Promise<ActionResult> {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    if (!currentUserId || !mongoose.isValidObjectId(currentUserId)) {
      return { error: "Unauthorized" };
    }

    if (!mongoose.isValidObjectId(targetUserId)) {
      return { error: "Invalid user ID" };
    }

    if (currentUserId === targetUserId) {
      return { error: "You cannot leave a testimonial for yourself." };
    }

    const trimmedRelation = typeof relation === "string" ? relation.trim() : "";
    const trimmedText = typeof text === "string" ? text.trim() : "";

    if (trimmedRelation.length < 2 || trimmedRelation.length > 80) {
      return { error: "Relation must be between 2 and 80 characters." };
    }

    if (trimmedText.length < 10 || trimmedText.length > 400) {
      return { error: "Testimonial must be between 10 and 400 characters." };
    }

    const rl = checkRateLimit(
      `testimonial:${currentUserId}`,
      10,
      ACTION_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return {
        error: "Too many testimonial submissions. Please try again later.",
      };
    }

    await connectDB();

    const [sharesProject, sharesCommunity] = await Promise.all([
      usersShareActiveProject(currentUserId, targetUserId),
      usersShareCommunity(currentUserId, targetUserId),
    ]);

    if (!sharesProject && !sharesCommunity) {
      return {
        error:
          "You can only leave a testimonial for someone you share an active project or community with.",
      };
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return { error: "User not found" };
    }

    const existing = targetUser.testimonials ?? [];
    const existingIndex = existing.findIndex(
      (entry) => entry.authorId.toString() === currentUserId
    );

    if (existingIndex !== -1) {
      existing[existingIndex].relation = trimmedRelation;
      existing[existingIndex].text = trimmedText;
      existing[existingIndex].createdAt = new Date();
      targetUser.testimonials = existing;
      targetUser.markModified("testimonials");
      await targetUser.save();

      revalidatePath(`/profile/${targetUserId}`);
      return { success: true, updated: true };
    }

    if (existing.length >= MAX_TESTIMONIALS) {
      return {
        error:
          "This builder has reached the maximum number of testimonials (50).",
      };
    }

    existing.push({
      authorId: new mongoose.Types.ObjectId(currentUserId),
      relation: trimmedRelation,
      text: trimmedText,
      createdAt: new Date(),
    });

    targetUser.testimonials = existing;
    targetUser.markModified("testimonials");
    await targetUser.save();

    const currentUser = await User.findById(currentUserId)
      .select("name")
      .lean<{ name?: string } | null>();

    const message = `${currentUser?.name || "A teammate"} left you a testimonial.`;
    const link = `/profile/${targetUserId}`;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingNotif = await Notification.exists({
      userId: targetUserId,
      type: "testimonial",
      message,
      link,
      createdAt: { $gte: since },
    });
    if (!existingNotif) {
      await Notification.create({
        userId: targetUserId,
        type: "testimonial",
        message,
        link,
      });
    }

    revalidatePath(`/profile/${targetUserId}`);
    return { success: true, updated: false };
  } catch (error) {
    console.error("Add testimonial error:", getSafeDatabaseErrorLog(error));
    return { error: "Failed to submit testimonial. Please try again." };
  }
}

export async function deleteTestimonial(
  targetUserId: string,
  testimonialId: string
): Promise<ActionResult> {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    if (!currentUserId || !mongoose.isValidObjectId(currentUserId)) {
      return { error: "Unauthorized" };
    }

    if (
      !mongoose.isValidObjectId(targetUserId) ||
      !mongoose.isValidObjectId(testimonialId)
    ) {
      return { error: "Invalid request" };
    }

    const rl = checkRateLimit(
      `testimonial:${currentUserId}`,
      20,
      ACTION_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return { error: "Too many requests. Please try again later." };
    }

    await connectDB();

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return { error: "User not found" };
    }

    const existing = targetUser.testimonials ?? [];
    const index = existing.findIndex(
      (entry) => entry._id?.toString() === testimonialId
    );

    if (index === -1) {
      return { error: "Testimonial not found" };
    }

    const entry = existing[index];
    const isAuthor = entry.authorId.toString() === currentUserId;
    const isOwner = currentUserId === targetUserId;

    if (!isAuthor && !isOwner) {
      return { error: "You do not have permission to delete this testimonial." };
    }

    existing.splice(index, 1);
    targetUser.testimonials = existing;
    targetUser.markModified("testimonials");
    await targetUser.save();

    revalidatePath(`/profile/${targetUserId}`);
    return { success: true };
  } catch (error) {
    console.error("Delete testimonial error:", getSafeDatabaseErrorLog(error));
    return { error: "Failed to delete testimonial. Please try again." };
  }
}
