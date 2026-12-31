"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Hammer,
  HelpCircle,
  Layers,
  LayoutTemplate,
  Link2,
  ListChecks,
  Loader2,
  Lock,
  MessageSquare,
  PauseCircle,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wrench,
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
import { ShareProjectBar } from "@/components/project/share-project-bar";
import {
  reopenExpiredApplication,
  respondToApplication,
  respondToCollaborationInvite,
  sendApplicationMessage,
  sendCollaborationInvite,
} from "@/actions/application";
import {
  addProjectUpdate,
  applyToProject,
  deleteProjectUpdate,
  reactivateProject,
  saveProjectExtras,
  updateProjectShowcase,
  updateProjectStatus,
} from "@/actions/project";
import type { ProjectResourceKind } from "@/lib/models/Project";
import { daysLeft, formatDate, getHealthStatus, timeAgo } from "@/lib/utils";
import { isSafeHttpUrl, isSafeMediaOrHttpUrl } from "@/lib/validation";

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

interface ApplicationAnswer {
  question: string;
  answer: string;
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
  answers?: ApplicationAnswer[];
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

interface OpenRoleItem {
  id: string;
  title: string;
  count: number;
  filled: number;
  skills: string[];
  note?: string;
}

interface CommitmentInfo {
  hoursPerWeek?: string;
  timezone?: string;
  cadence?: string;
  communication?: string;
}

interface ResourceItem {
  id: string;
  label: string;
  url: string;
  kind?: ProjectResourceKind;
}

interface ProjectUpdateItem {
  id: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  createdAt: Date | string;
}

interface CommunityBadgeInfo {
  id: string;
  name: string;
  slug: string;
  domain: string;
}

interface DraftRole {
  title: string;
  count: number;
  filled: number;
  skillsText: string;
  note: string;
}

interface DraftResource {
  label: string;
  url: string;
  kind: ProjectResourceKind;
}

type ConfigureTab = "roles" | "commitment" | "links" | "questions";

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

interface RelatedProject {
  id: string;
  title: string;
  description: string;
  domain: string;
  teamSizeMax: number;
  requiredSkills: string[];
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
    openRoles?: OpenRoleItem[];
    commitment?: CommitmentInfo | null;
    resources?: ResourceItem[];
    screeningQuestions?: string[];
    updates?: ProjectUpdateItem[];
    community?: CommunityBadgeInfo | null;
    domain: string;
    projectType?: string;
    hackathon?: {
      eventName?: string;
      track?: string;
      prizeOrGoal?: string;
    } | null;
    createdAt: Date | string;
    owner: { id: string; name: string; avatar?: string; lastLoginAt?: Date | string };
    team: TeamMemberItem[];
    messages?: { createdAt: Date | string }[];
  };
  isOwner: boolean;
  isMember: boolean;
  userApplication: ApplicationItem | null;
  allApplications: ApplicationItem[];
  currentUser: {
    id: string;
    name: string;
    email?: string;
    avatar?: string;
    skills?: string[];
  } | null;
  recommendedUsers?: RecommendedUser[];
  potentialCoFounders?: CoFounderProject[];
  relatedProjects?: RelatedProject[];
}

type OwnerTab = "overview" | "applications" | "matching" | "manage";

const STATUS_BADGE: Record<string, string> = {
  OPEN: "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]",
  FULL: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  ACTIVE: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  ON_HOLD: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  SUSPENDED: "bg-[#fff1f2] text-[#be123c] border-[#fecdd3]",
  COMPLETED: "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]",
  CANCELLED: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
};

const RESOURCE_KIND_LABELS: Record<ProjectResourceKind, string> = {
  REPO: "Repository",
  FIGMA: "Figma",
  DOCS: "Docs",
  DEMO: "Demo",
  OTHER: "Link",
};

function getResourceIcon(kind?: ProjectResourceKind) {
  switch (kind) {
    case "REPO":
      return Code;
    case "FIGMA":
      return Layers;
    case "DOCS":
      return BookOpen;
    case "DEMO":
      return Globe;
    default:
      return Link2;
  }
}

export function ProjectDetail({
  project,
  isOwner,
  isMember,
  userApplication,
  allApplications,
  currentUser,
  recommendedUsers = [],
  potentialCoFounders = [],
  relatedProjects = [],
}: ProjectDetailProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");
  const [appFilter, setAppFilter] = useState<"ALL" | "PENDING" | "EXPIRED" | "ACCEPTED" | "REJECTED">("ALL");
  const [activeSnapshot, setActiveSnapshot] = useState<"domain" | "seats" | "deadline" | "activity" | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyMessage, setApplyMessage] = useState("");
  const [roleRequested, setRoleRequested] = useState("");
  const [availability, setAvailability] = useState("");
  const [screeningAnswers, setScreeningAnswers] = useState<string[]>([]);
  const [resumePreview, setResumePreview] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateTitle, setUpdateTitle] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [deletingUpdateId, setDeletingUpdateId] = useState<string | null>(null);

  const [configureOpen, setConfigureOpen] = useState(false);
  const [configureTab, setConfigureTab] = useState<ConfigureTab>("roles");
  const [draftRoles, setDraftRoles] = useState<DraftRole[]>([]);
  const [draftHours, setDraftHours] = useState("");
  const [draftTimezone, setDraftTimezone] = useState("");
  const [draftCadence, setDraftCadence] = useState("");
  const [draftCommunication, setDraftCommunication] = useState("");
  const [draftGithubUrl, setDraftGithubUrl] = useState("");
  const [draftDemoUrl, setDraftDemoUrl] = useState("");
  const [draftResources, setDraftResources] = useState<DraftResource[]>([]);
  const [draftQuestions, setDraftQuestions] = useState<string[]>([]);
  const [savingExtras, setSavingExtras] = useState(false);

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
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [reopeningId, setReopeningId] = useState<string | null>(null);

  const lastMsgDate = project.messages?.[0]?.createdAt;
  const health = getHealthStatus(
    project.owner.lastLoginAt ? new Date(project.owner.lastLoginAt) : new Date(),
    lastMsgDate ? new Date(lastMsgDate) : undefined
  );
  const canApply = project.status === "OPEN" && !isOwner && !isMember && !userApplication;
  const openSeats = Math.max(0, project.teamSizeMax - project.team.length);
  const capacityPct = Math.min(100, Math.round((project.team.length / Math.max(project.teamSizeMax, 1)) * 100));
  const pendingAppsCount = allApplications.filter((a) => a.status === "PENDING").length;
  const filteredApplications =
    appFilter === "ALL"
      ? allApplications
      : allApplications.filter((a) => a.status === appFilter);
  const stageIndex =
    project.status === "OPEN"
      ? 0
      : project.status === "FULL"
        ? 1
        : project.status === "ACTIVE"
          ? 2
          : project.status === "COMPLETED"
            ? 3
            : -1;
  const lifecycleStages = ["Recruiting", "Team full", "Building", "Shipped"];

  const normalizedUserSkills = new Set(
    (currentUser?.skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const matchedSkills = project.requiredSkills.filter((skill) =>
    normalizedUserSkills.has(skill.trim().toLowerCase())
  );
  const missingSkills = project.requiredSkills.filter(
    (skill) => !normalizedUserSkills.has(skill.trim().toLowerCase())
  );
  const fitPct =
    project.requiredSkills.length > 0
      ? Math.round((matchedSkills.length / project.requiredSkills.length) * 100)
      : 0;

  const deadlineText = project.deadline ? daysLeft(new Date(project.deadline)) : "Rolling";
  const isDeadlineExpired = deadlineText === "Expired";
  const isDeadlineUrgent =
    deadlineText === "Today" || deadlineText === "1 day left" || /^[2-5] days left$/.test(deadlineText);

  async function handleCopyBrief() {
    const text = `${project.title} (by ${project.owner.name})\n\nProblem: ${project.problemStatement}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBrief(true);
      toast({ title: "Problem brief copied" });
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      toast({ title: "Could not copy", variant: "destructive" });
    }
  }

  function toggleSnapshot(key: "domain" | "seats" | "deadline" | "activity") {
    setActiveSnapshot((prev) => (prev === key ? null : key));
  }

  const openRoles = project.openRoles ?? [];
  const commitment = project.commitment ?? null;
  const hasCommitment = Boolean(
    commitment &&
      (commitment.hoursPerWeek ||
        commitment.timezone ||
        commitment.cadence ||
        commitment.communication)
  );
  const safeGithubUrl =
    project.githubUrl && isSafeHttpUrl(project.githubUrl) ? project.githubUrl : undefined;
  const safeDemoUrl =
    project.demoUrl && isSafeHttpUrl(project.demoUrl) ? project.demoUrl : undefined;
  const safeGallery = (project.gallery ?? []).filter((img) => isSafeHttpUrl(img));
  const safeResources = (project.resources ?? []).filter((res) => isSafeHttpUrl(res.url));
  const hasAnyResources = Boolean(safeGithubUrl || safeDemoUrl || safeResources.length > 0);
  const screeningQuestions = project.screeningQuestions ?? [];
  const updates = project.updates ?? [];

  function openConfigureModal(tab: ConfigureTab = "roles") {
    setDraftRoles(
      openRoles.map((r) => ({
        title: r.title,
        count: r.count,
        filled: r.filled,
        skillsText: r.skills.join(", "),
        note: r.note || "",
      }))
    );
    setDraftHours(commitment?.hoursPerWeek || "");
    setDraftTimezone(commitment?.timezone || "");
    setDraftCadence(commitment?.cadence || "");
    setDraftCommunication(commitment?.communication || "");
    setDraftGithubUrl(project.githubUrl || "");
    setDraftDemoUrl(project.demoUrl || "");
    setDraftResources(
      (project.resources ?? []).map((res) => ({
        label: res.label,
        url: res.url,
        kind: res.kind || "OTHER",
      }))
    );
    setDraftQuestions([...screeningQuestions]);
    setConfigureTab(tab);
    setConfigureOpen(true);
  }

  function openApplyForRole(roleTitle?: string) {
    if (!currentUser) {
      router.push("/sign-in");
      return;
    }
    if (roleTitle !== undefined) {
      setRoleRequested(roleTitle);
    }
    setScreeningAnswers((prev) =>
      screeningQuestions.map((_, idx) => prev[idx] ?? "")
    );
    setApplyOpen(true);
  }

  async function handleQuickStatusChange(
    nextStatus: "ACTIVE" | "ON_HOLD" | "SUSPENDED" | "COMPLETED" | "CANCELLED",
    confirmMessage?: string
  ) {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setUpdatingStatus(nextStatus);
    const res = await updateProjectStatus(project.id, nextStatus);
    setUpdatingStatus(null);
    if (res.error) {
      toast({ title: "Could not update status", description: res.error, variant: "destructive" });
    } else {
      const statusLabels: Record<typeof nextStatus, string> = {
        ACTIVE: "Marked as building",
        ON_HOLD: "Project put on hold",
        SUSPENDED: "Project suspended",
        COMPLETED: "Marked as completed",
        CANCELLED: "Project archived",
      };
      toast({ title: statusLabels[nextStatus] });
      router.refresh();
    }
  }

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
    const answersPayload = screeningQuestions
      .map((question, idx) => ({
        question,
        answer: (screeningAnswers[idx] || "").trim(),
      }))
      .filter((entry) => entry.answer.length > 0);
    const result = await applyToProject(
      project.id,
      applyMessage,
      roleRequested,
      availability,
      resumePreview || undefined,
      answersPayload.length > 0 ? answersPayload : undefined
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
      setScreeningAnswers([]);
      router.refresh();
    }
  }

  async function handleSaveExtras() {
    setSavingExtras(true);
    const res = await saveProjectExtras(project.id, {
      openRoles: draftRoles
        .map((r) => ({
          title: r.title.trim(),
          count: Math.max(1, Number(r.count) || 1),
          filled: Math.max(0, Number(r.filled) || 0),
          skills: r.skillsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          note: r.note.trim() || undefined,
        }))
        .filter((r) => r.title.length > 0),
      commitment: {
        hoursPerWeek: draftHours,
        timezone: draftTimezone,
        cadence: draftCadence,
        communication: draftCommunication,
      },
      githubUrl: draftGithubUrl,
      demoUrl: draftDemoUrl,
      resources: draftResources.filter(
        (resItem) => resItem.label.trim().length > 0 || resItem.url.trim().length > 0
      ),
      screeningQuestions: draftQuestions.map((q) => q.trim()).filter(Boolean),
    });
    setSavingExtras(false);
    if (res.error) {
      toast({ title: "Could not save details", description: res.error, variant: "destructive" });
    } else {
      toast({ title: "Project details saved" });
      setConfigureOpen(false);
      router.refresh();
    }
  }

  async function handlePostUpdate() {
    if (!updateTitle.trim() || !updateBody.trim()) {
      toast({
        title: "Title and details are required",
        variant: "destructive",
      });
      return;
    }
    setPostingUpdate(true);
    const res = await addProjectUpdate(project.id, updateTitle, updateBody);
    setPostingUpdate(false);
    if (res.error) {
      toast({ title: "Could not post update", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: "Update posted",
        description: "Your build log is live and the activity clock has reset.",
      });
      setUpdateTitle("");
      setUpdateBody("");
      setUpdateModalOpen(false);
      router.refresh();
    }
  }

  async function handleDeleteUpdate(updateId: string) {
    if (!window.confirm("Delete this build log update?")) return;
    setDeletingUpdateId(updateId);
    const res = await deleteProjectUpdate(project.id, updateId);
    setDeletingUpdateId(null);
    if (res.error) {
      toast({ title: "Could not delete update", description: res.error, variant: "destructive" });
    } else {
      toast({ title: "Update deleted" });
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

  async function copyInviteUrl() {
    if (typeof window === "undefined" || !project.inviteCode) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/invite/${project.inviteCode}`);
      setCopiedLink(true);
      toast({ title: "Invite link copied" });
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast({ title: "Could not copy invite link", variant: "destructive" });
    }
  }

  async function handleRestoreProject() {
    setRestoring(true);
    const res = await reactivateProject(project.id);
    setRestoring(false);
    if (res.error) {
      toast({ title: "Could not reactivate", description: res.error, variant: "destructive" });
    } else {
      toast({
        title: "Project reactivated",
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
    { id: "manage", label: "Manage" },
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
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${STATUS_BADGE[project.status] || "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]"
                }`}
            >
              {project.status.replace("_", " ")}
            </span>
            <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[12px] font-medium text-[#334155]">
              {project.domain}
            </span>
            {project.projectType === "HACKATHON" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[12px] font-semibold text-amber-800">
                <Trophy className="h-3 w-3 text-amber-600" />
                Hackathon
              </span>
            )}
            {project.community && (
              <Link
                href={`/communities/${project.community.slug}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[12px] font-medium text-[#1d4ed8] transition-colors hover:border-[#1d4ed8] hover:bg-[#dbeafe]"
              >
                <Building2 className="h-3 w-3" />
                Built in {project.community.name}
              </Link>
            )}
            {project.isPrivate && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0f172a] px-2.5 py-0.5 text-[11px] font-medium text-white">
                <Lock className="h-3 w-3" /> Private
              </span>
            )}
          </div>

          <h1 className="text-[clamp(1.9rem,3.6vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-[#111113]">
            {project.title}
          </h1>

          {project.projectType === "HACKATHON" &&
            (project.hackathon?.eventName ||
              project.hackathon?.track ||
              project.hackathon?.prizeOrGoal) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-amber-200/90 bg-amber-50/60 px-4 py-2.5 text-[13px]">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                  <Trophy className="h-3.5 w-3.5 text-amber-600" />
                  Hackathon Details
                </span>
                {project.hackathon.eventName && (
                  <span className="text-[#56565c]">
                    <span className="font-medium text-[#111113]">Event:</span>{" "}
                    {project.hackathon.eventName}
                  </span>
                )}
                {project.hackathon.track && (
                  <span className="text-[#56565c]">
                    <span className="font-medium text-[#111113]">Track:</span>{" "}
                    {project.hackathon.track}
                  </span>
                )}
                {project.hackathon.prizeOrGoal && (
                  <span className="text-[#56565c]">
                    <span className="font-medium text-[#111113]">Prize / Goal:</span>{" "}
                    {project.hackathon.prizeOrGoal}
                  </span>
                )}
              </div>
            )}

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
              <Dialog
                open={applyOpen}
                onOpenChange={(open) => {
                  setApplyOpen(open);
                  if (open) {
                    setScreeningAnswers((prev) =>
                      screeningQuestions.map((_, idx) => prev[idx] ?? "")
                    );
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    className="h-10 rounded-full bg-[#1d4ed8] px-5 text-white hover:bg-[#1e40af]"
                  >
                    Apply to join
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[85vh] overflow-y-auto">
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
                    {screeningQuestions.length > 0 && (
                      <div className="space-y-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Screening questions
                        </p>
                        {screeningQuestions.map((question, idx) => (
                          <div key={`sq-${idx}`} className="space-y-1.5">
                            <Label
                              htmlFor={`screening-q-${idx}`}
                              className="text-[12.5px] font-medium text-[#111113]"
                            >
                              {idx + 1}. {question}
                            </Label>
                            <Input
                              id={`screening-q-${idx}`}
                              placeholder="Your answer..."
                              value={screeningAnswers[idx] || ""}
                              onChange={(e) => {
                                const next = [...screeningAnswers];
                                next[idx] = e.target.value;
                                setScreeningAnswers(next);
                              }}
                              className="bg-white text-[13px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Label className="shrink-0 text-xs text-[#56565c]">Resume (optional)</Label>
                      {resumePreview && isSafeMediaOrHttpUrl(resumePreview, "resume") ? (
                        <div className="flex flex-wrap items-center gap-2">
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
                              if (isSafeMediaOrHttpUrl(url, "resume")) {
                                setResumePreview(url);
                                toast({ title: "Resume attached" });
                              } else {
                                toast({ title: "Invalid resume file", variant: "destructive" });
                              }
                            }}
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            uploadType="resume"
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

      {/* 4-stage Lifecycle Tracker */}
      {project.status !== "CANCELLED" &&
        project.status !== "ON_HOLD" &&
        project.status !== "SUSPENDED" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {lifecycleStages.map((stage, idx) => {
            const done = idx < stageIndex;
            const current = idx === stageIndex;
            return (
              <div
                key={stage}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-[12px] font-medium ${
                  current
                    ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                    : done
                      ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
                      : "border-[#e5e5e0] bg-[#fafaf8] text-[#64748b]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular ${
                    current
                      ? "bg-[#1d4ed8] text-white"
                      : done
                        ? "bg-[#047857] text-white"
                        : "border border-[#e5e5e0] bg-white text-[#64748b]"
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <span className="truncate">{stage}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Paused / Suspended / Archived Status Banner */}
      {project.status === "ON_HOLD" && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#fde68a] bg-white text-[#b45309]">
              <PauseCircle className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[#92400e]">
                This project is currently on hold
              </h2>
              <p className="text-[13px] text-[#78350f]">
                Recruiting is paused.{" "}
                {isOwner
                  ? "Reactivate it anytime to reopen recruiting and reset the 30-day activity window."
                  : "Check back later when the team resumes."}
              </p>
            </div>
          </div>
          {isOwner && (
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
              {restoring ? "Reactivating..." : "Reactivate project"}
            </Button>
          )}
        </div>
      )}

      {project.status === "SUSPENDED" && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#fecdd3] bg-[#fff1f2] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#fecdd3] bg-white text-[#be123c]">
              <Ban className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[#9f1239]">
                This project is suspended
              </h2>
              <p className="text-[13px] text-[#881337]">
                {isOwner
                  ? "Reactivate this project to return it to active listings and reset the 30-day activity window."
                  : "This project is temporarily paused and not accepting new applications."}
              </p>
            </div>
          </div>
          {isOwner && (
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
              {restoring ? "Reactivating..." : "Reactivate project"}
            </Button>
          )}
        </div>
      )}

      {project.status === "CANCELLED" && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#fecaca] bg-white text-[#b91c1c]">
              <Archive className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[#991b1b]">
                This project is archived or expired
              </h2>
              <p className="text-[13px] text-[#7f1d1d]">
                {isOwner
                  ? "Reactivate it to reopen recruiting (or set it to FULL if all seats are taken) and reset the 30-day inactivity clock."
                  : "This project is archived and no longer accepting new applications."}
              </p>
            </div>
          </div>
          {isOwner && (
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
              {restoring ? "Reactivating..." : "Reactivate project"}
            </Button>
          )}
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

            {userApplication.answers && userApplication.answers.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#e5e5e0] bg-white p-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                  Your screening answers
                </p>
                <div className="space-y-2">
                  {userApplication.answers.map((entry, idx) => (
                    <div key={`my-ans-${idx}`} className="text-[12.5px]">
                      <p className="font-medium text-[#111113]">{entry.question}</p>
                      <p className="mt-0.5 text-[#56565c]">{entry.answer}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
            <div className="flex flex-nowrap gap-1 overflow-x-auto border-b border-[#e5e5e0] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {ownerTabs.map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-3 text-[14px] font-medium transition-colors ${isActive ? "text-[#111113]" : "text-[#64748b] hover:text-[#111113]"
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
            <div className="space-y-6">
              {/* Interactive Snapshot Strip — Clean Uniform 1px Hairline Borders */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {/* DOMAIN */}
                  <button
                    type="button"
                    onClick={() => toggleSnapshot("domain")}
                    aria-expanded={activeSnapshot === "domain"}
                    className={`group flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-colors ${
                      activeSnapshot === "domain"
                        ? "border-[#1d4ed8] bg-[#eff6ff]"
                        : "border-[#e5e5e0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                        Domain
                      </span>
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#f4f4f0] text-[#111113] transition-colors group-hover:bg-[#dbeafe] group-hover:text-[#1d4ed8]">
                        <Compass className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div>
                      <p className="truncate text-[16px] font-semibold text-[#111113]">
                        {project.domain}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748b]">
                        {project.requiredSkills.length}{" "}
                        {project.requiredSkills.length === 1 ? "skill" : "skills"} listed
                      </p>
                    </div>
                  </button>

                  {/* SEATS */}
                  <button
                    type="button"
                    onClick={() => toggleSnapshot("seats")}
                    aria-expanded={activeSnapshot === "seats"}
                    className={`group flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-colors ${
                      activeSnapshot === "seats"
                        ? "border-[#1d4ed8] bg-[#eff6ff]"
                        : "border-[#e5e5e0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                        Seats
                      </span>
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#eff6ff] text-[#1d4ed8]">
                        <Users className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[16px] font-semibold text-[#111113] tabular">
                        {project.team.length}/{project.teamSizeMax}
                        <span className="ml-1.5 text-[12px] font-medium text-[#1d4ed8]">
                          {openSeats > 0 ? `· ${openSeats} open` : "· Full"}
                        </span>
                      </p>
                      <div className="flex gap-1" aria-hidden="true">
                        {Array.from({ length: Math.min(project.teamSizeMax, 8) }).map((_, i) => (
                          <span
                            key={i}
                            className={`h-1.5 flex-1 rounded-full ${
                              i < project.team.length ? "bg-[#1d4ed8]" : "bg-[#e5e5e0]"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </button>

                  {/* DEADLINE */}
                  <button
                    type="button"
                    onClick={() => toggleSnapshot("deadline")}
                    aria-expanded={activeSnapshot === "deadline"}
                    className={`group flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-colors ${
                      activeSnapshot === "deadline"
                        ? isDeadlineExpired
                          ? "border-[#dc2626] bg-[#fef2f2]"
                          : "border-[#1d4ed8] bg-[#eff6ff]"
                        : "border-[#e5e5e0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          isDeadlineExpired
                            ? "text-[#b91c1c]"
                            : isDeadlineUrgent
                              ? "text-[#b45309]"
                              : "text-[#64748b]"
                        }`}
                      >
                        Deadline
                      </span>
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${
                          isDeadlineExpired
                            ? "bg-[#fef2f2] text-[#b91c1c]"
                            : isDeadlineUrgent
                              ? "bg-[#fffbeb] text-[#b45309]"
                              : "bg-[#f4f4f0] text-[#111113]"
                        }`}
                      >
                        {isDeadlineExpired ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <Calendar className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </div>
                    <div>
                      <p
                        className={`text-[16px] font-semibold ${
                          isDeadlineExpired
                            ? "text-[#991b1b]"
                            : isDeadlineUrgent
                              ? "text-[#92400e]"
                              : "text-[#111113]"
                        }`}
                      >
                        {deadlineText}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#64748b]">
                        {project.deadline ? formatDate(project.deadline) : "No cutoff date"}
                      </p>
                    </div>
                  </button>

                  {/* ACTIVITY */}
                  <button
                    type="button"
                    onClick={() => toggleSnapshot("activity")}
                    aria-expanded={activeSnapshot === "activity"}
                    className={`group flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-left transition-colors ${
                      activeSnapshot === "activity"
                        ? health.label === "Ghost"
                          ? "border-[#dc2626] bg-[#fef2f2]"
                          : health.label === "Slow"
                            ? "border-[#d97706] bg-[#fffbeb]"
                            : "border-[#059669] bg-[#ecfdf5]"
                        : "border-[#e5e5e0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          health.label === "Ghost"
                            ? "text-[#b91c1c]"
                            : health.label === "Slow"
                              ? "text-[#b45309]"
                              : "text-[#047857]"
                        }`}
                      >
                        Activity
                      </span>
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${
                          health.label === "Ghost"
                            ? "bg-[#fef2f2] text-[#b91c1c]"
                            : health.label === "Slow"
                              ? "bg-[#fffbeb] text-[#b45309]"
                              : "bg-[#ecfdf5] text-[#047857]"
                        }`}
                      >
                        <Activity className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div>
                      <p
                        className={`inline-flex items-center gap-2 text-[16px] font-semibold ${
                          health.label === "Ghost"
                            ? "text-[#991b1b]"
                            : health.label === "Slow"
                              ? "text-[#92400e]"
                              : "text-[#065f46]"
                        }`}
                      >
                        <span className="relative flex h-2 w-2">
                          {health.label === "Active" && (
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                          )}
                          <span className={`relative inline-flex h-2 w-2 rounded-full ${health.color}`} />
                        </span>
                        {health.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#64748b]">
                        {project.owner.lastLoginAt
                          ? `Seen ${timeAgo(new Date(project.owner.lastLoginAt))}`
                          : "Tap for details"}
                      </p>
                    </div>
                  </button>
                </div>

                {/* Expandable Contextual Detail Panel */}
                <AnimatePresence initial={false}>
                  {activeSnapshot && (
                    <motion.div
                      key={activeSnapshot}
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-4 sm:flex-row sm:items-center"
                    >
                      {activeSnapshot === "domain" && (
                        <>
                          <div className="space-y-0.5">
                            <p className="text-[13px] font-semibold text-[#111113]">
                              {project.domain} project
                            </p>
                            <p className="text-[12.5px] text-[#56565c]">
                              Requires {project.requiredSkills.slice(0, 4).join(", ") || "collaborators across roles"}. Browse other teams building in {project.domain}.
                            </p>
                          </div>
                          <Link
                            href={`/projects?domain=${encodeURIComponent(project.domain)}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#111113] transition-colors hover:border-[#1d4ed8] hover:text-[#1d4ed8]"
                          >
                            Browse {project.domain} <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      )}

                      {activeSnapshot === "seats" && (
                        <>
                          <div className="space-y-0.5">
                            <p className="text-[13px] font-semibold text-[#111113]">
                              {openSeats > 0
                                ? `${openSeats} open ${openSeats === 1 ? "seat" : "seats"} remaining (${project.team.length} filled)`
                                : "Team is currently at full capacity"}
                            </p>
                            <p className="text-[12.5px] text-[#56565c]">
                              Currently joined: {project.team.map((m) => m.user.name).join(", ")}.
                            </p>
                          </div>
                          {canApply ? (
                            <Button
                              size="sm"
                              onClick={() => (currentUser ? setApplyOpen(true) : router.push("/sign-in"))}
                              className="h-8 shrink-0 rounded-full bg-[#1d4ed8] px-4 text-[12px] text-white hover:bg-[#1e40af]"
                            >
                              Apply to join
                            </Button>
                          ) : isMember ? (
                            <Link
                              href={`/team/${project.id}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#111113] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#1d4ed8]"
                            >
                              Open team room
                            </Link>
                          ) : null}
                        </>
                      )}

                      {activeSnapshot === "deadline" && (
                        <>
                          <div className="space-y-0.5">
                            <p className="text-[13px] font-semibold text-[#111113]">
                              {isDeadlineExpired
                                ? `Target deadline passed on ${project.deadline ? formatDate(project.deadline) : "earlier date"}`
                                : project.deadline
                                  ? `Applications targeted for ${formatDate(project.deadline)} (${deadlineText})`
                                  : "Rolling recruiting — no fixed cutoff date"}
                            </p>
                            <p className="text-[12.5px] text-[#56565c]">
                              {isDeadlineExpired
                                ? isOwner
                                  ? "Update the deadline in Settings so builders know this project is still active."
                                  : "Check activity before applying — unreviewed applications expire after 14 days."
                                : "Unreviewed applications automatically expire after 14 days to keep queues fresh."}
                            </p>
                          </div>
                          {isOwner && (
                            <Link
                              href={`/projects/${project.id}/settings`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#111113] hover:border-[#1d4ed8] hover:text-[#1d4ed8]"
                            >
                              Update deadline
                            </Link>
                          )}
                        </>
                      )}

                      {activeSnapshot === "activity" && (
                        <>
                          <div className="space-y-0.5">
                            <p className="text-[13px] font-semibold text-[#111113]">
                              Activity health: {health.label}
                            </p>
                            <p className="text-[12.5px] text-[#56565c]">
                              {health.label === "Ghost"
                                ? "Project owner hasn't logged in recently (14+ days). Projects inactive for 30 days are archived automatically and can be restored by the owner."
                                : health.label === "Slow"
                                  ? "Moderate recent activity — owner login or team messages are a few days old."
                                  : "Healthy momentum — owner is active and responding."}
                              {lastMsgDate ? ` Last team message: ${timeAgo(new Date(lastMsgDate))}.` : ""}
                            </p>
                          </div>
                          {isOwner && project.status === "CANCELLED" ? (
                            <Button
                              size="sm"
                              onClick={handleRestoreProject}
                              disabled={restoring}
                              className="h-8 shrink-0 gap-1.5 rounded-full bg-[#1d4ed8] px-4 text-[12px] text-white"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Restore
                            </Button>
                          ) : isOwner ? (
                            <Link
                              href={`/team/${project.id}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#111113] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#1d4ed8]"
                            >
                              Post update
                            </Link>
                          ) : null}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Expectations & Commitment Tile */}
              {hasCommitment && commitment && (
                <section className="rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#1d4ed8]" />
                      <h2 className="text-[14px] font-semibold text-[#111113]">
                        Expectations &amp; commitment
                      </h2>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => openConfigureModal("commitment")}
                        className="text-[12px] font-medium text-[#1d4ed8] hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {commitment.hoursPerWeek && (
                      <div className="rounded-xl border border-[#e5e5e0] bg-white px-3.5 py-2.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Hours / week
                        </p>
                        <p className="mt-0.5 text-[13.5px] font-medium text-[#111113]">
                          {commitment.hoursPerWeek}
                        </p>
                      </div>
                    )}
                    {commitment.timezone && (
                      <div className="rounded-xl border border-[#e5e5e0] bg-white px-3.5 py-2.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Timezone
                        </p>
                        <p className="mt-0.5 text-[13.5px] font-medium text-[#111113]">
                          {commitment.timezone}
                        </p>
                      </div>
                    )}
                    {commitment.cadence && (
                      <div className="rounded-xl border border-[#e5e5e0] bg-white px-3.5 py-2.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Cadence
                        </p>
                        <p className="mt-0.5 text-[13.5px] font-medium text-[#111113]">
                          {commitment.cadence}
                        </p>
                      </div>
                    )}
                    {commitment.communication && (
                      <div className="rounded-xl border border-[#e5e5e0] bg-white px-3.5 py-2.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Communication
                        </p>
                        <p className="mt-0.5 text-[13.5px] font-medium text-[#111113]">
                          {commitment.communication}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Builder Fit Card (Visitors & Applicants Only) */}
              {!isOwner && project.requiredSkills.length > 0 && (
                <section className="space-y-3 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#1d4ed8]" />
                      <h2 className="text-[14px] font-semibold text-[#111113]">Your fit</h2>
                    </div>
                    {currentUser && normalizedUserSkills.size > 0 && (
                      <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1d4ed8] tabular">
                        {matchedSkills.length} of {project.requiredSkills.length} skills match
                      </span>
                    )}
                  </div>

                  {!currentUser ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#56565c]">
                      <p>Sign in and add skills to your profile to check your match with this team.</p>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full bg-white text-[12px]"
                      >
                        <Link href="/sign-in">Sign in</Link>
                      </Button>
                    </div>
                  ) : normalizedUserSkills.size === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#56565c]">
                      <p>Add your skills on your profile to see how well you match this project.</p>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full bg-white text-[12px]"
                      >
                        <Link href={`/profile/${currentUser.id}`}>Add skills</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e0]">
                        <div
                          className="h-full rounded-full bg-[#047857] transition-all"
                          style={{ width: `${fitPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {matchedSkills.map((skill) => (
                          <span
                            key={`match-${skill}`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2.5 py-0.5 text-[12px] font-medium text-[#047857]"
                          >
                            <Check className="h-3 w-3" />
                            {skill}
                          </span>
                        ))}
                        {missingSkills.map((skill) => (
                          <span
                            key={`miss-${skill}`}
                            className="rounded-full border border-[#e5e5e0] bg-[#f4f4f0] px-2.5 py-0.5 text-[12px] font-medium text-[#56565c]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {project.status === "COMPLETED" &&
                (safeGithubUrl || safeDemoUrl || safeGallery.length > 0) && (
                  <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-[#fafbfc] p-6">
                    <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#111113]">
                      <LayoutTemplate className="h-4 w-4 text-[#1d4ed8]" />
                      Project showcase
                    </h2>
                    <div className="flex flex-wrap gap-3">
                      {safeGithubUrl && (
                        <Button asChild variant="outline" size="sm" className="gap-2 bg-white">
                          <a href={safeGithubUrl} target="_blank" rel="noopener noreferrer">
                            <Code className="h-4 w-4" /> Source code
                          </a>
                        </Button>
                      )}
                      {safeDemoUrl && (
                        <Button asChild size="sm" className="gap-2 bg-[#1d4ed8] text-white">
                          <a href={safeDemoUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-4 w-4" /> Live demo
                          </a>
                        </Button>
                      )}
                    </div>
                    {safeGallery.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                        {safeGallery.map((img, idx) => (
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

              {/* Problem Statement — Clean Spotlight Tile */}
              <section
                id="section-problem"
                className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#bfdbfe] bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dbeafe] bg-[#eff6ff]/70 px-6 py-4">
                  <div className="inline-flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#1d4ed8] text-white">
                      <Target className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                        Why this project exists
                      </p>
                      <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                        Problem statement
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyBrief}
                      className="h-8 gap-1.5 rounded-full border-[#bfdbfe] bg-white px-3 text-[12px] text-[#1e3a8a] hover:bg-[#eff6ff]"
                    >
                      {copiedBrief ? (
                        <Check className="h-3.5 w-3.5 text-[#047857]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedBrief ? "Copied" : "Copy brief"}
                    </Button>
                    {canApply && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => (currentUser ? setApplyOpen(true) : router.push("/sign-in"))}
                        className="h-8 rounded-full bg-[#1d4ed8] px-3.5 text-[12px] text-white hover:bg-[#1e40af]"
                      >
                        Solve this
                      </Button>
                    )}
                  </div>
                </div>

                <div className="border-l-4 border-[#1d4ed8] px-6 py-5">
                  <div className="max-w-[70ch] space-y-2 text-[15px] leading-[1.72] text-[#1e293b] [&_a]:text-[#1d4ed8] [&_a]:underline [&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc">
                    <ReactMarkdown>{project.problemStatement}</ReactMarkdown>
                  </div>
                </div>
              </section>

              {/* About this project — Always Full Text */}
              <section
                id="section-about"
                className="scroll-mt-24 flex flex-col gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-6"
              >
                <div className="inline-flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f4f4f0] text-[#111113]">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                      Overview
                    </p>
                    <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                      About this project
                    </h2>
                  </div>
                </div>
                <div className="max-w-[70ch] space-y-2 text-[14.5px] leading-[1.72] text-[#475569] [&_a]:text-[#1d4ed8] [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc">
                  <ReactMarkdown>{project.description}</ReactMarkdown>
                </div>
              </section>

              {/* Skills Needed — Clean 1px Emerald Border */}
              {project.requiredSkills.length > 0 && (
                <section
                  id="section-skills"
                  className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#a7f3d0] bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d1fae5] bg-[#ecfdf5]/70 px-6 py-4">
                    <div className="inline-flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#047857] text-white">
                        <Wrench className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#047857]">
                          Stack &amp; expertise
                        </p>
                        <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                          Skills needed
                        </h2>
                      </div>
                    </div>
                    <span className="rounded-full border border-[#a7f3d0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#047857] tabular">
                      {project.requiredSkills.length}{" "}
                      {project.requiredSkills.length === 1 ? "skill" : "skills"}
                    </span>
                  </div>
                  <div className="space-y-3 border-l-4 border-[#10b981] px-6 py-5">
                    <div className="flex flex-wrap gap-2">
                      {project.requiredSkills.map((skill) => {
                        const matches = normalizedUserSkills.has(skill.toLowerCase());
                        return (
                          <Link
                            key={skill}
                            href={`/projects?search=${encodeURIComponent(skill)}`}
                            title={`Explore other projects needing ${skill}`}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[13px] font-medium transition-colors ${
                              matches
                                ? "border-[#047857] bg-[#047857] text-white hover:bg-[#065f46]"
                                : "border-[#a7f3d0] bg-[#ecfdf5]/60 text-[#065f46] hover:border-[#047857] hover:bg-[#d1fae5]"
                            }`}
                          >
                            {matches && <Check className="h-3.5 w-3.5" />}
                            {skill}
                          </Link>
                        );
                      })}
                    </div>
                    <p className="text-[12px] text-[#56565c]">
                      Click any skill to browse other open projects using it.
                    </p>
                  </div>
                </section>
              )}

              {/* Open Roles Tile */}
              {openRoles.length > 0 && (
                <section
                  id="section-roles"
                  className="scroll-mt-24 space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#eff6ff] text-[#1d4ed8]">
                        <ListChecks className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                          Open positions
                        </p>
                        <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                          Open roles
                        </h2>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] tabular">
                        {openRoles.length} {openRoles.length === 1 ? "role" : "roles"}
                      </span>
                      {isOwner && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openConfigureModal("roles")}
                          className="h-7 gap-1 rounded-full px-3 text-[11.5px]"
                        >
                          <Pencil className="h-3 w-3" /> Edit roles
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {openRoles.map((role) => {
                      const isRoleFull = role.filled >= role.count;
                      return (
                        <div
                          key={role.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4 transition-colors hover:border-[#1d4ed8]/35 hover:bg-white"
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="text-[14.5px] font-semibold text-[#111113]">
                                {role.title}
                              </h3>
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular ${
                                  isRoleFull
                                    ? "border-[#e5e5e0] bg-[#f4f4f0] text-[#64748b]"
                                    : "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
                                }`}
                              >
                                {role.filled} of {role.count} filled
                              </span>
                            </div>
                            {role.note && (
                              <p className="text-[12.5px] leading-relaxed text-[#56565c]">
                                {role.note}
                              </p>
                            )}
                            {role.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {role.skills.map((skill) => (
                                  <span
                                    key={`${role.id}-${skill}`}
                                    className="rounded-md border border-[#e5e5e0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          {canApply && !isRoleFull && (
                            <div className="pt-1">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => openApplyForRole(role.title)}
                                className="h-8 rounded-full bg-[#1d4ed8] px-4 text-[12px] text-white hover:bg-[#1e40af]"
                              >
                                Apply for role
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Screening Questions Preview */}
              {screeningQuestions.length > 0 && (
                <section className="space-y-3 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-4 w-4 text-[#1d4ed8]" />
                      <h2 className="text-[14px] font-semibold text-[#111113]">
                        Application screening questions
                      </h2>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => openConfigureModal("questions")}
                        className="text-[12px] font-medium text-[#1d4ed8] hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <p className="text-[12.5px] text-[#56565c]">
                    Applicants will be asked to answer these when applying:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {screeningQuestions.map((q, idx) => (
                      <span
                        key={`preview-sq-${idx}`}
                        className="inline-flex items-center gap-2 rounded-full border border-[#e5e5e0] bg-white px-3 py-1.5 text-[12.5px] text-[#111113]"
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#eff6ff] font-mono text-[10px] font-semibold text-[#1d4ed8]">
                          {idx + 1}
                        </span>
                        {q}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Links & Resources Tile (only shown when data exists) */}
              {hasAnyResources && (
                <section
                  id="section-resources"
                  className="scroll-mt-24 space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f4f4f0] text-[#111113]">
                        <Link2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Workspace links
                        </p>
                        <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                          Links &amp; resources
                        </h2>
                      </div>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => openConfigureModal("links")}
                        className="text-[12px] font-medium text-[#1d4ed8] hover:underline"
                      >
                        Manage
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {safeGithubUrl && (
                      <a
                        href={safeGithubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#111113]">
                            <Code className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                              GitHub Repository
                            </p>
                            <p className="truncate font-mono text-[10.5px] uppercase tracking-wider text-[#64748b]">
                              Repository
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#64748b] transition-colors group-hover:text-[#1d4ed8]" />
                      </a>
                    )}
                    {safeDemoUrl && (
                      <a
                        href={safeDemoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#1d4ed8]">
                            <Globe className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                              Live Demo
                            </p>
                            <p className="truncate font-mono text-[10.5px] uppercase tracking-wider text-[#64748b]">
                              Demo
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#64748b] transition-colors group-hover:text-[#1d4ed8]" />
                      </a>
                    )}
                    {safeResources.map((res) => {
                      const Icon = getResourceIcon(res.kind);
                      const kindLabel = RESOURCE_KIND_LABELS[res.kind || "OTHER"];
                      return (
                        <a
                          key={res.id}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5e5e0] bg-white text-[#111113]">
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                                {res.label}
                              </p>
                              <p className="truncate font-mono text-[10.5px] uppercase tracking-wider text-[#64748b]">
                                {kindLabel}
                              </p>
                            </div>
                          </div>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-[#64748b] transition-colors group-hover:text-[#1d4ed8]" />
                        </a>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Build Log / Progress Updates Timeline (only shown when data exists) */}
              {updates.length > 0 && (
                <section
                  id="section-updates"
                  className="scroll-mt-24 space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f4f4f0] text-[#111113]">
                        <Activity className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Build log
                        </p>
                        <h2 className="text-[16px] font-semibold leading-tight text-[#111113]">
                          Progress updates
                        </h2>
                      </div>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("manage")}
                        className="text-[12px] font-medium text-[#1d4ed8] hover:underline"
                      >
                        Manage
                      </button>
                    )}
                  </div>

                  <ol className="relative space-y-4 border-l border-[#e5e5e0] pl-5">
                    {updates.map((upd) => (
                      <li key={upd.id} className="relative">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1d4ed8]"
                        />
                        <div className="rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4">
                          <div className="min-w-0 space-y-0.5">
                            <h3 className="text-[14.5px] font-semibold text-[#111113]">
                              {upd.title}
                            </h3>
                            <p className="font-mono text-[11px] text-[#64748b]">
                              {upd.authorName} · {formatDate(upd.createdAt)} ·{" "}
                              {timeAgo(new Date(upd.createdAt))}
                            </p>
                          </div>
                          <p className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#334155]">
                            {upd.body}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Related Open Projects (Visitors & Applicants Only) */}
              {!isOwner && relatedProjects.length > 0 && (
                <section className="space-y-4 border-t border-[#efefe9] pt-7">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[16px] font-semibold text-[#111113]">
                      More open {project.domain} projects
                    </h2>
                    <Link
                      href={`/projects?domain=${encodeURIComponent(project.domain)}`}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1d4ed8] hover:underline"
                    >
                      Browse all
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {relatedProjects.map((rp) => (
                      <Link
                        key={rp.id}
                        href={`/projects/${rp.id}`}
                        className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-4 transition-colors hover:border-[#1d4ed8]/45 hover:bg-white"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full border border-[#e5e5e0] bg-white px-2 py-0.5 text-[10px] font-medium text-[#56565c]">
                              {rp.domain}
                            </span>
                            <span className="font-mono text-[11px] text-[#64748b] tabular">
                              max {rp.teamSizeMax}
                            </span>
                          </div>
                          <h3 className="line-clamp-1 text-[14px] font-semibold text-[#111113] group-hover:text-[#1d4ed8]">
                            {rp.title}
                          </h3>
                          <p className="line-clamp-2 text-[12px] leading-relaxed text-[#56565c]">
                            {rp.description}
                          </p>
                        </div>
                        <div className="space-y-2.5">
                          {rp.requiredSkills.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {rp.requiredSkills.slice(0, 3).map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-md bg-[#f4f4f0] px-1.5 py-0.5 text-[10px] font-medium text-[#3f3f46]"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 border-t border-[#efefe9] pt-2 text-[11px] text-[#56565c]">
                            <Avatar className="h-4 w-4 border border-[#e5e5e0]">
                              <AvatarImage src={rp.owner.avatar || ""} alt={rp.owner.name} />
                              <AvatarFallback className="text-[8px]">
                                {rp.owner.name[0]}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate">{rp.owner.name}</span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* APPLICATIONS TAB (OWNER) */}
          {isOwner && activeTab === "applications" && (
            <div className="space-y-4">
              {allApplications.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", "PENDING", "EXPIRED", "ACCEPTED", "REJECTED"] as const).map((statusKey) => {
                    const count =
                      statusKey === "ALL"
                        ? allApplications.length
                        : allApplications.filter((a) => a.status === statusKey).length;
                    const active = appFilter === statusKey;
                    return (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setAppFilter(statusKey)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                          active
                            ? "border-[#111113] bg-[#111113] text-white"
                            : "border-[#e5e5e0] bg-white text-[#56565c] hover:text-[#111113]"
                        }`}
                      >
                        <span>
                          {statusKey === "ALL"
                            ? "All"
                            : statusKey[0] + statusKey.slice(1).toLowerCase()}
                        </span>
                        <span className={`tabular ${active ? "text-white/75" : "text-[#94a3b8]"}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredApplications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d4d4ce] py-14 text-center">
                  <p className="text-[14px] text-[#56565c]">
                    {allApplications.length === 0
                      ? "No applications received yet."
                      : `No ${appFilter.toLowerCase()} requests right now.`}
                  </p>
                </div>
              ) : (
                filteredApplications.map((app) => (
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
                            {app.user?.githubUrl && isSafeHttpUrl(app.user.githubUrl) && (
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

                    {app.answers && app.answers.length > 0 && (
                      <div className="space-y-2.5 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                          Screening answers
                        </p>
                        {app.answers.map((entry, idx) => (
                          <div key={`${app.id}-ans-${idx}`} className="space-y-0.5 text-[13px]">
                            <p className="font-medium text-[#111113]">
                              {idx + 1}. {entry.question}
                            </p>
                            <p className="text-[#475569]">{entry.answer}</p>
                          </div>
                        ))}
                      </div>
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
                      {app.status === "EXPIRED" &&
                        project.status !== "CANCELLED" &&
                        project.status !== "SUSPENDED" &&
                        project.status !== "ON_HOLD" &&
                        project.status !== "COMPLETED" && (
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
                      {app.resumeUrl && isSafeMediaOrHttpUrl(app.resumeUrl, "resume") && (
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
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMsg(app.id);
                            }
                          }}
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
          {/* MANAGE TAB (OWNER) */}
          {isOwner && activeTab === "manage" && (
            <div className="space-y-5">
              {/* Project Status Controls */}
              <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#111113]">
                      Project status controls
                    </h2>
                    <p className="text-[12.5px] text-[#64748b]">
                      Pause, suspend, complete, archive, or reactivate this project anytime.
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                      STATUS_BADGE[project.status] || "bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]"
                    }`}
                  >
                    {project.status.replace("_", " ")}
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {(project.status === "ON_HOLD" ||
                    project.status === "SUSPENDED" ||
                    project.status === "CANCELLED") && (
                    <button
                      type="button"
                      disabled={restoring || updatingStatus !== null}
                      onClick={handleRestoreProject}
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-3.5 text-left transition-colors hover:border-[#1d4ed8] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#1d4ed8]">
                        {restoring ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RotateCcw className="h-4 w-4" />
                        )}
                        Reactivate / Open
                      </span>
                      <span className="text-[12px] leading-snug text-[#1e3a8a]/80">
                        Reopen recruiting and reset the 30-day activity clock.
                      </span>
                    </button>
                  )}

                  {project.status !== "ACTIVE" && (
                    <button
                      type="button"
                      disabled={updatingStatus !== null || restoring}
                      onClick={() => handleQuickStatusChange("ACTIVE")}
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5 text-left transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/60 disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#111113]">
                        {updatingStatus === "ACTIVE" ? (
                          <Loader2 className="h-4 w-4 animate-spin text-[#1d4ed8]" />
                        ) : (
                          <Hammer className="h-4 w-4 text-[#1d4ed8]" />
                        )}
                        Mark building
                      </span>
                      <span className="text-[12px] leading-snug text-[#64748b]">
                        Move from recruiting into active development.
                      </span>
                    </button>
                  )}

                  {project.status !== "ON_HOLD" && (
                    <button
                      type="button"
                      disabled={updatingStatus !== null || restoring}
                      onClick={() =>
                        handleQuickStatusChange(
                          "ON_HOLD",
                          "Put this project on hold? Recruiting will pause until you reactivate it."
                        )
                      }
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5 text-left transition-colors hover:border-[#fde68a] hover:bg-[#fffbeb] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#92400e]">
                        {updatingStatus === "ON_HOLD" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <PauseCircle className="h-4 w-4" />
                        )}
                        Put on hold
                      </span>
                      <span className="text-[12px] leading-snug text-[#64748b]">
                        Temporarily pause recruiting without archiving.
                      </span>
                    </button>
                  )}

                  {project.status !== "SUSPENDED" && (
                    <button
                      type="button"
                      disabled={updatingStatus !== null || restoring}
                      onClick={() =>
                        handleQuickStatusChange(
                          "SUSPENDED",
                          "Suspend this project? It will be marked as suspended until reactivated."
                        )
                      }
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5 text-left transition-colors hover:border-[#fecdd3] hover:bg-[#fff1f2] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#be123c]">
                        {updatingStatus === "SUSPENDED" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Ban className="h-4 w-4" />
                        )}
                        Suspend
                      </span>
                      <span className="text-[12px] leading-snug text-[#64748b]">
                        Halt activity and flag this project as suspended.
                      </span>
                    </button>
                  )}

                  {project.status !== "COMPLETED" && (
                    <button
                      type="button"
                      disabled={updatingStatus !== null || restoring}
                      onClick={() =>
                        handleQuickStatusChange(
                          "COMPLETED",
                          "Mark this project as completed? Team members will receive completion points."
                        )
                      }
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5 text-left transition-colors hover:border-[#a7f3d0] hover:bg-[#ecfdf5] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#047857]">
                        {updatingStatus === "COMPLETED" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        Mark completed
                      </span>
                      <span className="text-[12px] leading-snug text-[#64748b]">
                        Ship the project and award team completion points.
                      </span>
                    </button>
                  )}

                  {project.status !== "CANCELLED" && (
                    <button
                      type="button"
                      disabled={updatingStatus !== null || restoring}
                      onClick={() =>
                        handleQuickStatusChange(
                          "CANCELLED",
                          "Archive this project? It will be hidden from open listings until reactivated."
                        )
                      }
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5 text-left transition-colors hover:border-[#fecaca] hover:bg-[#fef2f2] disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#991b1b]">
                        {updatingStatus === "CANCELLED" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Archive className="h-4 w-4" />
                        )}
                        Archive
                      </span>
                      <span className="text-[12px] leading-snug text-[#64748b]">
                        Hide from open listings while keeping data safe.
                      </span>
                    </button>
                  )}
                </div>
              </section>

              {/* Optional Sections Editor */}
              <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#111113]">
                      Optional sections editor
                    </h2>
                    <p className="text-[12.5px] text-[#64748b]">
                      Configure roles, commitment expectations, workspace links, and screening questions.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openConfigureModal("roles")}
                    className="h-9 gap-1.5 rounded-full border-[#e5e5e0] bg-[#fafaf8] px-4 text-[12.5px] font-medium text-[#111113] hover:border-[#1d4ed8]/45 hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Configure details
                  </Button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => openConfigureModal("roles")}
                    className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3 text-left transition-colors hover:border-[#bfdbfe] hover:bg-white"
                  >
                    <span className="text-[12.5px] font-semibold text-[#111113]">Open roles</span>
                    <span className="font-mono text-[11px] text-[#64748b] tabular">
                      {openRoles.length} configured
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfigureModal("commitment")}
                    className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3 text-left transition-colors hover:border-[#bfdbfe] hover:bg-white"
                  >
                    <span className="text-[12.5px] font-semibold text-[#111113]">Commitment</span>
                    <span className="font-mono text-[11px] text-[#64748b]">
                      {hasCommitment ? "Set" : "Not set"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfigureModal("links")}
                    className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3 text-left transition-colors hover:border-[#bfdbfe] hover:bg-white"
                  >
                    <span className="text-[12.5px] font-semibold text-[#111113]">Links</span>
                    <span className="font-mono text-[11px] text-[#64748b] tabular">
                      {(safeGithubUrl ? 1 : 0) + (safeDemoUrl ? 1 : 0) + safeResources.length} added
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfigureModal("questions")}
                    className="flex flex-col items-start gap-1 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3 text-left transition-colors hover:border-[#bfdbfe] hover:bg-white"
                  >
                    <span className="text-[12.5px] font-semibold text-[#111113]">Screening</span>
                    <span className="font-mono text-[11px] text-[#64748b] tabular">
                      {screeningQuestions.length} / 3 questions
                    </span>
                  </button>
                </div>
              </section>

              {/* Links & Resources Quick Preview & Edit */}
              <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link2 className="h-4 w-4 text-[#1d4ed8]" />
                    <h2 className="text-[15px] font-semibold text-[#111113]">
                      Links &amp; resources
                    </h2>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openConfigureModal("links")}
                    className="h-8 gap-1.5 rounded-full px-3.5 text-[12px]"
                  >
                    <Pencil className="h-3 w-3" />
                    {hasAnyResources ? "Edit links" : "Add links"}
                  </Button>
                </div>

                {hasAnyResources ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {safeGithubUrl && (
                      <a
                        href={safeGithubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-3.5 py-2.5 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Code className="h-4 w-4 shrink-0 text-[#111113]" />
                          <span className="truncate text-[13px] font-medium text-[#111113] group-hover:text-[#1d4ed8]">
                            GitHub Repository
                          </span>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#64748b] group-hover:text-[#1d4ed8]" />
                      </a>
                    )}
                    {safeDemoUrl && (
                      <a
                        href={safeDemoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-3.5 py-2.5 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Globe className="h-4 w-4 shrink-0 text-[#1d4ed8]" />
                          <span className="truncate text-[13px] font-medium text-[#111113] group-hover:text-[#1d4ed8]">
                            Live Demo
                          </span>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#64748b] group-hover:text-[#1d4ed8]" />
                      </a>
                    )}
                    {safeResources.map((res) => {
                      const Icon = getResourceIcon(res.kind);
                      return (
                        <a
                          key={`manage-${res.id}`}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-3.5 py-2.5 transition-colors hover:border-[#bfdbfe] hover:bg-[#eff6ff]/40"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0 text-[#111113]" />
                            <span className="truncate text-[13px] font-medium text-[#111113] group-hover:text-[#1d4ed8]">
                              {res.label}
                            </span>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#64748b] group-hover:text-[#1d4ed8]" />
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-4 py-4 text-[13px] text-[#64748b]">
                    No workspace links yet. Add your repository, Figma, docs, or live preview so applicants can explore before joining.
                  </p>
                )}
              </section>

              {/* Progress Updates / Build Log Panel */}
              <section className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#1d4ed8]" />
                    <h2 className="text-[15px] font-semibold text-[#111113]">
                      Progress updates / build log
                    </h2>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setUpdateModalOpen(true)}
                    className="h-8 gap-1.5 rounded-full bg-[#111113] px-3.5 text-[12px] text-white hover:bg-[#1d4ed8]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Post update
                  </Button>
                </div>

                {updates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-4 py-5 text-center text-[13px] text-[#64748b]">
                    No progress updates yet. Posting an update resets your 30-day inactivity clock and appears on Overview.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {updates.map((upd) => (
                      <div
                        key={`manage-upd-${upd.id}`}
                        className="rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <h3 className="text-[14px] font-semibold text-[#111113]">
                              {upd.title}
                            </h3>
                            <p className="font-mono text-[11px] text-[#64748b]">
                              {upd.authorName} · {formatDate(upd.createdAt)} ·{" "}
                              {timeAgo(new Date(upd.createdAt))}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="Delete update"
                            disabled={deletingUpdateId === upd.id}
                            onClick={() => handleDeleteUpdate(upd.id)}
                            className="h-7 w-7 shrink-0 rounded-full p-0 text-[#64748b] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                          >
                            {deletingUpdateId === upd.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[#334155]">
                          {upd.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Private Invite Pass (if private) */}
              {project.inviteCode && (
                <section className="space-y-3 rounded-2xl border border-[#e5e5e0] bg-[#0f172a] p-5 text-white">
                  <div className="flex items-center justify-between text-[12px] text-[#cbd5e1]">
                    <span className="font-semibold text-white">Private invite pass</span>
                    <span>
                      {openSeats > 0
                        ? `${openSeats} seat${openSeats === 1 ? "" : "s"} left`
                        : "Full"}
                    </span>
                  </div>
                  <p className="break-all rounded-lg bg-white/10 px-3 py-2 font-mono text-[11px] text-[#dbeafe]">
                    /invite/{project.inviteCode}
                  </p>
                  <Button
                    size="sm"
                    onClick={copyInviteUrl}
                    className="gap-1.5 rounded-full bg-[#2563eb] px-4 text-white hover:bg-[#3b82f6]"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? "Copied link" : "Copy invite link"}
                  </Button>
                </section>
              )}

              {/* Project Settings Link */}
              <Link
                href={`/projects/${project.id}/settings`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-[#e5e5e0] bg-white p-5 transition-colors hover:border-[#cbd5e1] hover:bg-[#fafaf8]"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e5e5e0] bg-[#fafaf8] text-[#111113]">
                    <Settings className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[#111113]">
                      Project settings
                    </h2>
                    <p className="text-[12.5px] text-[#64748b]">
                      Edit title, full description, problem statement, deadline, privacy, GitHub webhook, or delete.
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#64748b]" />
              </Link>
            </div>
          )}
        </div>

        {/* Sticky Right Sidebar — Calm 3 Cards Max */}
        <aside className="space-y-4 lg:sticky lg:top-[90px] lg:self-start">
          {/* 1. Team Capacity & Roster */}
          <div className="space-y-4 rounded-2xl border border-[#e5e5e0] bg-white p-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[14px]">
                <h2 className="font-semibold text-[#111113]">Team</h2>
                <span className="font-medium text-[#56565c] tabular">
                  {project.team.length}/{project.teamSizeMax}
                  {openSeats > 0 ? ` · ${openSeats} open` : ""}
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
                  className="-mx-1.5 flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#f8fafc]"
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
                      {m.role === "admin" && m.user.id === project.owner.id ? "Owner" : "Member"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* 2. Share This Project */}
          {!project.isPrivate && (
            <div id="section-share" className="scroll-mt-24">
              <ShareProjectBar
                compact
                projectId={project.id}
                title={project.title}
                problemStatement={project.problemStatement}
                domain={project.domain}
                builderName={project.owner.name}
                openSeats={openSeats}
                teamSizeMax={project.teamSizeMax}
                skills={project.requiredSkills}
              />
            </div>
          )}

          {/* 3. Admin Shortcut (Owner Only) */}
          {isOwner && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3">
              <button
                type="button"
                onClick={() => setActiveTab("manage")}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#111113] transition-colors hover:text-[#1d4ed8]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#1d4ed8]" />
                {activeTab === "manage" ? "Managing project" : "Manage project"}
              </button>
              <Link
                href={`/projects/${project.id}/settings`}
                className="inline-flex items-center gap-1 rounded-full border border-[#e5e5e0] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#56565c] transition-colors hover:border-[#cbd5e1] hover:text-[#111113]"
              >
                <Settings className="h-3 w-3" />
                Settings
              </Link>
            </div>
          )}
        </aside>
      </div>

      {/* Post Progress Update Modal */}
      <Dialog open={updateModalOpen} onOpenChange={setUpdateModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#1d4ed8]" />
              Post build log update
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="update-title">Title</Label>
              <Input
                id="update-title"
                placeholder="e.g. Shipped auth flow & API skeleton"
                maxLength={120}
                value={updateTitle}
                onChange={(e) => setUpdateTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="update-body">Details</Label>
              <Textarea
                id="update-body"
                rows={4}
                maxLength={2000}
                placeholder="Share what changed, milestones hit, or what you're tackling next..."
                value={updateBody}
                onChange={(e) => setUpdateBody(e.target.value)}
              />
            </div>
            <p className="text-[12px] text-[#64748b]">
              Posting an update resets your 30-day inactivity clock.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setUpdateModalOpen(false)}
                disabled={postingUpdate}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handlePostUpdate}
                disabled={postingUpdate}
                className="bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
              >
                {postingUpdate ? "Posting..." : "Publish update"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Owner Configure Details Modal */}
      <Dialog open={configureOpen} onOpenChange={setConfigureOpen}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#1d4ed8]" />
              Configure project details
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-1">
            <div className="flex flex-wrap gap-1 border-b border-[#e5e5e0] pb-2">
              {(
                [
                  { id: "roles", label: "Open Roles" },
                  { id: "commitment", label: "Commitment" },
                  { id: "links", label: "Links & Resources" },
                  { id: "questions", label: "Screening" },
                ] as const
              ).map((tab) => {
                const active = configureTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConfigureTab(tab.id)}
                    className={`rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                      active
                        ? "bg-[#111113] text-white"
                        : "bg-[#f4f4f0] text-[#56565c] hover:text-[#111113]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {configureTab === "roles" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[12.5px] text-[#56565c]">
                    List specific roles you&apos;re recruiting for (up to 10).
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draftRoles.length >= 10}
                    onClick={() =>
                      setDraftRoles((prev) => [
                        ...prev,
                        { title: "", count: 1, filled: 0, skillsText: "", note: "" },
                      ])
                    }
                    className="h-8 gap-1 rounded-full text-[12px]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add role
                  </Button>
                </div>

                {draftRoles.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] p-6 text-center text-[13px] text-[#64748b]">
                    No open roles added yet. Click &ldquo;Add role&rdquo; to create one.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {draftRoles.map((role, idx) => (
                      <div
                        key={`draft-role-${idx}`}
                        className="space-y-2.5 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                            Role #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftRoles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="inline-flex items-center gap-1 text-[11.5px] text-[#b91c1c] hover:underline"
                          >
                            <Trash2 className="h-3 w-3" /> Remove
                          </button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-[1fr_90px_90px]">
                          <Input
                            placeholder="Title (e.g. Frontend Engineer)"
                            value={role.title}
                            onChange={(e) => {
                              const next = [...draftRoles];
                              next[idx] = { ...role, title: e.target.value };
                              setDraftRoles(next);
                            }}
                            className="bg-white text-[13px]"
                          />
                          <Input
                            type="number"
                            min={1}
                            max={50}
                            placeholder="Needed"
                            value={role.count}
                            onChange={(e) => {
                              const count = Math.max(1, Number(e.target.value) || 1);
                              const next = [...draftRoles];
                              next[idx] = {
                                ...role,
                                count,
                                filled: Math.min(role.filled, count),
                              };
                              setDraftRoles(next);
                            }}
                            className="bg-white text-[13px]"
                          />
                          <Input
                            type="number"
                            min={0}
                            max={role.count}
                            placeholder="Filled"
                            value={role.filled}
                            onChange={(e) => {
                              const filled = Math.max(
                                0,
                                Math.min(Number(e.target.value) || 0, role.count)
                              );
                              const next = [...draftRoles];
                              next[idx] = { ...role, filled };
                              setDraftRoles(next);
                            }}
                            className="bg-white text-[13px]"
                          />
                        </div>
                        <Input
                          placeholder="Skills (comma-separated, e.g. React, TypeScript)"
                          value={role.skillsText}
                          onChange={(e) => {
                            const next = [...draftRoles];
                            next[idx] = { ...role, skillsText: e.target.value };
                            setDraftRoles(next);
                          }}
                          className="bg-white text-[13px]"
                        />
                        <Input
                          placeholder="Optional note (e.g. Focus on dashboard UX)"
                          value={role.note}
                          onChange={(e) => {
                            const next = [...draftRoles];
                            next[idx] = { ...role, note: e.target.value };
                            setDraftRoles(next);
                          }}
                          className="bg-white text-[13px]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {configureTab === "commitment" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-hours">Hours / week</Label>
                  <Input
                    id="cfg-hours"
                    placeholder="e.g. 6–10 hrs/wk"
                    value={draftHours}
                    onChange={(e) => setDraftHours(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-tz">Timezone</Label>
                  <Input
                    id="cfg-tz"
                    placeholder="e.g. Async / IST ±3h"
                    value={draftTimezone}
                    onChange={(e) => setDraftTimezone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-cadence">Cadence</Label>
                  <Input
                    id="cfg-cadence"
                    placeholder="e.g. Weekly Sunday sync"
                    value={draftCadence}
                    onChange={(e) => setDraftCadence(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-comms">Communication</Label>
                  <Input
                    id="cfg-comms"
                    placeholder="e.g. Discord + GitHub Issues"
                    value={draftCommunication}
                    onChange={(e) => setDraftCommunication(e.target.value)}
                  />
                </div>
              </div>
            )}

            {configureTab === "links" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cfg-gh">GitHub URL</Label>
                    <Input
                      id="cfg-gh"
                      placeholder="https://github.com/org/repo"
                      value={draftGithubUrl}
                      onChange={(e) => setDraftGithubUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cfg-demo">Live Demo URL</Label>
                    <Input
                      id="cfg-demo"
                      placeholder="https://demo.example.com"
                      value={draftDemoUrl}
                      onChange={(e) => setDraftDemoUrl(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-[#efefe9] pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12.5px] font-medium text-[#111113]">
                      Custom resources (up to 8)
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={draftResources.length >= 8}
                      onClick={() =>
                        setDraftResources((prev) => [
                          ...prev,
                          { label: "", url: "", kind: "OTHER" },
                        ])
                      }
                      className="h-8 gap-1 rounded-full text-[12px]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add link
                    </Button>
                  </div>

                  {draftResources.map((resItem, idx) => (
                    <div
                      key={`draft-res-${idx}`}
                      className="grid items-center gap-2 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-2.5 sm:grid-cols-[120px_140px_1fr_auto]"
                    >
                      <select
                        value={resItem.kind}
                        onChange={(e) => {
                          const next = [...draftResources];
                          next[idx] = {
                            ...resItem,
                            kind: e.target.value as ProjectResourceKind,
                          };
                          setDraftResources(next);
                        }}
                        className="h-9 rounded-md border border-[#e5e5e0] bg-white px-2 text-[12.5px] text-[#111113]"
                      >
                        <option value="REPO">Repository</option>
                        <option value="FIGMA">Figma</option>
                        <option value="DOCS">Docs</option>
                        <option value="DEMO">Demo</option>
                        <option value="OTHER">Other</option>
                      </select>
                      <Input
                        placeholder="Label"
                        value={resItem.label}
                        onChange={(e) => {
                          const next = [...draftResources];
                          next[idx] = { ...resItem, label: e.target.value };
                          setDraftResources(next);
                        }}
                        className="h-9 bg-white text-[13px]"
                      />
                      <Input
                        placeholder="https://..."
                        value={resItem.url}
                        onChange={(e) => {
                          const next = [...draftResources];
                          next[idx] = { ...resItem, url: e.target.value };
                          setDraftResources(next);
                        }}
                        className="h-9 bg-white text-[13px]"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Remove resource"
                        onClick={() =>
                          setDraftResources((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="h-8 w-8 p-0 text-[#64748b] hover:text-[#b91c1c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {configureTab === "questions" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[12.5px] text-[#56565c]">
                    Ask applicants up to 3 quick screening questions.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={draftQuestions.length >= 3}
                    onClick={() => setDraftQuestions((prev) => [...prev, ""])}
                    className="h-8 gap-1 rounded-full text-[12px]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add question
                  </Button>
                </div>

                {draftQuestions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] p-6 text-center text-[13px] text-[#64748b]">
                    No screening questions added yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {draftQuestions.map((question, idx) => (
                      <div key={`draft-q-${idx}`} className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#eff6ff] font-mono text-[11px] font-semibold text-[#1d4ed8]">
                          {idx + 1}
                        </span>
                        <Input
                          placeholder="e.g. Link something similar you built"
                          maxLength={200}
                          value={question}
                          onChange={(e) => {
                            const next = [...draftQuestions];
                            next[idx] = e.target.value;
                            setDraftQuestions(next);
                          }}
                          className="text-[13px]"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Remove question"
                          onClick={() =>
                            setDraftQuestions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-8 w-8 p-0 text-[#64748b] hover:text-[#b91c1c]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#efefe9] pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfigureOpen(false)}
                disabled={savingExtras}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveExtras}
                disabled={savingExtras}
                className="bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
              >
                {savingExtras ? "Saving..." : "Save details"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
