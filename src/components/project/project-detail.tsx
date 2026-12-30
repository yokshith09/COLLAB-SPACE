"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Code,
  Copy,
  ExternalLink,
  LayoutTemplate,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Settings,
  Share2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { FileUpload } from "@/components/shared/file-upload";
import {
  reopenExpiredApplication,
  respondToApplication,
  respondToCollaborationInvite,
  sendApplicationMessage,
  sendCollaborationInvite,
} from "@/actions/application";
import { applyToProject, reactivateProject, updateProjectShowcase } from "@/actions/project";
import { daysLeft, getHealthStatus, timeAgo } from "@/lib/utils";

interface TeamMemberItem {
  id: string;
  userId: string;
  role: string;
  user: { id: string; name: string; avatar?: string; skills: string[] };
}

interface ApplicationMessage {
  content: string;
  createdAt: Date | string;
  senderId: string;
  senderName?: string;
}

interface ApplicationItem {
  id: string;
  type: string;
  invitedBy?: string;
  status: string;
  message: string;
  roleRequested?: string;
  availability?: string;
  resumeUrl?: string;
  expiresAt?: Date | string;
  createdAt?: Date | string;
  messages: ApplicationMessage[];
  user?: {
    id: string;
    name: string;
    avatar?: string;
    bio?: string;
    skills: string[];
    githubUrl?: string;
    linkedinUrl?: string;
  };
}

interface RecommendedUser {
  id: string;
  name: string;
  avatar?: string;
  bio?: string;
  skills: string[];
  matchScore?: string | number;
  appStatus?: string;
  appType?: string;
}

interface CoFounderProject {
  id: string;
  title: string;
  description: string;
  matchScore?: string | number;
  owner: { id: string; name: string; avatar?: string };
}

interface ProjectDetailProps {
  project: {
    id: string;
    title: string;
    description: string;
    problemStatement: string;
    requiredSkills: string[];
    teamSizeMax: number;
    status: string;
    deadline?: Date | string;
    isPrivate: boolean;
    inviteCode?: string;
    githubUrl?: string;
    demoUrl?: string;
    gallery?: string[];
    domain: string;
    createdAt: Date | string;
    owner: { id: string; name: string; avatar?: string; lastLoginAt?: Date | string };
    team: TeamMemberItem[];
  };
  isOwner: boolean;
  isMember: boolean;
  userApplication: ApplicationItem | null;
  allApplications: ApplicationItem[];
  currentUser: { id: string; name: string; email?: string; avatar?: string } | null;
  recommendedUsers?: RecommendedUser[];
  potentialCoFounders?: CoFounderProject[];
}

type OwnerTab = "overview" | "applications" | "matching";

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]",
  FULL: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  ACTIVE: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  COMPLETED: "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]",
  CANCELLED: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

export function ProjectDetail({
  project,
  isOwner,
  isMember,
  userApplication,
  allApplications,
  currentUser,
  recommendedUsers = [],
  potentialCoFounders = [],
}: ProjectDetailProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");
  const [copiedLink, setCopiedLink] = useState(false);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyMessage, setApplyMessage] = useState("");
  const [roleRequested, setRoleRequested] = useState("");
  const [availability, setAvailability] = useState("");
  const [resumePreview, setResumePreview] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const [msgContent, setMsgContent] = useState<Record<string, string>>({});
  const [sendingMsg, setSendingMsg] = useState<Record<string, boolean>>({});

  const [inviteUser, setInviteUser] = useState<RecommendedUser | null>(null);
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteRole, setInviteRole] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [sentInviteUserIds, setSentInviteUserIds] = useState<Set<string>>(new Set());
  const [respondingInvite, setRespondingInvite] = useState(false);

  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [githubUrl, setGithubUrl] = useState(project.githubUrl || "");
  const [demoUrl, setDemoUrl] = useState(project.demoUrl || "");
  const [updatingShowcase, setUpdatingShowcase] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [reopeningId, setReopeningId] = useState<string | null>(null);

  const health = getHealthStatus(project.owner.lastLoginAt ? new Date(project.owner.lastLoginAt) : new Date());
  const canApply = project.status === "OPEN" && !isOwner && !isMember && !userApplication;
  const capacityPct = Math.min(100, Math.round((project.team.length / Math.max(project.teamSizeMax, 1)) * 100));
  const pendingAppsCount = allApplications.filter((a) => a.status === "PENDING").length;

  async function handleUpdateShowcase() {
    setUpdatingShowcase(true);
    const res = await updateProjectShowcase(project.id, { githubUrl, demoUrl });
    setUpdatingShowcase(false);
    if (res.error) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
    } else {
      toast({ title: "Showcase updated" });
      setShowcaseOpen(false);
      router.refresh();
    }
  }

  async function handleSendMsg(appId: string) {
    const content = msgContent[appId];
    if (!content?.trim()) return;
    setSendingMsg((prev) => ({ ...prev, [appId]: true }));
    const result = await sendApplicationMessage(appId, content);
    setSendingMsg((prev) => ({ ...prev, [appId]: false }));
    if (result.error) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else {
      setMsgContent((prev) => ({ ...prev, [appId]: "" }));
      router.refresh();
    }
  }

  async function handleApply() {
    if (!currentUser) {
      router.push("/sign-in");
      return;
    }
    if (!applyMessage.trim()) {
      toast({ title: "Please write a message", variant: "destructive" });
      return;
    }
    setApplying(true);
    const result = await applyToProject(
      project.id,
      applyMessage,
      roleRequested,
      availability,
      resumePreview || undefined
    );
    setApplying(false);
    if (result.error) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else {
      toast({
        title: "Application submitted",
        description: "The project owner will review your request.",
      });
      setApplyOpen(false);
      router.refresh();
    }
  }

  async function handleRespond(appId: string, status: "ACCEPTED" | "REJECTED") {
    const result = await respondToApplication(appId, status);
    if (result.error) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else {
      toast({
        title: status === "ACCEPTED" ? "Applicant accepted" : "Application rejected",
      });
      router.refresh();
    }
  }

  async function handleSendInvite() {
    if (!inviteUser) return;
    setSendingInvite(true);
    const res = await sendCollaborationInvite(
      project.id,
      inviteUser.id,
      inviteMessage,
      inviteRole
    );
    setSendingInvite(false);
    if (res.error) {
      toast({ title: "Failed to send invite", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: "Invitation sent",
        description: `Sent to ${inviteUser.name}.`,
      });
      setSentInviteUserIds((prev) => new Set(prev).add(inviteUser.id));
      setInviteUser(null);
      setInviteMessage("");
      setInviteRole("");
      router.refresh();
    }
  }

  async function handleRespondInvite(inviteId: string, accept: boolean) {
    setRespondingInvite(true);
    const res = await respondToCollaborationInvite(inviteId, accept);
    setRespondingInvite(false);
    if (res.error) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: accept ? "Welcome to the team" : "Invitation declined",
      });
      router.refresh();
    }
  }

  function copyInviteUrl() {
    if (typeof window === "undefined" || !project.inviteCode) return;
    navigator.clipboard.writeText(`${window.location.origin}/invite/${project.inviteCode}`);
    setCopiedLink(true);
    toast({ title: "Invite link copied" });
    setTimeout(() => setCopiedLink(false), 1800);
  }

  async function handleRestoreProject() {
    setRestoring(true);
    const res = await reactivateProject(project.id);
    setRestoring(false);
    if (res.error) {
      toast({ title: "Could not restore", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: "Project restored",
        description: `Status is now ${res.status || "OPEN"}. Your 30-day activity window has reset.`,
      });
      router.refresh();
    }
  }

  async function handleReopenApplication(appId: string) {
    setReopeningId(appId);
    const res = await reopenExpiredApplication(appId);
    setReopeningId(null);
    if (res.error) {
      toast({ title: "Could not reopen", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: "Request reopened",
        description: "Pending again for the next 14 days.",
      });
      router.refresh();
    }
  }

  const ownerTabs: Array<{ id: OwnerTab; label: string; badge?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "applications", label: "Applications", badge: pendingAppsCount || allApplications.length },
    { id: "matching", label: "Matching builders", badge: recommendedUsers.length },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 md:py-10">
      {/* Breadcrumb */}
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748b] transition-colors hover:text-[#111113]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to projects
      </Link>

      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#e5e5e0] pb-7 lg:flex-row lg:items-start">
        <div className="max-w-3xl space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${STATUS_BADGE[project.status] || "bg-[#f1f5f9] text-[#334155]"
                }`}
            >
              {project.status}
            </span>
            <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[12px] font-medium text-[#334155]">
              {project.domain}
            </span>
            {project.isPrivate && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0f172a] px-2.5 py-0.5 text-[11px] font-medium text-white">
                <Lock className="h-3 w-3" /> Private
              </span>
            )}
          </div>

          <h1 className="text-[clamp(1.9rem,3.6vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-[#111113]">
            {project.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#56565c]">
            <Link
              href={`/profile/${project.owner.id}`}
              className="inline-flex items-center gap-2 font-medium text-[#111113] hover:text-[#1d4ed8]"
            >
              <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                <AvatarImage src={project.owner.avatar || ""} alt={project.owner.name} />
                <AvatarFallback className="text-[9px]">{project.owner.name[0]}</AvatarFallback>
              </Avatar>
              {project.owner.name}
            </Link>
            <span className="inline-flex items-center gap-1.5 tabular">
              <Users className="h-3.5 w-3.5" />
              {project.team.length}/{project.teamSizeMax} seats
            </span>
            {project.deadline && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {daysLeft(new Date(project.deadline))}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {timeAgo(new Date(project.createdAt))}
            </span>
          </div>
        </div>

        {/* Action Cluster */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {project.status === "COMPLETED" && isOwner && (
            <Dialog open={showcaseOpen} onOpenChange={setShowcaseOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-10 gap-1.5 rounded-full px-4">
                  <Pencil className="h-3.5 w-3.5" /> Edit showcase
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit project showcase</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="showcase-gh">GitHub URL</Label>
                    <Input
                      id="showcase-gh"
                      placeholder="https://github.com/..."
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="showcase-demo">Live demo URL</Label>
                    <Input
                      id="showcase-demo"
                      placeholder="https://..."
                      value={demoUrl}
                      onChange={(e) => setDemoUrl(e.target.value)}
                    />
                  </div>
                  <Button onClick={handleUpdateShowcase} disabled={updatingShowcase} className="w-full">
                    {updatingShowcase ? "Saving..." : "Save showcase"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-10 gap-1.5 rounded-full px-4"
            onClick={() => {
              if (typeof window !== "undefined") {
                navigator.clipboard.writeText(window.location.href);
                toast({ title: "Project link copied" });
              }
            }}
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </Button>

          {canApply &&
            (!currentUser ? (
              <Button
                size="sm"
                className="h-10 rounded-full bg-[#1d4ed8] px-5 text-white hover:bg-[#1e40af]"
                onClick={() => router.push("/sign-in")}
              >
                Apply to join
              </Button>
            ) : (
              <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    className="h-10 rounded-full bg-[#1d4ed8] px-5 text-white hover:bg-[#1e40af]"
                  >
                    Apply to join
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Apply to {project.title}</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Role (e.g. Frontend Dev)"
                        value={roleRequested}
                        onChange={(e) => setRoleRequested(e.target.value)}
                      />
                      <Input
                        placeholder="Availability (e.g. 10 hrs/wk)"
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="shrink-0 text-xs text-[#56565c]">Resume (optional)</Label>
                      {resumePreview ? (
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="outline" size="sm" asChild>
                            <a href={resumePreview} target="_blank" rel="noopener noreferrer">
                              View attached
                            </a>
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setResumePreview(null)}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <div className="flex-1">
                          <FileUpload
                            projectId="temp"
                            onUploadComplete={(url) => {
                              setResumePreview(url);
                              toast({ title: "Resume attached" });
                            }}
                            accept=".pdf,.doc,.docx,image/*"
                            maxSize={2 * 1024 * 1024}
                            buttonText="Upload resume"
                          />
                        </div>
                      )}
                    </div>
                    <Textarea
                      placeholder="Share relevant experience and why you want to join..."
                      value={applyMessage}
                      onChange={(e) => setApplyMessage(e.target.value)}
                      rows={4}
                    />
                    <p className="text-xs text-[#64748b]">
                      Unreviewed applications expire in 14 days. Max 5 per day.
                    </p>
                    <Button onClick={handleApply} disabled={applying} className="w-full">
                      {applying ? "Submitting..." : "Submit application"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            ))}

          {isMember && (
            <Button
              size="sm"
              className="h-10 gap-1.5 rounded-full bg-[#111113] px-5 text-white hover:bg-[#1d4ed8]"
              asChild
            >
              <Link href={`/team/${project.id}`}>
                <MessageSquare className="h-3.5 w-3.5" /> Open workspace
              </Link>
            </Button>
          )}

          {isOwner && (
            <Button variant="outline" size="sm" className="h-10 gap-1.5 rounded-full px-4" asChild>
              <Link href={`/projects/${project.id}/settings`}>
                <Settings className="h-3.5 w-3.5" /> Settings
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Archived / Expired Project Restore Banner (Owner Only) */}
      {isOwner && project.status === "CANCELLED" && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-[#991b1b]">
              This project is archived or expired
            </h2>
            <p className="text-[13px] text-[#7f1d1d]">
              Restore it to reopen recruiting (or set it to FULL if all seats are taken) and reset the 30-day inactivity clock.
            </p>
          </div>
          <Button
            size="sm"
            onClick={handleRestoreProject}
            disabled={restoring}
            className="shrink-0 gap-1.5 rounded-full bg-[#1d4ed8] px-5 text-white hover:bg-[#1e40af]"
          >
            {restoring ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            {restoring ? "Restoring..." : "Restore project"}
          </Button>
        </div>
      )}

      {/* Pending Invitation or Application Banner */}
      {userApplication && !isMember &&
        (userApplication.type === "INVITATION" ? (
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-5 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold text-[#1e3a8a]">
                  You have been invited to join this team
                </h2>
                <Badge variant="outline" className="border-[#93c5fd] bg-white text-[11px] text-[#1d4ed8]">
                  {userApplication.status}
                </Badge>
              </div>
              <p className="text-[14px] text-[#1e293b]">&ldquo;{userApplication.message}&rdquo;</p>
              <div className="flex flex-wrap gap-4 text-[12px] text-[#475569]">
                {userApplication.roleRequested && (
                  <span>Role: {userApplication.roleRequested}</span>
                )}
                {userApplication.expiresAt && (
                  <span>Expires {daysLeft(new Date(userApplication.expiresAt))}</span>
                )}
              </div>
            </div>

            {userApplication.status === "PENDING" && (
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => handleRespondInvite(userApplication.id, true)}
                  disabled={respondingInvite}
                  className="gap-1.5 rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                >
                  <Check className="h-4 w-4" /> Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleRespondInvite(userApplication.id, false)}
                  disabled={respondingInvite}
                  className="gap-1.5 rounded-full bg-white"
                >
                  <X className="h-4 w-4" /> Decline
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-[#fafbfc] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-[#111113]">
                Your application:{" "}
                <span className="text-[#1d4ed8]">{userApplication.status}</span>
              </p>
              {userApplication.expiresAt && (
                <span className="text-[12px] text-[#64748b]">
                  Expires {daysLeft(new Date(userApplication.expiresAt))}
                </span>
              )}
            </div>

            <div className="space-y-2 border-t border-[#e5e5e0] pt-3">
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {userApplication.messages?.map((m, i) => (
                  <div
                    key={i}
                    className={`rounded-xl px-3.5 py-2 text-[13px] ${m.senderId === currentUser?.id
                      ? "ml-8 bg-[#1d4ed8] text-white"
                      : "mr-8 bg-white text-[#111113]"
                      }`}
                  >
                    {m.content}
                  </div>
                ))}
                {!userApplication.messages?.length && (
                  <p className="text-[12px] text-[#64748b]">No messages yet.</p>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Message project owner..."
                  value={msgContent[userApplication.id] || ""}
                  onChange={(e) =>
                    setMsgContent({ ...msgContent, [userApplication.id]: e.target.value })
                  }
                  className="h-9 bg-white text-[13px]"
                />
                <Button
                  size="sm"
                  onClick={() => handleSendMsg(userApplication.id)}
                  disabled={sendingMsg[userApplication.id]}
                  className="h-9 gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </Button>
              </div>
            </div>
          </div>
        ))}

      {/* Main Two-Column Grid */}
      <div className="grid gap-8 lg:grid-cols-[1fr_310px] lg:gap-10">
        {/* Left Column */}
        <div className="min-w-0 space-y-7">
          {/* Owner Segmented Navigation Tabs */}
          {isOwner && (
            <div className="flex flex-wrap gap-1 border-b border-[#e5e5e0]">
              {ownerTabs.map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative inline-flex items-center gap-2 px-3 pb-3 text-[14px] font-medium transition-colors ${isActive ? "text-[#111113]" : "text-[#64748b] hover:text-[#111113]"
                      }`}
                  >
                    <span>{t.label}</span>
                    {t.badge !== undefined && t.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular ${isActive
                          ? "bg-[#eff6ff] text-[#1d4ed8]"
                          : "bg-[#f1f5f9] text-[#475569]"
                          }`}
                      >
                        {t.badge}
                      </span>
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="projectDetailTab"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#1d4ed8]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {(!isOwner || activeTab === "overview") && (
            <div className="space-y-8">
              {project.status === "COMPLETED" &&
                (project.githubUrl || project.demoUrl || (project.gallery?.length ?? 0) > 0) && (
                  <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-[#fafbfc] p-6">
                    <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#111113]">
                      <LayoutTemplate className="h-4 w-4 text-[#1d4ed8]" />
                      Project showcase
                    </h2>
                    <div className="flex flex-wrap gap-3">
                      {project.githubUrl && (
                        <Button asChild variant="outline" size="sm" className="gap-2 bg-white">
                          <a href={project.githubUrl} target="_blank" rel="noopener noreferrer">
                            <Code className="h-4 w-4" /> Source code
                          </a>
                        </Button>
                      )}
                      {project.demoUrl && (
                        <Button asChild size="sm" className="gap-2 bg-[#1d4ed8] text-white">
                          <a href={project.demoUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-4 w-4" /> Live demo
                          </a>
                        </Button>
                      )}
                    </div>
                    {project.gallery && project.gallery.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                        {project.gallery.map((img, idx) => (
                          <img
                            key={idx}
                            src={img}
                            alt={`Showcase ${idx + 1}`}
                            className="aspect-video w-full rounded-xl border border-[#e5e5e0] object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

              <section className="space-y-2.5">
                <h2 className="text-[16px] font-semibold text-[#111113]">About this project</h2>
                <div className="max-w-[68ch] space-y-2 text-[15px] leading-[1.68] text-[#475569] [&_a]:text-[#1d4ed8] [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc">
                  <ReactMarkdown>{project.description}</ReactMarkdown>
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[#efefe9] pt-7">
                <h2 className="text-[16px] font-semibold text-[#111113]">Problem statement</h2>
                <div className="max-w-[68ch] space-y-2 text-[15px] leading-[1.68] text-[#475569] [&_a]:text-[#1d4ed8] [&_a]:underline [&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc">
                  <ReactMarkdown>{project.problemStatement}</ReactMarkdown>
                </div>
              </section>

              {project.requiredSkills.length > 0 && (
                <section className="space-y-3 border-t border-[#efefe9] pt-7">
                  <h2 className="text-[16px] font-semibold text-[#111113]">Skills needed</h2>
                  <div className="flex flex-wrap gap-2">
                    {project.requiredSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1 text-[13px] font-medium text-[#1e293b]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* APPLICATIONS TAB (OWNER) */}
          {isOwner && activeTab === "applications" && (
            <div className="space-y-4">
              {allApplications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d4d4ce] py-14 text-center">
                  <p className="text-[14px] text-[#56565c]">No applications received yet.</p>
                </div>
              ) : (
                allApplications.map((app) => (
                  <div
                    key={app.id}
                    className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border border-[#e5e5e0]">
                          <AvatarImage src={app.user?.avatar || ""} alt={app.user?.name || ""} />
                          <AvatarFallback>{app.user?.name?.[0] || "?"}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/profile/${app.user?.id}`}
                              className="text-[14px] font-semibold text-[#111113] hover:text-[#1d4ed8]"
                            >
                              {app.user?.name}
                            </Link>
                            {app.user?.githubUrl && (
                              <a
                                href={app.user.githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="GitHub profile"
                                className="text-[#64748b] hover:text-[#111113]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                          {app.createdAt && (
                            <p className="text-[12px] text-[#64748b]">
                              {timeAgo(new Date(app.createdAt))}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant={
                          app.status === "PENDING"
                            ? "secondary"
                            : app.status === "ACCEPTED"
                              ? "default"
                              : "destructive"
                        }
                      >
                        {app.status}
                      </Badge>
                    </div>

                    {app.message && (
                      <p className="rounded-xl bg-[#f8fafc] p-3.5 text-[14px] leading-relaxed text-[#334155]">
                        {app.message}
                      </p>
                    )}

                    {(app.roleRequested || app.availability) && (
                      <div className="flex flex-wrap gap-5 text-[13px] text-[#56565c]">
                        {app.roleRequested && (
                          <span>
                            <strong className="text-[#111113]">Role:</strong> {app.roleRequested}
                          </span>
                        )}
                        {app.availability && (
                          <span>
                            <strong className="text-[#111113]">Availability:</strong>{" "}
                            {app.availability}
                          </span>
                        )}
                      </div>
                    )}

                    {app.user?.skills && app.user.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {app.user.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-[#f1f5f9] px-2 py-0.5 text-[12px] font-medium text-[#334155]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {app.status === "PENDING" && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => handleRespond(app.id, "ACCEPTED")}
                            className="rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                          >
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRespond(app.id, "REJECTED")}
                            className="rounded-full"
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      {app.status === "EXPIRED" && project.status !== "CANCELLED" && project.status !== "COMPLETED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={reopeningId === app.id}
                          onClick={() => handleReopenApplication(app.id)}
                          className="gap-1.5 rounded-full border-[#93c5fd] text-[#1d4ed8] hover:bg-[#eff6ff]"
                        >
                          {reopeningId === app.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          Reopen (14d)
                        </Button>
                      )}
                      {app.resumeUrl && (
                        <Button variant="ghost" size="sm" asChild className="ml-auto gap-1.5">
                          <a href={app.resumeUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" /> Resume
                          </a>
                        </Button>
                      )}
                    </div>

                    <div className="space-y-2.5 border-t border-[#efefe9] pt-3">
                      <div className="max-h-36 space-y-2 overflow-y-auto">
                        {app.messages.map((m, i) => (
                          <div
                            key={i}
                            className={`rounded-xl px-3.5 py-2 text-[13px] ${m.senderId === currentUser?.id
                              ? "ml-8 bg-[#eff6ff] text-[#1e3a8a]"
                              : "mr-8 bg-[#f4f4f0] text-[#111113]"
                              }`}
                          >
                            <p className="mb-0.5 text-[11px] font-semibold opacity-70">
                              {m.senderName || (m.senderId === currentUser?.id ? "You" : "Applicant")}
                            </p>
                            <p>{m.content}</p>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Reply to applicant..."
                          value={msgContent[app.id] || ""}
                          onChange={(e) =>
                            setMsgContent({ ...msgContent, [app.id]: e.target.value })
                          }
                          className="h-9 text-[13px]"
                        />
                        <Button
                          size="sm"
                          onClick={() => handleSendMsg(app.id)}
                          disabled={sendingMsg[app.id]}
                          className="h-9"
                        >
                          Send
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* MATCHING BUILDERS TAB (OWNER) */}
          {isOwner && activeTab === "matching" && (
            <div className="space-y-8">
              {recommendedUsers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d4d4ce] py-14 text-center">
                  <p className="text-[14px] text-[#56565c]">
                    No matching builders right now. Share your invite link to bring teammates in.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {recommendedUsers.map((user) => {
                    const isTeamMember = project.team.some((t) => t.userId === user.id);
                    const isInvited =
                      sentInviteUserIds.has(user.id) ||
                      (user.appType === "INVITATION" && user.appStatus === "PENDING");
                    const hasApplied =
                      user.appType === "APPLICATION" && user.appStatus === "PENDING";

                    return (
                      <div
                        key={user.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-5 transition-colors hover:border-[#2563eb]/45"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="h-10 w-10 shrink-0 border border-[#e5e5e0]">
                              <AvatarImage src={user.avatar || ""} alt={user.name} />
                              <AvatarFallback>{user.name[0]}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <Link
                                href={`/profile/${user.id}`}
                                className="block truncate text-[14px] font-semibold text-[#111113] hover:text-[#1d4ed8]"
                              >
                                {user.name}
                              </Link>
                              {user.bio && (
                                <p className="truncate text-[12px] text-[#64748b]">{user.bio}</p>
                              )}
                            </div>
                          </div>
                          {user.matchScore && (
                            <span className="shrink-0 rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                              {user.matchScore}
                            </span>
                          )}
                        </div>

                        {user.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {user.skills.slice(0, 4).map((s) => (
                              <span
                                key={s}
                                className="rounded-md bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex justify-end border-t border-[#efefe9] pt-3">
                          {isTeamMember ? (
                            <Badge variant="secondary">On team</Badge>
                          ) : isInvited ? (
                            <Badge variant="outline" className="border-[#93c5fd] text-[#1d4ed8]">
                              Invite sent
                            </Badge>
                          ) : hasApplied ? (
                            <Badge variant="outline" className="border-[#fde68a] text-[#b45309]">
                              Applied
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              className="h-8 gap-1.5 rounded-full bg-[#111113] px-4 text-[12px] text-white hover:bg-[#1d4ed8]"
                              onClick={() => {
                                setInviteUser(user);
                                setInviteRole("Collaborator");
                                setInviteMessage(
                                  `Hi ${user.name}, we're building "${project.title}" and your experience with ${user.skills.slice(0, 2).join(", ") || "this stack"
                                  } would be a great fit.`
                                );
                              }}
                            >
                              <UserPlus className="h-3.5 w-3.5" /> Invite
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {potentialCoFounders.length > 0 && (
                <section className="space-y-4 border-t border-[#efefe9] pt-6">
                  <h3 className="text-[16px] font-semibold text-[#111113]">
                    Similar projects
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {potentialCoFounders.map((p) => (
                      <Link
                        key={p.id}
                        href={`/projects/${p.id}`}
                        className="group space-y-2 rounded-2xl border border-[#e5e5e0] bg-[#fafbfc] p-4 transition-colors hover:border-[#2563eb]/45 hover:bg-white"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                            {p.title}
                          </span>
                          {p.matchScore && (
                            <span className="text-[11px] font-medium text-[#1d4ed8]">
                              {p.matchScore}
                            </span>
                          )}
                        </div>
                        <p className="line-clamp-2 text-[12px] text-[#64748b]">{p.description}</p>
                        <p className="text-[11px] text-[#64748b]">by {p.owner.name}</p>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Sticky Right Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-[90px] lg:self-start">
          {/* Team Capacity & Roster */}
          <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[14px]">
                <h2 className="font-semibold text-[#111113]">Team</h2>
                <span className="font-medium text-[#56565c] tabular">
                  {project.team.length}/{project.teamSizeMax}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                <div
                  className="h-full rounded-full bg-[#1d4ed8] transition-all"
                  style={{ width: `${capacityPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {project.team.map((m) => (
                <Link
                  key={m.id}
                  href={`/profile/${m.user.id}`}
                  className="flex items-center gap-3 rounded-xl p-1.5 -mx-1.5 transition-colors hover:bg-[#f8fafc]"
                >
                  <Avatar className="h-8 w-8 border border-[#e5e5e0]">
                    <AvatarImage src={m.user.avatar || ""} alt={m.user.name} />
                    <AvatarFallback className="text-xs">{m.user.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[#111113]">
                      {m.user.name}
                    </p>
                    <p className="text-[11px] text-[#64748b]">
                      {m.role === "admin" ? "Owner" : "Member"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Activity Status */}
          <div className="space-y-2 rounded-2xl border border-[#e5e5e0] bg-[#fafbfc] p-5">
            <h2 className="text-[13px] font-semibold text-[#111113]">Activity</h2>
            <div className="flex items-center gap-2 text-[13px] text-[#334155]">
              <span className={`h-2 w-2 rounded-full ${health.color}`} />
              <span>{health.label}</span>
            </div>
            {project.owner.lastLoginAt && (
              <p className="text-[12px] text-[#64748b]">
                Owner active {timeAgo(new Date(project.owner.lastLoginAt))}
              </p>
            )}
          </div>

          {/* Private Invite Pass (Owner Only) */}
          {project.inviteCode && isOwner && (
            <div className="space-y-3 rounded-2xl bg-[#0f172a] p-5 text-white">
              <div className="flex items-center justify-between text-[12px] text-[#cbd5e1]">
                <span className="font-semibold text-white">Invite link</span>
                <span>Owner only</span>
              </div>
              <p className="break-all rounded-lg bg-white/10 px-3 py-2 font-mono text-[11px] text-[#dbeafe]">
                /invite/{project.inviteCode}
              </p>
              <Button
                size="sm"
                onClick={copyInviteUrl}
                className="w-full gap-1.5 rounded-full bg-[#2563eb] text-white hover:bg-[#3b82f6]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? "Copied link" : "Copy invite link"}
              </Button>
            </div>
          )}
        </aside>
      </div>

      {/* Invite Modal */}
      <Dialog open={Boolean(inviteUser)} onOpenChange={(open) => !open && setInviteUser(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#1d4ed8]" />
              Invite {inviteUser?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <Input
                id="invite-role"
                placeholder="e.g. Frontend Engineer"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-msg">Message</Label>
              <Textarea
                id="invite-msg"
                rows={4}
                value={inviteMessage}
                onChange={(e) => setInviteMessage(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setInviteUser(null)}
                disabled={sendingInvite}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSendInvite}
                disabled={sendingInvite}
                className="bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
              >
                {sendingInvite ? "Sending..." : "Send invite"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
