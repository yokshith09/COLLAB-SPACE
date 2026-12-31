"use server";

import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Project, Application, TeamMember, Notification, type IProject, type IUser } from "@/lib/models";
import { isValidObjectId, sameObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";

const PRIVILEGED_ROLE_PATTERN = /\b(admin|owner|superadmin)\b/i;

function sanitizeMemberRole(role?: unknown): string {
  if (typeof role !== "string") return "member";
  const cleaned = role.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80);
  if (!cleaned || PRIVILEGED_ROLE_PATTERN.test(cleaned)) {
    return "member";
  }
  return cleaned;
}

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: number }).code === 11000
  );
}

export async function respondToApplication(applicationId: string, status: "ACCEPTED" | "REJECTED") {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(applicationId)) return { error: "Invalid application ID" };
  if (status !== "ACCEPTED" && status !== "REJECTED") return { error: "Invalid status" };

  await connectDB();

  const app = await Application.findById(applicationId)
    .populate<{ projectId: IProject | null }>("projectId")
    .populate<{ userId: IUser | null }>("userId");
  if (!app || !app.projectId || !app.userId) return { error: "Application not found" };
  if (app.type === "INVITATION") {
    return { error: "Invitations must be responded to by the invited user" };
  }

  const owner = await User.findOne({ email: session?.user?.email });
  if (!owner || !sameObjectId(app.projectId.ownerId, owner._id)) {
    return { error: "Not authorized" };
  }

  const transitioned = await Application.findOneAndUpdate(
    { _id: applicationId, type: { $ne: "INVITATION" }, status: "PENDING" },
    { $set: { status } },
    { new: true }
  );
  if (!transitioned) return { error: "Application already processed" };

  if (status === "ACCEPTED") {
    const project = await Project.findById(app.projectId._id);
    if (!project || project.status !== "OPEN") {
      await Application.findByIdAndUpdate(applicationId, { $set: { status: "PENDING" } });
      return { error: "Project is not accepting new members" };
    }

    const existingMember = await TeamMember.findOne({
      userId: app.userId._id,
      projectId: project._id,
    });
    const isAlreadyActive = Boolean(existingMember && !existingMember.removedAt);
    const wasEverMember = Boolean(existingMember);

    if (!isAlreadyActive) {
      const activeCount = await TeamMember.countDocuments({
        projectId: project._id,
        removedAt: { $exists: false },
      });
      if (activeCount >= project.teamSizeMax) {
        await Application.findByIdAndUpdate(applicationId, { $set: { status: "PENDING" } });
        return { error: "Project team is already full" };
      }

      const memberRole = sanitizeMemberRole("member");
      const savedMember = await TeamMember.findOneAndUpdate(
        { userId: app.userId._id, projectId: project._id },
        {
          $set: { role: memberRole, joinedAt: new Date() },
          $unset: { removedAt: 1, removalReason: 1 },
        },
        { upsert: true, new: true }
      );

      const postCount = await TeamMember.countDocuments({
        projectId: project._id,
        removedAt: { $exists: false },
      });
      if (postCount > project.teamSizeMax) {
        if (existingMember) {
          await TeamMember.findByIdAndUpdate(existingMember._id, {
            $set: {
              role: existingMember.role,
              joinedAt: existingMember.joinedAt,
              removedAt: existingMember.removedAt ?? new Date(),
              ...(existingMember.removalReason ? { removalReason: existingMember.removalReason } : {}),
            },
          });
        } else if (savedMember) {
          await TeamMember.findByIdAndDelete(savedMember._id);
        }
        await Application.findByIdAndUpdate(applicationId, { $set: { status: "PENDING" } });
        return { error: "Project team is already full" };
      }

      if (postCount >= project.teamSizeMax) {
        await Project.findOneAndUpdate(
          { _id: project._id, status: "OPEN" },
          { $set: { status: "FULL" } }
        );
      }

      if (!wasEverMember) {
        const { awardPoints, ACTION_POINTS } = await import("@/lib/gamification");
        await awardPoints(app.userId._id.toString(), ACTION_POINTS.APPLICATION_ACCEPTED);
      }
    }
  }

  await Notification.create({
    userId: app.userId._id,
    type: `application_${status.toLowerCase()}`,
    message: `Your application to "${app.projectId.title}" was ${status.toLowerCase()}`,
    link: `/projects/${app.projectId._id}`,
  });

  revalidatePath(`/projects/${app.projectId._id}`);
  return { success: true };
}

export async function sendApplicationMessage(applicationId: string, content: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(applicationId)) return { error: "Invalid application ID" };
  if (typeof content !== "string") return { error: "Message cannot be empty" };
  const trimmedContent = content.trim();
  if (!trimmedContent) return { error: "Message cannot be empty" };
  if (trimmedContent.length > 1000) return { error: "Message must be 1000 characters or fewer" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const app = await Application.findById(applicationId).populate<{ projectId: IProject | null }>("projectId");
  if (!app || !app.projectId) return { error: "Application not found" };

  const isOwner = sameObjectId(app.projectId.ownerId, user._id);
  const isApplicant = sameObjectId(app.userId, user._id);

  if (!isOwner && !isApplicant) {
    return { error: "Not authorized to message on this application" };
  }

  if ((app.messages?.length ?? 0) >= 200) {
    return { error: "Message limit reached for this application (max 200)" };
  }

  const updated = await Application.findOneAndUpdate(
    { _id: applicationId, "messages.199": { $exists: false } },
    {
      $push: {
        messages: {
          senderId: user._id,
          content: trimmedContent,
          createdAt: new Date(),
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    return { error: "Message limit reached for this application (max 200)" };
  }

  revalidatePath(`/projects/${app.projectId._id}`);
  return { success: true };
}

export async function sendCollaborationInvite(
  projectId: string,
  targetUserId: string,
  message: string,
  roleRequested?: string
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(projectId) || !isValidObjectId(targetUserId)) {
    return { error: "Invalid project or user ID" };
  }

  await connectDB();
  const owner = await User.findOne({ email: session?.user?.email });
  if (!owner) return { error: "User not found" };

  const rateLimit = checkRateLimit(`invite:${owner._id.toString()}`, 20, 60 * 60 * 1000);
  if (!rateLimit.allowed) {
    return { error: `Too many invitations sent. Please wait ${rateLimit.retryAfterSeconds}s.` };
  }

  const project = await Project.findById(projectId);
  if (!project) return { error: "Project not found" };
  if (!sameObjectId(project.ownerId, owner._id)) {
    return { error: "Only the project owner can send collaboration invites" };
  }
  if (project.status !== "OPEN") {
    return { error: "Project is not accepting new members" };
  }
  if (sameObjectId(targetUserId, owner._id)) {
    return { error: "You cannot invite yourself" };
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser) return { error: "Target candidate not found" };

  // Check if target is already an active team member
  const existingMember = await TeamMember.findOne({
    userId: targetUser._id,
    projectId: project._id,
    removedAt: { $exists: false },
  });
  if (existingMember) return { error: "Candidate is already on the team" };

  // Check if an application/invite already exists
  const existingApp = await Application.findOne({
    userId: targetUser._id,
    projectId: project._id,
  });
  if (existingApp && existingApp.status === "PENDING") {
    return { error: "An active invitation or application is already pending for this user" };
  }

  const rawMessage = typeof message === "string" ? message.trim() : "";
  if (rawMessage.length > 1000) {
    return { error: "Invitation message must be 1000 characters or fewer" };
  }
  const inviteMessage =
    rawMessage ||
    `Hey ${targetUser.name}! I saw your profile and would love to collaborate with you on "${project.title}".`;
  const safeRole =
    typeof roleRequested === "string" && roleRequested.trim()
      ? sanitizeMemberRole(roleRequested)
      : "Collaborator";
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  let applicationId: string;
  if (existingApp) {
    const refreshed = await Application.findOneAndUpdate(
      { _id: existingApp._id, status: { $ne: "PENDING" } },
      {
        $set: {
          type: "INVITATION",
          invitedBy: owner._id,
          message: inviteMessage,
          roleRequested: safeRole,
          status: "PENDING",
          expiresAt,
        },
      },
      { new: true }
    );
    if (!refreshed) {
      return { error: "An active invitation or application is already pending for this user" };
    }
    applicationId = refreshed._id.toString();
  } else {
    try {
      const application = await Application.create({
        userId: targetUser._id,
        projectId: project._id,
        type: "INVITATION",
        invitedBy: owner._id,
        message: inviteMessage,
        roleRequested: safeRole,
        status: "PENDING",
        expiresAt,
      });
      applicationId = application._id.toString();
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return { error: "An active invitation or application is already pending for this user" };
      }
      throw err;
    }
  }

  await Notification.create({
    userId: targetUser._id,
    type: "collaboration_invite",
    message: `${owner.name} invited you to join "${project.title}"!`,
    link: `/projects/${projectId}`,
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/dashboard");
  return { success: true, id: applicationId };
}

export async function respondToCollaborationInvite(inviteId: string, accept: boolean) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(inviteId)) return { error: "Invalid invitation ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const app = await Application.findById(inviteId)
    .populate<{ projectId: IProject | null }>("projectId")
    .populate<{ invitedBy: IUser | null }>("invitedBy");

  if (!app || !app.projectId) return { error: "Invitation not found" };
  if (app.type !== "INVITATION") {
    return { error: "Only invitations can be accepted here" };
  }
  if (!sameObjectId(app.userId, user._id)) {
    return { error: "Not authorized to respond to this invitation" };
  }

  const nextStatus = accept ? "ACCEPTED" : "REJECTED";
  const transitioned = await Application.findOneAndUpdate(
    { _id: inviteId, userId: user._id, type: "INVITATION", status: "PENDING" },
    { $set: { status: nextStatus } },
    { new: true }
  );
  if (!transitioned) {
    return { error: "Invitation has already been responded to" };
  }

  if (!accept) {
    await Notification.create({
      userId: app.projectId.ownerId,
      type: "invite_declined",
      message: `${user.name} declined your invitation to "${app.projectId.title}"`,
      link: `/projects/${app.projectId._id}`,
    });

    revalidatePath("/dashboard");
    revalidatePath(`/projects/${app.projectId._id}`);
    return { success: true, status: "REJECTED" };
  }

  const project = await Project.findById(app.projectId._id);
  if (!project || project.status !== "OPEN") {
    await Application.findByIdAndUpdate(inviteId, { $set: { status: "PENDING" } });
    return { error: "Project is no longer accepting new members" };
  }

  const existingMember = await TeamMember.findOne({
    userId: user._id,
    projectId: project._id,
  });
  const isAlreadyActive = Boolean(existingMember && !existingMember.removedAt);
  const wasEverMember = Boolean(existingMember);

  if (!isAlreadyActive) {
    const activeCount = await TeamMember.countDocuments({
      projectId: project._id,
      removedAt: { $exists: false },
    });
    if (activeCount >= project.teamSizeMax) {
      await Application.findByIdAndUpdate(inviteId, { $set: { status: "PENDING" } });
      return { error: "Project team is already full" };
    }

    const memberRole = sanitizeMemberRole(app.roleRequested);
    const savedMember = await TeamMember.findOneAndUpdate(
      { userId: user._id, projectId: project._id },
      {
        $set: { role: memberRole, joinedAt: new Date() },
        $unset: { removedAt: 1, removalReason: 1 },
      },
      { upsert: true, new: true }
    );

    const postCount = await TeamMember.countDocuments({
      projectId: project._id,
      removedAt: { $exists: false },
    });
    if (postCount > project.teamSizeMax) {
      if (existingMember) {
        await TeamMember.findByIdAndUpdate(existingMember._id, {
          $set: {
            role: existingMember.role,
            joinedAt: existingMember.joinedAt,
            removedAt: existingMember.removedAt ?? new Date(),
            ...(existingMember.removalReason ? { removalReason: existingMember.removalReason } : {}),
          },
        });
      } else if (savedMember) {
        await TeamMember.findByIdAndDelete(savedMember._id);
      }
      await Application.findByIdAndUpdate(inviteId, { $set: { status: "PENDING" } });
      return { error: "Project team is already full" };
    }

    if (postCount >= project.teamSizeMax) {
      await Project.findOneAndUpdate(
        { _id: project._id, status: "OPEN" },
        { $set: { status: "FULL" } }
      );
    }

    if (!wasEverMember) {
      const { awardPoints, ACTION_POINTS } = await import("@/lib/gamification");
      await awardPoints(user._id.toString(), ACTION_POINTS.APPLICATION_ACCEPTED);
    }
  }

  await Notification.create({
    userId: app.projectId.ownerId,
    type: "invite_accepted",
    message: `${user.name} accepted your invitation to join "${app.projectId.title}"! 🎉`,
    link: `/projects/${app.projectId._id}`,
  });

  revalidatePath("/dashboard");
  revalidatePath(`/projects/${app.projectId._id}`);
  return { success: true, status: "ACCEPTED" };
}

export async function reopenExpiredApplication(applicationId: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(applicationId)) return { error: "Invalid application ID" };

  await connectDB();
  const owner = await User.findOne({ email: session?.user?.email });
  if (!owner) return { error: "User not found" };

  const app = await Application.findById(applicationId).populate<{ projectId: IProject | null }>("projectId");
  if (!app || !app.projectId) return { error: "Application not found" };
  if (!sameObjectId(app.projectId.ownerId, owner._id)) {
    return { error: "Only the project owner can reopen an expired request" };
  }
  if (
    app.projectId.status === "CANCELLED" ||
    app.projectId.status === "COMPLETED" ||
    app.projectId.status === "ON_HOLD" ||
    app.projectId.status === "SUSPENDED"
  ) {
    return { error: "Restore the project before reopening requests" };
  }

  const nextExpiry = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const reopened = await Application.findOneAndUpdate(
    { _id: applicationId, status: "EXPIRED" },
    { $set: { status: "PENDING", expiresAt: nextExpiry } },
    { new: true }
  );
  if (!reopened) {
    return { error: "Only expired requests can be reopened" };
  }

  await Notification.create({
    userId: app.userId,
    type: "application_reopened",
    message: `Your ${app.type === "INVITATION" ? "invitation" : "application"} for "${app.projectId.title}" was reopened for 14 days`,
    link: `/projects/${app.projectId._id}`,
  });

  revalidatePath(`/projects/${app.projectId._id}`);
  revalidatePath("/dashboard");
  return { success: true, expiresAt: nextExpiry };
}

