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
      Project.find({ ownerId: currentUserId })
        .select("_id")
        .lean<LeanIdDoc[]>(),
      TeamMember.find({
        userId: targetUserId,
        removedAt: { $exists: false },
      })
        .select("projectId")
        .lean<LeanProjectIdRef[]>(),
      Project.find({ ownerId: targetUserId })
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

  for (const row of targetTeams) {
    if (currentProjectIds.has(row.projectId.toString())) {
      return true;
    }
  }
  for (const row of targetOwned) {
    if (currentProjectIds.has(row._id.toString())) {
      return true;
    }
  }

  return false;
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

  await Notification.create({
    userId: targetUserId,
    type: "skill_endorsement",
    message: `${currentUser?.name || "A teammate"} endorsed you for ${canonicalSkill}!`,
    link: `/profile/${targetUserId}`,
  });

  // Gamification hook: 5 points for receiving an endorsement
  const { awardPoints } = await import("@/lib/gamification");
  await awardPoints(targetUserId, 5);

  revalidatePath(`/profile/${targetUserId}`);
  return { success: true, skill: canonicalSkill };
}

export async function removeEndorsement(
  targetUserId: string,
  skill: string
): Promise<ActionResult> {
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
}

const MAX_TESTIMONIALS = 50;

export async function addTestimonial(
  targetUserId: string,
  relation: string,
  text: string
): Promise<ActionResult> {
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
    existing.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    existing.splice(0, existing.length - (MAX_TESTIMONIALS - 1));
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

  await Notification.create({
    userId: targetUserId,
    type: "testimonial",
    message: `${currentUser?.name || "A teammate"} left you a testimonial.`,
    link: `/profile/${targetUserId}`,
  });

  revalidatePath(`/profile/${targetUserId}`);
  return { success: true, updated: false };
}

export async function deleteTestimonial(
  targetUserId: string,
  testimonialId: string
): Promise<ActionResult> {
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
}
