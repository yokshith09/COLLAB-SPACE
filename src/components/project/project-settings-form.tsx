"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, RotateCcw, Trash2 } from "lucide-react";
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
}

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]",
  FULL: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  ACTIVE: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  COMPLETED: "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]",
  CANCELLED: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

const emptySubscribe = () => () => {};

export function ProjectSettingsForm({
  project,
  allSkills,
  allDomains,
}: ProjectSettingsFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(project.status);
  const [selectedSkills, setSelectedSkills] = useState(project.requiredSkills);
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

  async function handleArchive() {
    if (!confirm("Archive this project? You can restore it at any time from here or the project page.")) {
      return;
    }
    setStatusLoading(true);
    const res = await updateProjectStatus(project.id, "CANCELLED");
    setStatusLoading(false);
    if (res.error) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
      return;
    }
    setCurrentStatus("CANCELLED");
    toast({
      title: "Project archived",
      description: "You can restore it whenever you're ready.",
    });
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

    if (webhookInput) {
      payload.githubWebhookSecret = webhookInput;
    }

    const res = await fetch(`/api/projects/${project.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    setLoading(false);

    if (!res.ok) {
      const errorData = await res.json();
      toast({ title: "Error", description: errorData.error, variant: "destructive" });
      return;
    }

    toast({ title: "Project updated" });
    router.push(`/projects/${project.id}`);
    router.refresh();
  }

  async function handleDelete() {
    if (!confirm("Are you sure you want to delete this project? This cannot be undone.")) return;

    setLoading(true);
    const res = await fetch(`/api/projects/${project.id}`, {
      method: "DELETE",
    });

    setLoading(false);

    if (!res.ok) {
      const errorData = await res.json();
      toast({ title: "Error", description: errorData.error, variant: "destructive" });
      return;
    }

    toast({ title: "Project deleted" });
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-[#111113]">Project Status</h2>
            <p className="text-[13px] text-[#56565c]">
              {currentStatus === "CANCELLED"
                ? "This project is archived or expired. Restore it to reopen recruiting and reset the 30-day activity window."
                : "Projects with no updates or team messages for 30 days are archived automatically and can be restored anytime."}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
              STATUS_BADGE[currentStatus] || "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]"
            }`}
          >
            {currentStatus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {currentStatus === "CANCELLED" ? (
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
              Restore &amp; reopen project
            </Button>
          ) : (
            currentStatus !== "COMPLETED" && (
              <Button
                type="button"
                variant="outline"
                onClick={handleArchive}
                disabled={statusLoading}
                className="gap-1.5 rounded-full"
              >
                {statusLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                Archive project
              </Button>
            )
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
            rows={3}
            maxLength={1000}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="problemStatement">Problem Statement</Label>
          <Textarea
            id="problemStatement"
            name="problemStatement"
            defaultValue={project.problemStatement}
            required
            rows={3}
            maxLength={500}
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
            <Label htmlFor="teamSizeMax">Team Size (2–8)</Label>
            <Input
              id="teamSizeMax"
              name="teamSizeMax"
              type="number"
              min={2}
              max={8}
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
            placeholder={
              project.hasWebhookSecret
                ? "Secret configured — leave blank to keep current"
                : "Secret used for GitHub webhooks (Optional)"
            }
          />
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
