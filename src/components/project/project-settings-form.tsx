"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Archive, Ban, Loader2, PauseCircle, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { reactivateProject, updateProjectStatus } from "@/actions/project";

interface ProjectSettingsFormProps {
  project: {
    id: string;
    title: string;
    description: string;
    problemStatement: string;
    domain: string;
    requiredSkills: string[];
    teamSizeMax: number;
    status: string;
    deadline?: string | null;
    isPrivate: boolean;
    inviteCode?: string | null;
    hasWebhookSecret?: boolean;
    teamCount?: number;
  };
  allSkills: string[];
  allDomains: string[];
  maxTeamSize?: number;
}

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]",
  FULL: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  ACTIVE: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  ON_HOLD: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  SUSPENDED: "bg-[#fff1f2] text-[#be123c] border-[#fecdd3]",
  COMPLETED: "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]",
  CANCELLED: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

const emptySubscribe = () => () => {};

export function ProjectSettingsForm({
  project,
  allSkills,
  allDomains,
  maxTeamSize = 8,
}: ProjectSettingsFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(project.status);
  const [selectedSkills, setSelectedSkills] = useState(project.requiredSkills);
  const [clearWebhookSecret, setClearWebhookSecret] = useState(false);
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  async function handleRestore() {
    setStatusLoading(true);
    const res = await reactivateProject(project.id);
    setStatusLoading(false);
    if (res.error) {
      toast({ title: "Could not restore", description: res.error, variant: "destructive" });
      return;
    }
    const restoredStatus = res.status || "OPEN";
    setCurrentStatus(restoredStatus);
    toast({
      title: "Project restored",
      description: `Status is now ${restoredStatus} and your 30-day activity window has reset.`,
    });
    router.refresh();
  }

  async function handleStatusChange(
    nextStatus: "ON_HOLD" | "SUSPENDED" | "CANCELLED",
    confirmMessage: string,
    successTitle: string,
    successDescription: string
  ) {
    if (!confirm(confirmMessage)) return;
    setStatusLoading(true);
    const res = await updateProjectStatus(project.id, nextStatus);
    setStatusLoading(false);
    if (res.error) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
      return;
    }
    setCurrentStatus(nextStatus);
    toast({ title: successTitle, description: successDescription });
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const webhookInput = (form.get("githubWebhookSecret") as string | null)?.trim() || "";
    const payload: Record<string, unknown> = {
      title: form.get("title") as string,
      description: form.get("description") as string,
      problemStatement: form.get("problemStatement") as string,
      domain: form.get("domain") as string,
      teamSizeMax: parseInt(form.get("teamSizeMax") as string, 10) || 5,
      requiredSkills: selectedSkills,
      deadline: form.get("deadline") ? new Date(form.get("deadline") as string) : null,
      isPrivate: form.get("isPrivate") === "on",
    };

    if (clearWebhookSecret) {
      payload.githubWebhookSecret = null;
    } else if (webhookInput) {
      payload.githubWebhookSecret = webhookInput;
    }

    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast({
          title: "Error",
          description: data?.error || "Failed to update project",
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Project updated" });
      router.push(`/projects/${project.id}`);
      router.refresh();
    } catch {
      toast({
        title: "Error",
        description: "Network error while updating project",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Are you sure you want to delete this project? This cannot be undone.")) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast({
          title: "Error",
          description: data?.error || "Failed to delete project",
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Project deleted" });
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast({
        title: "Error",
        description: "Network error while deleting project",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-[#111113]">Project Status</h2>
            <p className="text-[13px] text-[#56565c]">
              {currentStatus === "CANCELLED"
                ? "This project is archived or expired. Reactivate it to reopen recruiting and reset the 30-day activity window."
                : currentStatus === "ON_HOLD"
                  ? "This project is paused on hold. Reactivate it whenever your team is ready to resume recruiting."
                  : currentStatus === "SUSPENDED"
                    ? "This project is currently suspended. Reactivate it to return it to active listings."
                    : "Pause, suspend, archive, or reactivate your project. Projects with no activity for 30 days are archived automatically and can be restored anytime."}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
              STATUS_BADGE[currentStatus] || "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]"
            }`}
          >
            {currentStatus.replace("_", " ")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(currentStatus === "CANCELLED" ||
            currentStatus === "ON_HOLD" ||
            currentStatus === "SUSPENDED") && (
            <Button
              type="button"
              onClick={handleRestore}
              disabled={statusLoading}
              className="gap-1.5 rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
            >
              {statusLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Reactivate project
            </Button>
          )}

          {currentStatus !== "ON_HOLD" &&
            currentStatus !== "COMPLETED" &&
            currentStatus !== "CANCELLED" && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  handleStatusChange(
                    "ON_HOLD",
                    "Put this project on hold? Recruiting will pause until you reactivate it.",
                    "Project put on hold",
                    "You can reactivate it anytime."
                  )
                }
                disabled={statusLoading}
                className="gap-1.5 rounded-full border-[#fde68a] bg-[#fffbeb] text-[#92400e] hover:border-[#f59e0b] hover:bg-[#fef3c7]"
              >
                {statusLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PauseCircle className="h-4 w-4" />
                )}
                Put on hold
              </Button>
            )}

          {currentStatus !== "SUSPENDED" &&
            currentStatus !== "COMPLETED" &&
            currentStatus !== "CANCELLED" && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  handleStatusChange(
                    "SUSPENDED",
                    "Suspend this project? It will be flagged as suspended until reactivated.",
                    "Project suspended",
                    "You can reactivate it whenever you're ready."
                  )
                }
                disabled={statusLoading}
                className="gap-1.5 rounded-full border-[#fecdd3] bg-[#fff1f2] text-[#be123c] hover:border-[#fb7185] hover:bg-[#ffe4e6]"
              >
                {statusLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                Suspend
              </Button>
            )}

          {currentStatus !== "CANCELLED" && currentStatus !== "COMPLETED" && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                handleStatusChange(
                  "CANCELLED",
                  "Archive this project? You can reactivate it at any time from here or the project page.",
                  "Project archived",
                  "You can reactivate it whenever you're ready."
                )
              }
              disabled={statusLoading}
              className="gap-1.5 rounded-full"
            >
              {statusLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
              Archive
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#111113]">Basic Information</h2>

        <div className="space-y-2">
          <Label htmlFor="title">Project Title</Label>
          <Input
            id="title"
            name="title"
            defaultValue={project.title}
            required
            maxLength={100}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            name="description"
            defaultValue={project.description}
            required
            rows={5}
            maxLength={5000}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="problemStatement">Problem Statement</Label>
          <Textarea
            id="problemStatement"
            name="problemStatement"
            defaultValue={project.problemStatement}
            required
            rows={4}
            maxLength={2500}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#111113]">Project Details</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="domain">Domain</Label>
            <select
              id="domain"
              name="domain"
              defaultValue={project.domain}
              required
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Select domain</option>
              {allDomains.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="teamSizeMax">Team Size (2–{maxTeamSize})</Label>
            <Input
              id="teamSizeMax"
              name="teamSizeMax"
              type="number"
              min={2}
              max={maxTeamSize}
              defaultValue={project.teamSizeMax}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="deadline">Deadline (optional)</Label>
          <Input
            id="deadline"
            name="deadline"
            type="date"
            defaultValue={project.deadline ? project.deadline.split("T")[0] : ""}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#111113]">Skills &amp; Tags</h2>

        <div className="space-y-2">
          <Label>Required Skills</Label>
          <div className="flex flex-wrap gap-2">
            {allSkills.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSkill(s)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedSkills.includes(s)
                    ? "border-[#1d4ed8] bg-[#1d4ed8] text-white"
                    : "border-[#e5e5e0] bg-white text-[#334155] hover:bg-[#f4f4f0]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {selectedSkills.length > 0 && (
            <p className="text-xs text-[#64748b]">{selectedSkills.length} selected</p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#111113]">Visibility</h2>

        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="isPrivate"
            name="isPrivate"
            defaultChecked={project.isPrivate}
            className="rounded border-input"
          />
          <Label htmlFor="isPrivate">Private / Invite-only</Label>
        </div>

        {project.isPrivate && project.inviteCode && (
          <div className="text-sm text-[#56565c]">
            Invite link:{" "}
            <code className="rounded bg-[#f4f4f0] px-1.5 py-0.5 font-mono text-xs text-[#111113]">
              {origin ? `${origin}/invite/${project.inviteCode}` : `/invite/${project.inviteCode}`}
            </code>
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#111113]">GitHub Integration</h2>
        <div className="space-y-2">
          <Label htmlFor="githubWebhookSecret">Webhook Secret</Label>
          <Input
            id="githubWebhookSecret"
            name="githubWebhookSecret"
            type="password"
            disabled={clearWebhookSecret}
            placeholder={
              clearWebhookSecret
                ? "Secret will be removed when you save"
                : project.hasWebhookSecret
                  ? "Secret configured — leave blank to keep current"
                  : "Secret used for GitHub webhooks (16+ chars, optional)"
            }
          />
          {project.hasWebhookSecret && (
            <label className="flex items-center gap-2 text-xs text-[#56565c] cursor-pointer">
              <input
                type="checkbox"
                checked={clearWebhookSecret}
                onChange={(e) => setClearWebhookSecret(e.target.checked)}
                className="rounded border-input"
              />
              Remove configured webhook secret on save
            </label>
          )}
          <p className="text-xs text-[#64748b]">
            Paste this webhook URL in your GitHub repo settings:{" "}
            <code className="select-all rounded bg-[#f4f4f0] px-1 py-0.5 font-mono text-[#1d4ed8]">
              {origin
                ? `${origin}/api/webhooks/github?projectId=${project.id}`
                : `/api/webhooks/github?projectId=${project.id}`}
            </code>
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={loading}
          className="flex-1 rounded-full bg-[#111113] text-white hover:bg-[#1d4ed8]"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
        </Button>

        <Button
          type="button"
          variant="destructive"
          onClick={handleDelete}
          disabled={loading}
          className="gap-1.5 rounded-full"
        >
          <Trash2 className="h-4 w-4" /> Delete Project
        </Button>
      </div>
    </form>
  );
}
