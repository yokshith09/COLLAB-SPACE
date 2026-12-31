"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import {
  Community,
  CommunityEvent,
  CommunityMember,
  Project,
  User,
  type CommunityEventFormat,
  type CommunityMemberRole,
} from "@/lib/models";
import { COMMUNITY_DOMAINS } from "@/lib/models/Community";
import { isValidObjectId, safeTimingEqual, sameObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseValidDate, sanitizeStringArray } from "@/lib/validation";

const VALID_MEMBER_ROLES = new Set<CommunityMemberRole>(["ADMIN", "MODERATOR", "MEMBER"]);
const VALID_DOMAINS = new Set<string>(COMMUNITY_DOMAINS);
const RESERVED_SLUGS = new Set(["new", "edit", "settings", "api"]);
const VALID_EVENT_FORMATS = new Set<CommunityEventFormat>([
  "HACKATHON",
  "BUILD_NIGHT",
  "WORKSHOP",
  "DEMO_DAY",
  "MEETUP",
]);

interface CreateCommunityInput {
  name: string;
  tagline: string;
  description: string;
  domain: string;
  location?: string;
  tags?: string[];
  rules?: string[];
  isPrivate?: boolean;
}

interface CreateCommunityEventInput {
  title: string;
  description: string;
  format: CommunityEventFormat;
  location: string;
  startsAt: string | Date;
  endsAt?: string | Date | null;
  maxAttendees?: number | null;
}

function slugifyName(raw: string): string {
  const base = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "community";
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

async function getAuthenticatedUser() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email && !session?.user?.id) {
    return null;
  }

  await connectDB();

  if (email) {
    const userByEmail = await User.findOne({ email }).select("_id name email avatar").lean();
    if (userByEmail) return userByEmail;
  }

  if (session?.user?.id && isValidObjectId(session.user.id)) {
    const userById = await User.findById(session.user.id)
      .select("_id name email avatar")
      .lean();
    if (userById) return userById;
  }

  return null;
}

export async function createCommunity(
  input: CreateCommunityInput
): Promise<{ slug?: string; id?: string; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Please sign in to create a community" };

  const rl = checkRateLimit(`create-community:${user._id.toString()}`, 5, 60 * 60_000);
  if (!rl.allowed) {
    return { error: `Too many requests. Please try again in ${rl.retryAfterSeconds}s.` };
  }

  if (!input || typeof input !== "object") {
    return { error: "Invalid community details" };
  }
  if (
    typeof input.name !== "string" ||
    typeof input.tagline !== "string" ||
    typeof input.description !== "string" ||
    typeof input.domain !== "string"
  ) {
    return { error: "Invalid community details" };
  }
  if (input.location !== undefined && typeof input.location !== "string") {
    return { error: "Location must be text" };
  }
  if (input.tags !== undefined && !Array.isArray(input.tags)) {
    return { error: "Tags must be a list" };
  }
  if (input.rules !== undefined && !Array.isArray(input.rules)) {
    return { error: "Rules must be a list" };
  }

  const name = input.name.trim();
  const tagline = input.tagline.trim();
  const description = input.description.trim();
  const domain = input.domain.trim();
  const location = (input.location ?? "").trim() || "Online";
  const isPrivate = Boolean(input.isPrivate);

  if (name.length < 2 || name.length > 80) {
    return { error: "Community name must be between 2 and 80 characters" };
  }
  if (tagline.length < 10 || tagline.length > 140) {
    return { error: "Tagline must be between 10 and 140 characters" };
  }
  if (description.length < 20 || description.length > 4000) {
    return { error: "Description must be between 20 and 4000 characters" };
  }
  if (!VALID_DOMAINS.has(domain)) {
    return { error: "Please choose a valid domain for your community" };
  }
  if (location.length > 100) {
    return { error: "Location must be 100 characters or fewer" };
  }

  const tags = sanitizeStringArray(input.tags, {
    maxItems: 10,
    maxItemLength: 30,
    dedupeCaseInsensitive: true,
  });

  const rules = sanitizeStringArray(input.rules, {
    maxItems: 20,
    maxItemLength: 280,
  });

  const baseSlug = slugifyName(name);
  let slug = RESERVED_SLUGS.has(baseSlug)
    ? `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`
    : baseSlug;

  try {
    let community = null;
    let lastDuplicateErr: unknown = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const inviteCode = isPrivate ? crypto.randomBytes(12).toString("base64url") : undefined;
      try {
        community = await Community.create({
          name,
          slug,
          tagline,
          description,
          domain,
          location,
          tags,
          rules,
          isPrivate,
          inviteCode,
          creatorId: user._id,
        });
        break;
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          lastDuplicateErr = err;
          slug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
          continue;
        }
        throw err;
      }
    }

    if (!community) {
      throw lastDuplicateErr ?? new Error("Could not allocate a unique community slug");
    }

    try {
      await CommunityMember.create({
        communityId: community._id,
        userId: user._id,
        role: "ADMIN",
      });
    } catch (memberErr) {
      await Community.deleteOne({ _id: community._id });
      throw memberErr;
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${community.slug}`);
    return { slug: community.slug, id: community._id.toString() };
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return { error: "A community with that slug already exists. Please try again." };
    }
    console.error("createCommunity failed:", err);
    return { error: "Could not create community right now. Please try again." };
  }
}

export async function joinCommunity(
  communityId: string,
  inviteCode?: string
): Promise<{ success?: boolean; alreadyMember?: boolean; slug?: string; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Please sign in to join this community" };

  const rl = checkRateLimit(`join-community:${user._id.toString()}`, 20, 60_000);
  if (!rl.allowed) {
    return { error: `Too many requests. Please try again in ${rl.retryAfterSeconds}s.` };
  }

  if (typeof communityId !== "string" || !isValidObjectId(communityId)) {
    return { error: "Invalid community ID" };
  }
  if (inviteCode !== undefined && typeof inviteCode !== "string") {
    return { error: "Invalid invite code" };
  }

  try {
    const community = await Community.findById(communityId)
      .select("_id slug isPrivate inviteCode")
      .lean();
    if (!community) return { error: "Community not found" };

    const existing = await CommunityMember.findOne({
      communityId: community._id,
      userId: user._id,
    })
      .select("_id")
      .lean();

    if (existing) {
      return { success: true, alreadyMember: true, slug: community.slug };
    }

    if (community.isPrivate) {
      const provided = (inviteCode ?? "").trim();
      const expected = (community.inviteCode ?? "").trim();
      if (!provided || !expected || !safeTimingEqual(provided, expected)) {
        return { error: "A valid invite code is required to join this private community" };
      }
    }

    try {
      await CommunityMember.findOneAndUpdate(
        { communityId: community._id, userId: user._id },
        { $setOnInsert: { role: "MEMBER" } },
        { upsert: true, new: true }
      );
    } catch (err) {
      if (!isDuplicateKeyError(err)) {
        throw err;
      }
    }

    revalidatePath("/communities");
    revalidatePath(`/communities/${community.slug}`);
    return { success: true, slug: community.slug };
  } catch (err) {
    console.error("joinCommunity failed:", err);
    return { error: "Could not join community. Please try again." };
  }
}

export async function leaveCommunity(
  communityId: string
): Promise<{ success?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (!isValidObjectId(communityId)) return { error: "Invalid community ID" };

  const community = await Community.findById(communityId)
    .select("_id slug creatorId")
    .lean();
  if (!community) return { error: "Community not found" };

  const membership = await CommunityMember.findOne({
    communityId: community._id,
    userId: user._id,
  }).lean();
  if (!membership) return { error: "You are not a member of this community" };

  if (sameObjectId(community.creatorId, user._id)) {
    return { error: "Assign another admin before leaving" };
  }

  if (membership.role === "ADMIN") {
    const adminCount = await CommunityMember.countDocuments({
      communityId: community._id,
      role: "ADMIN",
    });
    if (adminCount <= 1) {
      return { error: "Assign another admin before leaving" };
    }
  }

  await CommunityMember.deleteOne({ _id: membership._id });
  await CommunityEvent.updateMany(
    { communityId: community._id, startsAt: { $gte: new Date() } },
    { $pull: { attendees: user._id } }
  );

  revalidatePath("/communities");
  revalidatePath(`/communities/${community.slug}`);
  return { success: true };
}

export async function updateCommunityMemberRole(
  communityId: string,
  targetUserId: string,
  role: CommunityMemberRole
): Promise<{ success?: boolean; role?: CommunityMemberRole; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (!isValidObjectId(communityId) || !isValidObjectId(targetUserId)) {
    return { error: "Invalid ID provided" };
  }
  if (!VALID_MEMBER_ROLES.has(role)) {
    return { error: "Invalid role" };
  }

  const community = await Community.findById(communityId)
    .select("_id slug creatorId")
    .lean();
  if (!community) return { error: "Community not found" };

  const actorMembership = await CommunityMember.findOne({
    communityId: community._id,
    userId: user._id,
  }).lean();
  if (!actorMembership || actorMembership.role !== "ADMIN") {
    return { error: "Only community admins can change member roles" };
  }

  if (sameObjectId(targetUserId, community.creatorId) && role !== "ADMIN") {
    return { error: "The community creator cannot be demoted" };
  }

  if (sameObjectId(targetUserId, user._id) && role !== "ADMIN") {
    const adminCount = await CommunityMember.countDocuments({
      communityId: community._id,
      role: "ADMIN",
    });
    if (adminCount <= 1) {
      return { error: "Assign another admin before changing your own role" };
    }
  }

  const updated = await CommunityMember.findOneAndUpdate(
    { communityId: community._id, userId: targetUserId },
    { $set: { role } },
    { new: true }
  ).lean();
  if (!updated) return { error: "Member not found" };

  revalidatePath(`/communities/${community.slug}`);
  return { success: true, role: updated.role };
}

export async function removeCommunityMember(
  communityId: string,
  targetUserId: string
): Promise<{ success?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (!isValidObjectId(communityId) || !isValidObjectId(targetUserId)) {
    return { error: "Invalid ID provided" };
  }

  const community = await Community.findById(communityId)
    .select("_id slug creatorId isPrivate")
    .lean();
  if (!community) return { error: "Community not found" };

  const actorMembership = await CommunityMember.findOne({
    communityId: community._id,
    userId: user._id,
  }).lean();
  if (
    !actorMembership ||
    (actorMembership.role !== "ADMIN" && actorMembership.role !== "MODERATOR")
  ) {
    return { error: "Only admins or moderators can remove members" };
  }

  if (sameObjectId(targetUserId, community.creatorId)) {
    return { error: "The community creator cannot be removed" };
  }
  if (sameObjectId(targetUserId, user._id)) {
    return { error: "Use Leave community to remove yourself" };
  }

  const targetMembership = await CommunityMember.findOne({
    communityId: community._id,
    userId: targetUserId,
  }).lean();
  if (!targetMembership) return { error: "Member not found" };

  if (actorMembership.role === "MODERATOR" && targetMembership.role !== "MEMBER") {
    return { error: "Moderators can only remove standard members" };
  }

  await CommunityMember.deleteOne({ _id: targetMembership._id });
  await CommunityEvent.updateMany(
    { communityId: community._id, startsAt: { $gte: new Date() } },
    { $pull: { attendees: targetMembership.userId } }
  );

  if (community.isPrivate) {
    await Community.updateOne(
      { _id: community._id },
      { $set: { inviteCode: crypto.randomBytes(12).toString("base64url") } }
    );
  }

  revalidatePath("/communities");
  revalidatePath(`/communities/${community.slug}`);
  return { success: true };
}

export async function rotateCommunityInviteCode(
  communityId: string
): Promise<{ success?: boolean; inviteCode?: string; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (!isValidObjectId(communityId)) return { error: "Invalid community ID" };

  try {
    const [community, membership] = await Promise.all([
      Community.findById(communityId).select("_id slug isPrivate").lean(),
      CommunityMember.findOne({ communityId, userId: user._id }).select("role").lean(),
    ]);

    if (!community) return { error: "Community not found" };
    if (!membership || membership.role !== "ADMIN") {
      return { error: "Only community admins can rotate the invite link" };
    }
    if (!community.isPrivate) {
      return { error: "Only private communities use invite links" };
    }

    const newInviteCode = crypto.randomBytes(12).toString("base64url");
    await Community.updateOne(
      { _id: community._id },
      { $set: { inviteCode: newInviteCode } }
    );

    revalidatePath(`/communities/${community.slug}`);
    return { success: true, inviteCode: newInviteCode };
  } catch (err) {
    console.error("rotateCommunityInviteCode failed:", err);
    return { error: "Could not rotate invite link. Please try again." };
  }
}

export async function createCommunityEvent(
  communityId: string,
  input: CreateCommunityEventInput
): Promise<{ id?: string; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };

  const rl = checkRateLimit(`create-event:${user._id.toString()}`, 15, 60 * 60_000);
  if (!rl.allowed) {
    return { error: `Too many requests. Please try again in ${rl.retryAfterSeconds}s.` };
  }

  if (typeof communityId !== "string" || !isValidObjectId(communityId)) {
    return { error: "Invalid community ID" };
  }
  if (
    !input ||
    typeof input !== "object" ||
    typeof input.title !== "string" ||
    typeof input.description !== "string" ||
    typeof input.location !== "string" ||
    typeof input.format !== "string"
  ) {
    return { error: "Invalid event details" };
  }

  try {
    const community = await Community.findById(communityId).select("_id slug").lean();
    if (!community) return { error: "Community not found" };

    const membership = await CommunityMember.findOne({
      communityId: community._id,
      userId: user._id,
    }).lean();
    if (!membership || (membership.role !== "ADMIN" && membership.role !== "MODERATOR")) {
      return { error: "Only admins and moderators can host events" };
    }

    const title = input.title.trim();
    const description = input.description.trim();
    const location = input.location.trim();
    const format = input.format as CommunityEventFormat;

    if (title.length < 3 || title.length > 120) {
      return { error: "Event title must be between 3 and 120 characters" };
    }
    if (description.length < 10 || description.length > 3000) {
      return { error: "Event description must be between 10 and 3000 characters" };
    }
    if (!VALID_EVENT_FORMATS.has(format)) {
      return { error: "Please select a valid event format" };
    }
    if (location.length < 2 || location.length > 300) {
      return { error: "Please provide a venue or online link" };
    }

    const startsAt = parseValidDate(input.startsAt);
    if (!startsAt) {
      return { error: "Please provide a valid start date and time" };
    }

    let endsAt: Date | undefined;
    if (input.endsAt !== undefined && input.endsAt !== null && input.endsAt !== "") {
      const parsedEnd = parseValidDate(input.endsAt);
      if (!parsedEnd) {
        return { error: "Please provide a valid end date and time" };
      }
      if (parsedEnd.getTime() <= startsAt.getTime()) {
        return { error: "End time must be after start time" };
      }
      endsAt = parsedEnd;
    }

    let maxAttendees: number | undefined;
    if (input.maxAttendees !== undefined && input.maxAttendees !== null) {
      const parsedMax = Number(input.maxAttendees);
      if (!Number.isFinite(parsedMax) || !Number.isInteger(parsedMax) || parsedMax < 2) {
        return { error: "Max attendees must be a whole number of at least 2" };
      }
      if (parsedMax > 10000) {
        return { error: "Max attendees cannot exceed 10,000" };
      }
      maxAttendees = parsedMax;
    }

    const event = await CommunityEvent.create({
      communityId: community._id,
      title,
      description,
      format,
      location,
      startsAt,
      endsAt,
      hostId: user._id,
      attendees: [user._id],
      maxAttendees,
    });

    revalidatePath("/communities");
    revalidatePath(`/communities/${community.slug}`);
    return { id: event._id.toString() };
  } catch (err) {
    console.error("createCommunityEvent failed:", err);
    return { error: "Could not create event right now. Please try again." };
  }
}

export async function toggleEventRsvp(
  eventId: string
): Promise<{ going?: boolean; attendeeCount?: number; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Please sign in to RSVP" };
  if (!isValidObjectId(eventId)) return { error: "Invalid event ID" };

  const event = await CommunityEvent.findById(eventId)
    .select("_id communityId attendees maxAttendees startsAt endsAt")
    .lean();
  if (!event) return { error: "Event not found" };

  if ((event.endsAt ?? event.startsAt).getTime() < Date.now()) {
    return { error: "Cannot change RSVP for a past event" };
  }

  const [community, membership] = await Promise.all([
    Community.findById(event.communityId).select("slug").lean(),
    CommunityMember.findOne({ communityId: event.communityId, userId: user._id })
      .select("_id")
      .lean(),
  ]);

  if (!community) return { error: "Community not found" };
  if (!membership) return { error: "Join the community to RSVP for events" };

  const isGoing = event.attendees.some((id) => sameObjectId(id, user._id));

  if (isGoing) {
    const updated = await CommunityEvent.findOneAndUpdate(
      { _id: event._id },
      { $pull: { attendees: user._id } },
      { new: true }
    )
      .select("attendees")
      .lean();
    revalidatePath(`/communities/${community.slug}`);
    return { going: false, attendeeCount: updated?.attendees.length ?? 0 };
  }

  const joinFilter: Record<string, unknown> = {
    _id: event._id,
    attendees: { $ne: user._id },
  };
  if (typeof event.maxAttendees === "number") {
    joinFilter.$expr = { $lt: [{ $size: "$attendees" }, "$maxAttendees"] };
  }

  const updated = await CommunityEvent.findOneAndUpdate(
    joinFilter,
    { $addToSet: { attendees: user._id } },
    { new: true }
  )
    .select("attendees")
    .lean();

  if (!updated) {
    const fresh = await CommunityEvent.findById(event._id).select("attendees").lean();
    const alreadyIn = Boolean(
      fresh?.attendees.some((id) => sameObjectId(id, user._id))
    );
    if (alreadyIn) {
      return { going: true, attendeeCount: fresh?.attendees.length ?? 0 };
    }
    return { error: "This event has reached capacity" };
  }

  revalidatePath(`/communities/${community.slug}`);
  return { going: true, attendeeCount: updated.attendees.length };
}

export async function linkProjectToCommunity(
  communityId: string,
  projectId: string
): Promise<{ success?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (
    typeof communityId !== "string" ||
    typeof projectId !== "string" ||
    !isValidObjectId(communityId) ||
    !isValidObjectId(projectId)
  ) {
    return { error: "Invalid ID provided" };
  }

  try {
    const [community, membership, project] = await Promise.all([
      Community.findById(communityId).select("_id slug isPrivate").lean(),
      CommunityMember.findOne({ communityId, userId: user._id }).select("_id").lean(),
      Project.findById(projectId).select("_id ownerId communityId isPrivate").lean(),
    ]);

    if (!community) return { error: "Community not found" };
    if (!membership) return { error: "Join this community before linking a project" };
    if (!project) return { error: "Project not found" };
    if (!sameObjectId(project.ownerId, user._id)) {
      return { error: "Only the project owner can link it to a community" };
    }
    if (project.isPrivate && !community.isPrivate) {
      return { error: "Private projects cannot be linked to a public community" };
    }

    let previousCommunitySlug: string | undefined;
    if (project.communityId && !sameObjectId(project.communityId, community._id)) {
      const prevCommunity = await Community.findById(project.communityId)
        .select("slug")
        .lean();
      previousCommunitySlug = prevCommunity?.slug;
    }

    await Project.findByIdAndUpdate(project._id, {
      $set: { communityId: community._id },
    });

    revalidatePath("/communities");
    revalidatePath(`/communities/${community.slug}`);
    if (previousCommunitySlug) {
      revalidatePath(`/communities/${previousCommunitySlug}`);
    }
    revalidatePath(`/projects/${project._id.toString()}`);
    return { success: true };
  } catch (err) {
    console.error("linkProjectToCommunity failed:", err);
    return { error: "Could not link project right now. Please try again." };
  }
}

export async function unlinkProjectFromCommunity(
  communityId: string,
  projectId: string
): Promise<{ success?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (!isValidObjectId(communityId) || !isValidObjectId(projectId)) {
    return { error: "Invalid ID provided" };
  }

  const [community, membership, project] = await Promise.all([
    Community.findById(communityId).select("_id slug").lean(),
    CommunityMember.findOne({ communityId, userId: user._id }).select("role").lean(),
    Project.findById(projectId).select("_id ownerId communityId").lean(),
  ]);

  if (!community) return { error: "Community not found" };
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.communityId, community._id)) {
    return { error: "This project is not linked to this community" };
  }

  const isOwner = sameObjectId(project.ownerId, user._id);
  const isAdmin = membership?.role === "ADMIN";
  if (!isOwner && !isAdmin) {
    return { error: "Only the project owner or a community admin can unlink this build" };
  }

  await Project.findByIdAndUpdate(project._id, { $unset: { communityId: 1 } });

  revalidatePath("/communities");
  revalidatePath(`/communities/${community.slug}`);
  revalidatePath(`/projects/${project._id.toString()}`);
  return { success: true };
}

export interface SerializedPinnedAnnouncement {
  title: string;
  body: string;
  authorName: string;
  updatedAt: string;
}

export async function updatePinnedAnnouncement(
  communityId: string,
  input: { title: string; body: string } | null
): Promise<{
  success?: boolean;
  pinnedAnnouncement?: SerializedPinnedAnnouncement | null;
  error?: string;
}> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: "Unauthorized" };
  if (typeof communityId !== "string" || !isValidObjectId(communityId)) {
    return { error: "Invalid community ID" };
  }

  try {
    const [community, membership] = await Promise.all([
      Community.findById(communityId).select("_id slug creatorId").lean(),
      CommunityMember.findOne({ communityId, userId: user._id }).select("role").lean(),
    ]);

    if (!community) return { error: "Community not found" };

    const isCreator = sameObjectId(community.creatorId, user._id);
    const isModOrAdmin =
      membership?.role === "ADMIN" || membership?.role === "MODERATOR";
    if (!isCreator && !isModOrAdmin) {
      return { error: "Only admins and moderators can manage pinned announcements" };
    }

    if (input === null) {
      await Community.findByIdAndUpdate(community._id, {
        $unset: { pinnedAnnouncement: 1 },
      });
      revalidatePath(`/communities/${community.slug}`);
      return { success: true, pinnedAnnouncement: null };
    }

    if (
      !input ||
      typeof input !== "object" ||
      typeof input.title !== "string" ||
      typeof input.body !== "string"
    ) {
      return { error: "Invalid announcement payload" };
    }

    const title = input.title.trim();
    const body = input.body.trim();

    if (!title) {
      return { error: "Announcement title is required" };
    }
    if (title.length > 120) {
      return { error: "Announcement title must be 120 characters or fewer" };
    }
    if (!body) {
      return { error: "Announcement body is required" };
    }
    if (body.length > 800) {
      return { error: "Announcement body must be 800 characters or fewer" };
    }

    const updatedAt = new Date();
    await Community.findByIdAndUpdate(community._id, {
      $set: {
        pinnedAnnouncement: {
          title,
          body,
          authorId: user._id,
          updatedAt,
        },
      },
    });

    revalidatePath(`/communities/${community.slug}`);
    return {
      success: true,
      pinnedAnnouncement: {
        title,
        body,
        authorName: user.name ?? "Community lead",
        updatedAt: updatedAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("updatePinnedAnnouncement failed:", err);
    return { error: "Could not update announcement. Please try again." };
  }
}
