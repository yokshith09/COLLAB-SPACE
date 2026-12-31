import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import {
  parseAllowedMediaUrl,
  parseHttpUrl,
  sanitizeStringArray,
} from "@/lib/validation";
import { getSafeDatabaseErrorLog } from "@/lib/database-diagnostics";

function parseOptionalProfileUrl(
  value: unknown,
  fieldName: string
): { valid: true; url: string | undefined } | { valid: false; error: string } {
  if (value === null || value === "") {
    return { valid: true, url: undefined };
  }
  if (typeof value !== "string") {
    return { valid: false, error: `Invalid ${fieldName}.` };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: true, url: undefined };
  }
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) {
    return {
      valid: false,
      error: `${fieldName} must be a valid http:// or https:// URL (max 2048 characters).`,
    };
  }
  return { valid: true, url: parsed };
}

export async function PUT(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const { name, bio, githubUrl, linkedinUrl, avatar, resumeUrl, skills, domains } =
      body as Record<string, unknown>;

    await connectDB();
    const user = await User.findOne({ email: session.user.email });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (name !== undefined) {
      if (typeof name !== "string") {
        return NextResponse.json(
          { error: "Name must be a string." },
          { status: 400 }
        );
      }
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 80) {
        return NextResponse.json(
          { error: "Name must be between 1 and 80 characters." },
          { status: 400 }
        );
      }
      user.name = trimmedName;
    }

    if (bio !== undefined) {
      if (bio === null || bio === "") {
        user.bio = undefined;
      } else if (typeof bio !== "string") {
        return NextResponse.json(
          { error: "Bio must be a string." },
          { status: 400 }
        );
      } else {
        const trimmedBio = bio.trim();
        if (trimmedBio.length > 500) {
          return NextResponse.json(
            { error: "Bio must be 500 characters or fewer." },
            { status: 400 }
          );
        }
        user.bio = trimmedBio || undefined;
      }
    }

    if (githubUrl !== undefined) {
      const parsedGithub = parseOptionalProfileUrl(githubUrl, "githubUrl");
      if (!parsedGithub.valid) {
        return NextResponse.json({ error: parsedGithub.error }, { status: 400 });
      }
      user.githubUrl = parsedGithub.url;
    }

    if (linkedinUrl !== undefined) {
      const parsedLinkedin = parseOptionalProfileUrl(linkedinUrl, "linkedinUrl");
      if (!parsedLinkedin.valid) {
        return NextResponse.json(
          { error: parsedLinkedin.error },
          { status: 400 }
        );
      }
      user.linkedinUrl = parsedLinkedin.url;
    }

    if (avatar !== undefined) {
      const parsedAvatar = parseAllowedMediaUrl(avatar, "avatar");
      if (!parsedAvatar.valid) {
        return NextResponse.json({ error: parsedAvatar.error }, { status: 400 });
      }
      user.avatar = parsedAvatar.value;
    }

    if (resumeUrl !== undefined) {
      const parsedResume = parseAllowedMediaUrl(resumeUrl, "resume");
      if (!parsedResume.valid) {
        return NextResponse.json({ error: parsedResume.error }, { status: 400 });
      }
      user.resumeUrl = parsedResume.value;
    }

    if (skills !== undefined) {
      if (!Array.isArray(skills)) {
        return NextResponse.json(
          { error: "Skills must be an array." },
          { status: 400 }
        );
      }
      user.skills = sanitizeStringArray(skills, {
        maxItems: 30,
        maxItemLength: 50,
        dedupeCaseInsensitive: true,
      });
    }

    if (domains !== undefined) {
      if (!Array.isArray(domains)) {
        return NextResponse.json(
          { error: "Domains must be an array." },
          { status: 400 }
        );
      }
      user.domains = sanitizeStringArray(domains, {
        maxItems: 30,
        maxItemLength: 50,
        dedupeCaseInsensitive: true,
      });
    }

    await user.save();
    return NextResponse.json({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      githubUrl: user.githubUrl,
      linkedinUrl: user.linkedinUrl,
      resumeUrl: user.resumeUrl,
      skills: user.skills,
      domains: user.domains,
      points: user.points,
      badges: user.badges,
      plan: user.plan,
    });
  } catch (error) {
    console.error("Update profile error:", getSafeDatabaseErrorLog(error));
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
