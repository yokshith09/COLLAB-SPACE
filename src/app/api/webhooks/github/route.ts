import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongoose";
import { Project, Task, Message } from "@/lib/models";
import { isValidObjectId, safeTimingEqual } from "@/lib/auth-guards";
import { parseHttpUrl } from "@/lib/validation";
import crypto from "crypto";

const MAX_WEBHOOK_BYTES = 1024 * 1024;
const MAX_TASKS_PER_EVENT = 20;

interface GitHubCommit {
  message?: string;
}

interface GitHubWebhookPayload {
  action?: string;
  pull_request?: {
    merged?: boolean;
    body?: string | null;
    title?: string | null;
    html_url?: string;
    user?: {
      login?: string;
    };
  };
  commits?: GitHubCommit[];
  compare?: string;
  pusher?: {
    name?: string;
  };
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");

    if (!projectId) {
      return NextResponse.json({ error: "Missing projectId" }, { status: 400 });
    }
    if (!isValidObjectId(projectId)) {
      return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
    }

    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const parsedLength = Number(contentLengthHeader);
      if (Number.isFinite(parsedLength) && parsedLength > MAX_WEBHOOK_BYTES) {
        return NextResponse.json({ error: "Payload too large" }, { status: 413 });
      }
    }

    const payloadString = await req.text();
    if (Buffer.byteLength(payloadString, "utf8") > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    const signature = req.headers.get("x-hub-signature-256");
    const event = req.headers.get("x-github-event");

    await connectDB();
    const project = await Project.findById(projectId).lean();

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (!project.githubWebhookSecret) {
      return NextResponse.json({ error: "Webhook secret not configured" }, { status: 401 });
    }

    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }
    const hmac = crypto.createHmac("sha256", project.githubWebhookSecret);
    const digest = "sha256=" + hmac.update(payloadString).digest("hex");
    if (!safeTimingEqual(signature, digest)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let payload: GitHubWebhookPayload;
    try {
      const parsed = JSON.parse(payloadString);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
      }
      payload = parsed as GitHubWebhookPayload;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const textsToScan: string[] = [];
    let rawSourceUrl = "";
    let actorName = "unknown";

    if (event === "pull_request" && payload?.action === "closed" && payload?.pull_request?.merged) {
      if (typeof payload.pull_request.body === "string") {
        textsToScan.push(payload.pull_request.body);
      }
      if (typeof payload.pull_request.title === "string") {
        textsToScan.push(payload.pull_request.title);
      }
      if (typeof payload.pull_request.html_url === "string") {
        rawSourceUrl = payload.pull_request.html_url;
      }
      if (typeof payload.pull_request.user?.login === "string" && payload.pull_request.user.login.trim()) {
        actorName = payload.pull_request.user.login.trim().slice(0, 100);
      }
    } else if (event === "push") {
      if (Array.isArray(payload?.commits)) {
        payload.commits.forEach((commit) => {
          if (typeof commit?.message === "string") {
            textsToScan.push(commit.message);
          }
        });
      }
      if (typeof payload?.compare === "string") {
        rawSourceUrl = payload.compare;
      }
      if (typeof payload?.pusher?.name === "string" && payload.pusher.name.trim()) {
        actorName = payload.pusher.name.trim().slice(0, 100);
      }
    } else {
      return NextResponse.json({ message: "Ignored event type" });
    }

    const safeSourceUrl = parseHttpUrl(rawSourceUrl);
    const combinedText = textsToScan.join("\n");
    // Regex matches e.g. "Fixes #64b3c92f1a2c3d4e5f6g7h8i"
    const regex = /(?:fix(?:es|ed)?|close(?:s|d)?|resolve(?:s|d)?)\s+#([a-f0-9]{24})/gi;
    const taskIds = Array.from(
      new Set(Array.from(combinedText.matchAll(regex)).map((m) => m[1]))
    ).slice(0, MAX_TASKS_PER_EVENT);

    let tasksUpdated = 0;
    for (const taskId of taskIds) {
      const task = await Task.findOneAndUpdate(
        { _id: taskId, projectId: project._id, status: { $ne: "DONE" } },
        { status: "DONE" },
        { new: true }
      );

      if (task) {
        tasksUpdated++;
        const linkSuffix = safeSourceUrl ? `\n\n[View on GitHub](${safeSourceUrl})` : "";
        await Message.create({
          projectId: project._id,
          content: `🤖 GitHub Integration: Task "${task.title}" was completed by ${actorName}.${linkSuffix}`,
          senderId: project.ownerId,
        });
      }
    }

    return NextResponse.json({ success: true, tasksProcessed: tasksUpdated });
  } catch (error) {
    console.error("GitHub Webhook Error:", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
