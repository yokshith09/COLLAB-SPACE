"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FolderGit2,
  Link2,
  Lock,
  LogOut,
  MapPin,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Trophy,
  Unlink,
  Users,
} from "lucide-react";
import type { CommunityEventFormat, CommunityMemberRole } from "@/lib/models";
import type { IProjectHackathon, ProjectType } from "@/lib/models/Project";
import {
  createCommunityEvent,
  joinCommunity,
  leaveCommunity,
  linkProjectToCommunity,
  removeCommunityMember,
  rotateCommunityInviteCode,
  toggleEventRsvp,
  unlinkProjectFromCommunity,
  updateCommunityMemberRole,
  updatePinnedAnnouncement,
} from "@/actions/community";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";

export interface CommunityHubAnnouncement {
  title: string;
  body: string;
  authorName: string;
  updatedAt: string;
}

export interface CommunityHubCommunity {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  domain: string;
  location: string;
  tags: string[];
  rules: string[];
  isPrivate: boolean;
  inviteCode?: string;
  pinnedAnnouncement?: CommunityHubAnnouncement | null;
  createdAt: string;
  creator: {
    id: string;
    name: string;
    avatar: string;
  };
}

export interface CommunityHubEvent {
  id: string;
  title: string;
  description: string;
  format: CommunityEventFormat;
  location: string;
  startsAt: string;
  endsAt?: string | null;
  maxAttendees?: number | null;
  attendeeCount: number;
  isGoing: boolean;
  host: {
    id: string;
    name: string;
    avatar: string;
  };
}

export interface CommunityHubBuild {
  id: string;
  title: string;
  description: string;
  domain: string;
  status: string;
  requiredSkills: string[];
  projectType?: ProjectType;
  hackathon?: IProjectHackathon;
  owner: {
    id: string;
    name: string;
    avatar: string;
  };
}

export interface CommunityHubMember {
  userId: string;
  name: string;
  avatar: string;
  bio: string;
  skills: string[];
  role: CommunityMemberRole;
  joinedAt: string;
  isCreator: boolean;
}

export interface LinkableProjectOption {
  id: string;
  title: string;
  domain: string;
  status: string;
}

interface CommunityHubProps {
  community: CommunityHubCommunity;
  viewer: {
    id: string | null;
    isAuthenticated: boolean;
    role: CommunityMemberRole | null;
    isCreator: boolean;
    validInviteCode?: string;
  };
  events: CommunityHubEvent[];
  builds: CommunityHubBuild[];
  members: CommunityHubMember[];
  memberCount: number;
  linkableProjects: LinkableProjectOption[];
  isPrivatePreviewOnly: boolean;
  serverNowMs: number;
}

type HubTab = "events" | "builds" | "members" | "about";

const FORMAT_META: Record<
  CommunityEventFormat,
  { label: string; className: string }
> = {
  HACKATHON: {
    label: "Hackathon",
    className: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  },
  BUILD_NIGHT: {
    label: "Build night",
    className: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  },
  WORKSHOP: {
    label: "Workshop",
    className: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
  },
  DEMO_DAY: {
    label: "Demo day",
    className: "border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9]",
  },
  MEETUP: {
    label: "Meetup",
    className: "border-[#e5e5e0] bg-[#f4f4f0] text-[#334155]",
  },
};

const ROLE_META: Record<
  CommunityMemberRole,
  { label: string; className: string }
> = {
  ADMIN: {
    label: "Admin",
    className: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  },
  MODERATOR: {
    label: "Moderator",
    className: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  },
  MEMBER: {
    label: "Member",
    className: "border-[#e5e5e0] bg-[#f4f4f0] text-[#56565c]",
  },
};

const PROJECT_STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  FULL: "Full",
  ACTIVE: "Building",
  COMPLETED: "Shipped",
  CANCELLED: "Archived",
};

function formatEventSchedule(startsAtIso: string, endsAtIso?: string | null): string {
  const start = new Date(startsAtIso);
  if (Number.isNaN(start.getTime())) {
    return "Date TBD";
  }
  const datePart = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(start);
  const startTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(start);

  if (!endsAtIso) {
    return `${datePart} · ${startTime}`;
  }

  const end = new Date(endsAtIso);
  if (Number.isNaN(end.getTime())) {
    return `${datePart} · ${startTime}`;
  }
  const sameDay = start.toDateString() === end.toDateString();
  const endTime = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(end);

  if (sameDay) {
    return `${datePart} · ${startTime}–${endTime}`;
  }
  const endDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(end);
  return `${datePart} ${startTime} → ${endDate} ${endTime}`;
}

function formatAnnouncementTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function CommunityHub({
  community,
  viewer,
  events: initialEvents,
  builds: initialBuilds,
  members: initialMembers,
  memberCount,
  linkableProjects,
  isPrivatePreviewOnly,
  serverNowMs,
}: CommunityHubProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<HubTab>("events");
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inviteCodeOverride, setInviteCodeOverride] = useState<string | undefined>(undefined);
  const [rotatingInvite, setRotatingInvite] = useState(false);

  const [rsvpOverrides, setRsvpOverrides] = useState<
    Record<string, { isGoing: boolean; attendeeCount: number }>
  >({});
  const [rsvpPendingId, setRsvpPendingId] = useState<string | null>(null);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventFormat, setEventFormat] = useState<CommunityEventFormat>("BUILD_NIGHT");
  const [eventLocation, setEventLocation] = useState("");
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventEndsAt, setEventEndsAt] = useState("");
  const [eventMaxAttendees, setEventMaxAttendees] = useState("");

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkingProjectId, setLinkingProjectId] = useState<string | null>(null);
  const [unlinkingProjectId, setUnlinkingProjectId] = useState<string | null>(null);

  const [memberSearch, setMemberSearch] = useState("");
  const [roleOverrides, setRoleOverrides] = useState<Record<string, CommunityMemberRole>>({});
  const [removedMemberIds, setRemovedMemberIds] = useState<string[]>([]);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);

  const [announcementOverride, setAnnouncementOverride] = useState<
    CommunityHubAnnouncement | null | undefined
  >(undefined);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [unpinningAnnouncement, setUnpinningAnnouncement] = useState(false);

  const eventsState = useMemo(
    () =>
      initialEvents.map((ev) => {
        const override = rsvpOverrides[ev.id];
        return override ? { ...ev, ...override } : ev;
      }),
    [initialEvents, rsvpOverrides]
  );

  const membersState = useMemo(
    () =>
      initialMembers
        .filter((m) => !removedMemberIds.includes(m.userId))
        .map((m) => {
          const overrideRole = roleOverrides[m.userId];
          return overrideRole ? { ...m, role: overrideRole } : m;
        }),
    [initialMembers, removedMemberIds, roleOverrides]
  );

  const isMember = Boolean(viewer.role);
  const isAdmin = viewer.role === "ADMIN";
  const isModOrAdmin = viewer.role === "ADMIN" || viewer.role === "MODERATOR";
  const canManageAnnouncement = isModOrAdmin || viewer.isCreator;
  const activeInviteCode = inviteCodeOverride ?? community.inviteCode;
  const displayedMemberCount = isPrivatePreviewOnly ? memberCount : membersState.length;

  const activeAnnouncement =
    announcementOverride !== undefined
      ? announcementOverride
      : (community.pinnedAnnouncement ?? null);

  const { upcomingEvents, pastEvents } = useMemo(() => {
    const upcoming: CommunityHubEvent[] = [];
    const past: CommunityHubEvent[] = [];
    for (const ev of eventsState) {
      const compareMs = ev.endsAt ? new Date(ev.endsAt).getTime() : new Date(ev.startsAt).getTime();
      if (compareMs >= serverNowMs) {
        upcoming.push(ev);
      } else {
        past.push(ev);
      }
    }
    upcoming.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
    past.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
    return { upcomingEvents: upcoming, pastEvents: past };
  }, [eventsState, serverNowMs]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return membersState;
    return membersState.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.skills.some((s) => s.toLowerCase().includes(q))
    );
  }, [memberSearch, membersState]);

  async function handleJoin() {
    if (!viewer.isAuthenticated) {
      const target = viewer.validInviteCode
        ? `/communities/${community.slug}?invite=${encodeURIComponent(viewer.validInviteCode)}`
        : `/communities/${community.slug}`;
      router.push(`/sign-in?callbackUrl=${encodeURIComponent(target)}`);
      return;
    }

    setJoining(true);
    try {
      const result = await joinCommunity(community.id, viewer.validInviteCode);
      if (result.error) {
        toast({
          title: "Could not join",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: result.alreadyMember ? "You are already a member" : `Joined ${community.name}`,
      });
      router.refresh();
    } catch {
      toast({
        title: "Could not join",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setJoining(false);
    }
  }

  async function handleLeave() {
    setLeaving(true);
    try {
      const result = await leaveCommunity(community.id);
      if (result.error) {
        toast({
          title: "Cannot leave community",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({ title: `Left ${community.name}` });
      if (community.isPrivate) {
        router.push("/communities");
      } else {
        router.refresh();
      }
    } catch {
      toast({
        title: "Cannot leave community",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLeaving(false);
    }
  }

  async function handleCopyInvite() {
    if (!activeInviteCode) return;
    const url = `${window.location.origin}/communities/${community.slug}?invite=${encodeURIComponent(activeInviteCode)}`;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      toast({ title: "Invite link copied" });
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: url,
        variant: "destructive",
      });
    }
  }

  async function handleRotateInvite() {
    setRotatingInvite(true);
    try {
      const result = await rotateCommunityInviteCode(community.id);
      if (result.error || !result.inviteCode) {
        toast({
          title: "Could not rotate invite link",
          description: result.error ?? "Please try again.",
          variant: "destructive",
        });
        return;
      }
      setInviteCodeOverride(result.inviteCode);
      setCopiedInvite(false);
      toast({
        title: "Invite link rotated",
        description: "Previous invite links are no longer valid.",
      });
      router.refresh();
    } catch {
      toast({
        title: "Could not rotate invite link",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setRotatingInvite(false);
    }
  }

  async function handleCreateEvent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsedStart = new Date(eventStartsAt);
    if (!eventStartsAt || Number.isNaN(parsedStart.getTime())) {
      toast({
        title: "Invalid start time",
        description: "Please pick a valid start date and time.",
        variant: "destructive",
      });
      return;
    }

    let endsAtIso: string | null = null;
    if (eventEndsAt) {
      const parsedEnd = new Date(eventEndsAt);
      if (Number.isNaN(parsedEnd.getTime())) {
        toast({
          title: "Invalid end time",
          description: "Please pick a valid end date and time.",
          variant: "destructive",
        });
        return;
      }
      if (parsedEnd.getTime() <= parsedStart.getTime()) {
        toast({
          title: "Invalid schedule",
          description: "End time must be after start time.",
          variant: "destructive",
        });
        return;
      }
      endsAtIso = parsedEnd.toISOString();
    }

    setCreatingEvent(true);
    try {
      const result = await createCommunityEvent(community.id, {
        title: eventTitle.trim(),
        description: eventDescription.trim(),
        format: eventFormat,
        location: eventLocation.trim(),
        startsAt: parsedStart.toISOString(),
        endsAt: endsAtIso,
        maxAttendees: eventMaxAttendees ? Number(eventMaxAttendees) : null,
      });

      if (result.error) {
        toast({
          title: "Could not host event",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Event published" });
      setEventModalOpen(false);
      setEventTitle("");
      setEventDescription("");
      setEventFormat("BUILD_NIGHT");
      setEventLocation("");
      setEventStartsAt("");
      setEventEndsAt("");
      setEventMaxAttendees("");
      router.refresh();
    } catch {
      toast({
        title: "Could not host event",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setCreatingEvent(false);
    }
  }

  async function handleToggleRsvp(eventId: string) {
    if (!viewer.isAuthenticated) {
      router.push(`/sign-in?callbackUrl=${encodeURIComponent(`/communities/${community.slug}`)}`);
      return;
    }
    if (!isMember) {
      toast({
        title: "Members only",
        description: "Join the community first to RSVP for events.",
      });
      return;
    }

    setRsvpPendingId(eventId);
    try {
      const result = await toggleEventRsvp(eventId);
      if (result.error) {
        toast({
          title: "RSVP failed",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      if (typeof result.going === "boolean" && typeof result.attendeeCount === "number") {
        setRsvpOverrides((prev) => ({
          ...prev,
          [eventId]: {
            isGoing: result.going as boolean,
            attendeeCount: result.attendeeCount as number,
          },
        }));
        toast({
          title: result.going ? "You're going!" : "RSVP cancelled",
        });
      }
    } catch {
      toast({
        title: "RSVP failed",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setRsvpPendingId(null);
    }
  }

  async function handleLinkProject(projectId: string) {
    setLinkingProjectId(projectId);
    try {
      const result = await linkProjectToCommunity(community.id, projectId);
      if (result.error) {
        toast({
          title: "Could not link project",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Project linked to community" });
      setLinkModalOpen(false);
      router.refresh();
    } catch {
      toast({
        title: "Could not link project",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLinkingProjectId(null);
    }
  }

  async function handleUnlinkProject(projectId: string) {
    setUnlinkingProjectId(projectId);
    try {
      const result = await unlinkProjectFromCommunity(community.id, projectId);
      if (result.error) {
        toast({
          title: "Could not unlink project",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Project unlinked" });
      router.refresh();
    } catch {
      toast({
        title: "Could not unlink project",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setUnlinkingProjectId(null);
    }
  }

  async function handleRoleChange(targetUserId: string, nextRole: CommunityMemberRole) {
    setMemberActionId(targetUserId);
    try {
      const result = await updateCommunityMemberRole(community.id, targetUserId, nextRole);
      if (result.error) {
        toast({
          title: "Could not update role",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      setRoleOverrides((prev) => ({ ...prev, [targetUserId]: nextRole }));
      toast({ title: "Role updated" });
      router.refresh();
    } catch {
      toast({
        title: "Could not update role",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setMemberActionId(null);
    }
  }

  async function handleRemoveMember(targetUserId: string, targetName: string) {
    setMemberActionId(targetUserId);
    try {
      const result = await removeCommunityMember(community.id, targetUserId);
      if (result.error) {
        toast({
          title: "Could not remove member",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      setRemovedMemberIds((prev) =>
        prev.includes(targetUserId) ? prev : [...prev, targetUserId]
      );
      toast({ title: `Removed ${targetName}` });
      router.refresh();
    } catch {
      toast({
        title: "Could not remove member",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setMemberActionId(null);
    }
  }

  function openAnnouncementModal() {
    setAnnouncementTitle(activeAnnouncement?.title ?? "");
    setAnnouncementBody(activeAnnouncement?.body ?? "");
    setAnnouncementModalOpen(true);
  }

  async function handleSaveAnnouncement(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = announcementTitle.trim();
    const body = announcementBody.trim();
    if (!title || !body) {
      toast({
        title: "Missing fields",
        description: "Both title and message are required.",
        variant: "destructive",
      });
      return;
    }

    const prevOverride = announcementOverride;
    const optimisticAuthorName =
      membersState.find((m) => m.userId === viewer.id)?.name ??
      (viewer.isCreator ? community.creator.name : "You");

    setSavingAnnouncement(true);
    setAnnouncementOverride({
      title,
      body,
      authorName: optimisticAuthorName,
      updatedAt: new Date().toISOString(),
    });

    try {
      const result = await updatePinnedAnnouncement(community.id, { title, body });
      if (result.error) {
        setAnnouncementOverride(prevOverride);
        toast({
          title: "Could not save announcement",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      if (result.pinnedAnnouncement) {
        setAnnouncementOverride(result.pinnedAnnouncement);
      }
      setAnnouncementModalOpen(false);
      toast({ title: activeAnnouncement ? "Announcement updated" : "Announcement pinned" });
      router.refresh();
    } catch {
      setAnnouncementOverride(prevOverride);
      toast({
        title: "Could not save announcement",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingAnnouncement(false);
    }
  }

  async function handleUnpinAnnouncement() {
    const prevOverride = announcementOverride;
    setUnpinningAnnouncement(true);
    setAnnouncementOverride(null);

    try {
      const result = await updatePinnedAnnouncement(community.id, null);
      if (result.error) {
        setAnnouncementOverride(prevOverride);
        toast({
          title: "Could not unpin announcement",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({ title: "Announcement unpinned" });
      router.refresh();
    } catch {
      setAnnouncementOverride(prevOverride);
      toast({
        title: "Could not unpin announcement",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setUnpinningAnnouncement(false);
    }
  }

  const tabs: { id: HubTab; label: string; count?: number }[] = [
    { id: "events", label: "Events", count: eventsState.length },
    { id: "builds", label: "Builds", count: initialBuilds.length },
    { id: "members", label: "Members", count: isPrivatePreviewOnly ? memberCount : membersState.length },
    { id: "about", label: "About & rules" },
  ];

  function renderEventCard(ev: CommunityHubEvent, isPast: boolean) {
    const formatMeta = FORMAT_META[ev.format];
    const isFull =
      typeof ev.maxAttendees === "number" &&
      ev.attendeeCount >= ev.maxAttendees &&
      !ev.isGoing;
    const locationIsLink = isSafeHttpUrl(ev.location);
    const normalizedEventTitle = ev.title.trim().toLowerCase();
    const registeredTeamCount =
      ev.format === "HACKATHON"
        ? initialBuilds.filter(
            (build) =>
              build.projectType === "HACKATHON" &&
              (build.hackathon?.eventName ?? "").trim().toLowerCase() ===
                normalizedEventTitle
          ).length
        : 0;

    return (
      <article
        key={ev.id}
        className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors ${
          isPast
            ? "border-[#efefe9] bg-[#fafaf8]"
            : "border-[#e5e5e0] bg-white hover:border-[#d4d4ce]"
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${formatMeta.className}`}
              >
                {formatMeta.label}
              </span>
              {isPast && (
                <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#64748b]">
                  Past
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[12px] font-medium tabular">
              {ev.format === "HACKATHON" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
                  <Trophy className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  {registeredTeamCount} {registeredTeamCount === 1 ? "team" : "teams"}
                </span>
              )}
              <span className="text-[#56565c]">
                {ev.maxAttendees
                  ? `${ev.attendeeCount}/${ev.maxAttendees} going`
                  : `${ev.attendeeCount} going`}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#111113]">
              {ev.title}
            </h3>
            <p className="text-[14px] leading-[1.55] text-[#56565c]">
              {ev.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[#334155]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] tabular">
              <Calendar className="h-3.5 w-3.5 text-[#1d4ed8]" />
              {formatEventSchedule(ev.startsAt, ev.endsAt)}
            </span>
            {locationIsLink ? (
              <a
                href={ev.location}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="max-w-[190px] truncate sm:max-w-[240px]">{ev.location}</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#64748b]" />
                {ev.location}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efefe9] pt-4">
          {ev.host.id ? (
            <Link
              href={`/profile/${ev.host.id}`}
              className="flex items-center gap-2 text-[12px] text-[#56565c] hover:text-[#111113]"
            >
              <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                <AvatarImage src={ev.host.avatar} alt={ev.host.name} />
                <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
                  {ev.host.name[0] || "H"}
                </AvatarFallback>
              </Avatar>
              <span>Hosted by {ev.host.name}</span>
            </Link>
          ) : (
            <span className="flex items-center gap-2 text-[12px] text-[#56565c]">
              <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                <AvatarImage src={ev.host.avatar} alt={ev.host.name} />
                <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
                  {ev.host.name[0] || "H"}
                </AvatarFallback>
              </Avatar>
              <span>Hosted by {ev.host.name}</span>
            </span>
          )}

          {!isPast && (
            <div className="flex flex-wrap items-center gap-2">
              {ev.format === "HACKATHON" && (
                <Link
                  href={`/projects/new?type=HACKATHON&event=${encodeURIComponent(ev.title)}&community=${encodeURIComponent(community.slug)}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 text-[13px] font-medium text-amber-800 transition-colors hover:border-amber-400 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Register a team
                </Link>
              )}
              <Button
                type="button"
                size="sm"
                disabled={rsvpPendingId === ev.id || isFull}
                onClick={() => handleToggleRsvp(ev.id)}
                className={`h-9 gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors ${
                  ev.isGoing
                    ? "border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] hover:bg-[#d1fae5]"
                    : "bg-[#111113] text-white hover:bg-[#1d4ed8]"
                }`}
              >
                {ev.isGoing ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Going
                  </>
                ) : isFull ? (
                  "Event full"
                ) : !isMember ? (
                  "Join to RSVP"
                ) : rsvpPendingId === ev.id ? (
                  "Saving..."
                ) : (
                  "RSVP"
                )}
              </Button>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 py-4 sm:py-6">
      {/* Header Card */}
      <section className="rounded-3xl border border-[#e5e5e0] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#f4f4f0] px-3 py-1 text-[12px] font-medium text-[#111113]">
                {community.domain}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-3 py-1 text-[12px] font-medium text-[#56565c]">
                <MapPin className="h-3 w-3" />
                {community.location}
              </span>
              {community.isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-semibold text-[#1d4ed8]">
                  <Lock className="h-3 w-3" />
                  Private invite-only
                </span>
              )}
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-[clamp(2rem,4vw,3.1rem)] font-normal leading-[1.04] tracking-[-0.03em] text-[#111113]">
                {community.name}
              </h1>
              <p className="max-w-[60ch] text-[16px] leading-[1.55] text-[#56565c]">
                {community.tagline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[13px] text-[#56565c]">
              {community.creator.id ? (
                <Link
                  href={`/profile/${community.creator.id}`}
                  className="inline-flex items-center gap-2 font-medium text-[#111113] hover:text-[#1d4ed8]"
                >
                  <Avatar className="h-6 w-6 border border-[#e5e5e0]">
                    <AvatarImage src={community.creator.avatar} alt={community.creator.name} />
                    <AvatarFallback className="bg-[#f4f4f0] text-[10px] font-semibold text-[#111113]">
                      {community.creator.name[0] || "C"}
                    </AvatarFallback>
                  </Avatar>
                  <span>Created by {community.creator.name}</span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2 font-medium text-[#111113]">
                  <Avatar className="h-6 w-6 border border-[#e5e5e0]">
                    <AvatarImage src={community.creator.avatar} alt={community.creator.name} />
                    <AvatarFallback className="bg-[#f4f4f0] text-[10px] font-semibold text-[#111113]">
                      {community.creator.name[0] || "C"}
                    </AvatarFallback>
                  </Avatar>
                  <span>Created by {community.creator.name}</span>
                </span>
              )}

              <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] text-[#334155] tabular">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-[#64748b]" />
                  {displayedMemberCount} {displayedMemberCount === 1 ? "member" : "members"}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#1d4ed8]" />
                  {eventsState.length} {eventsState.length === 1 ? "event" : "events"}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <FolderGit2 className="h-3.5 w-3.5 text-[#64748b]" />
                  {initialBuilds.length} {initialBuilds.length === 1 ? "build" : "builds"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
            {isAdmin && community.isPrivate && activeInviteCode && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyInvite}
                  className="h-10 gap-1.5 rounded-full border-[#e5e5e0] bg-[#fafaf8] px-4 text-[13px] font-medium text-[#111113] hover:bg-[#f4f4f0]"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#047857]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy invite link
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={rotatingInvite}
                  onClick={handleRotateInvite}
                  title="Rotate invite link"
                  aria-label="Rotate invite link"
                  className="h-10 gap-1.5 rounded-full border-[#e5e5e0] bg-[#fafaf8] px-3.5 text-[13px] font-medium text-[#56565c] hover:bg-[#f4f4f0] hover:text-[#111113]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rotatingInvite ? "animate-spin" : ""}`} />
                  {rotatingInvite ? "Rotating..." : "Rotate"}
                </Button>
              </>
            )}

            {isMember ? (
              <>
                <span className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-4 text-[13px] font-medium text-[#111113]">
                  <Shield className="h-3.5 w-3.5 text-[#1d4ed8]" />
                  {viewer.role ? ROLE_META[viewer.role].label : "Member"}
                </span>
                {!viewer.isCreator && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={leaving}
                    onClick={handleLeave}
                    className="h-10 gap-1.5 rounded-full border-[#e5e5e0] px-4 text-[13px] font-medium text-[#56565c] hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {leaving ? "Leaving..." : "Leave"}
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                disabled={joining}
                onClick={handleJoin}
                className="h-10 gap-1.5 rounded-full bg-[#111113] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
              >
                <Plus className="h-4 w-4" />
                {joining ? "Joining..." : "Join community"}
              </Button>
            )}
          </div>
        </div>
      </section>

      {isPrivatePreviewOnly ? (
        <section className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]/60 p-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#1d4ed8] shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-[18px] font-semibold text-[#111113]">
            You have been invited to {community.name}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[48ch] text-[14px] text-[#56565c]">
            Accept the invite to unlock events, linked builds, member directory, and community guidelines.
          </p>
          <Button
            type="button"
            disabled={joining}
            onClick={handleJoin}
            className="mt-5 h-10 rounded-full bg-[#1d4ed8] px-6 text-[13px] font-medium text-white hover:bg-[#1e40af]"
          >
            {joining ? "Joining..." : viewer.isAuthenticated ? "Accept invite & join" : "Sign in to accept invite"}
          </Button>
        </section>
      ) : (
        <>
          {/* Segmented Pill Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Community sections"
              className="flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-[#ebebe6] bg-[#f4f4f0] p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors sm:px-4 ${
                      isActive ? "text-[#111113]" : "text-[#56565c] hover:text-[#111113]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="communityHubTab"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.1)]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    {typeof tab.count === "number" && (
                      <span className="relative z-10 rounded-full bg-[#f4f4f0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#56565c] tabular">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeTab === "events" && isModOrAdmin && (
              <Button
                type="button"
                onClick={() => setEventModalOpen(true)}
                className="h-10 gap-1.5 rounded-full bg-[#111113] px-5 text-[13px] font-medium text-white hover:bg-[#1d4ed8]"
              >
                <Plus className="h-4 w-4" /> Host event
              </Button>
            )}
            {activeTab === "builds" && isMember && (
              <Button
                type="button"
                onClick={() => setLinkModalOpen(true)}
                className="h-10 gap-1.5 rounded-full bg-[#111113] px-5 text-[13px] font-medium text-white hover:bg-[#1d4ed8]"
              >
                <Link2 className="h-4 w-4" /> Link your project
              </Button>
            )}
          </div>

          {/* Tab Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === "events" && (
                <div className="space-y-8">
                  {activeAnnouncement ? (
                    <section
                      aria-label="Pinned announcement"
                      className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]/70 p-5 sm:p-6"
                    >
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="flex min-w-0 gap-3.5">
                          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#bfdbfe] bg-white text-[#1d4ed8]">
                            <Pin className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <span className="inline-block font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#1d4ed8]">
                              Pinned announcement
                            </span>
                            <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#111113]">
                              {activeAnnouncement.title}
                            </h3>
                            <p className="whitespace-pre-wrap text-[14px] leading-[1.6] text-[#334155]">
                              {activeAnnouncement.body}
                            </p>
                            <p className="pt-1 font-mono text-[11px] text-[#56565c] tabular">
                              {activeAnnouncement.authorName}
                              {formatAnnouncementTimestamp(activeAnnouncement.updatedAt)
                                ? ` · ${formatAnnouncementTimestamp(activeAnnouncement.updatedAt)}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        {canManageAnnouncement && (
                          <div className="flex shrink-0 items-center gap-2 sm:pl-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={unpinningAnnouncement}
                              onClick={openAnnouncementModal}
                              className="h-8 gap-1.5 rounded-full border-[#bfdbfe] bg-white px-3 text-[12px] font-medium text-[#111113] hover:border-[#93c5fd] hover:bg-[#eff6ff]"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={unpinningAnnouncement}
                              onClick={handleUnpinAnnouncement}
                              className="h-8 gap-1.5 rounded-full border-[#bfdbfe] bg-white px-3 text-[12px] font-medium text-[#56565c] hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                            >
                              <PinOff className="h-3 w-3" />
                              {unpinningAnnouncement ? "Unpinning..." : "Unpin"}
                            </Button>
                          </div>
                        )}
                      </div>
                    </section>
                  ) : (
                    canManageAnnouncement && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={openAnnouncementModal}
                          className="h-8 gap-1.5 rounded-full border-dashed border-[#d4d4ce] bg-[#fafaf8] px-3.5 text-[12px] font-medium text-[#56565c] hover:border-[#bfdbfe] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                        >
                          <Pin className="h-3 w-3" />
                          Pin announcement
                        </Button>
                      </div>
                    )
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[16px] font-semibold text-[#111113]">
                        Upcoming events
                      </h2>
                      <span className="font-mono text-[12px] text-[#64748b] tabular">
                        {upcomingEvents.length} scheduled
                      </span>
                    </div>
                    {upcomingEvents.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-14 text-center">
                        <Calendar className="mx-auto mb-3 h-6 w-6 text-[#64748b]" />
                        <p className="text-[15px] font-medium text-[#111113]">
                          No upcoming events scheduled yet
                        </p>
                        <p className="mt-1 text-[13px] text-[#56565c]">
                          {isModOrAdmin
                            ? "Kick off a build night, workshop, or demo day for members."
                            : "Check back soon for the next community session."}
                        </p>
                        {isModOrAdmin && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setEventModalOpen(true)}
                            className="mt-4 rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                          >
                            Host first event
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        {upcomingEvents.map((ev) => renderEventCard(ev, false))}
                      </div>
                    )}
                  </div>

                  {pastEvents.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-[16px] font-semibold text-[#56565c]">
                          Past events
                        </h2>
                        <span className="font-mono text-[12px] text-[#64748b] tabular">
                          {pastEvents.length} archived
                        </span>
                      </div>
                      <div className="grid gap-4 md:grid-cols-2">
                        {pastEvents.map((ev) => renderEventCard(ev, true))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "builds" && (
                <div className="space-y-4">
                  {initialBuilds.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-16 text-center">
                      <FolderGit2 className="mx-auto mb-3 h-6 w-6 text-[#64748b]" />
                      <p className="text-[15px] font-medium text-[#111113]">
                        No projects linked yet
                      </p>
                      <p className="mt-1 text-[13px] text-[#56565c]">
                        {isMember
                          ? "Showcase something you are building inside CollabSpace."
                          : "Join this community to link your builds."}
                      </p>
                      {isMember && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setLinkModalOpen(true)}
                          className="mt-4 rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                        >
                          Link your project
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {initialBuilds.map((build) => {
                        const canUnlink =
                          isAdmin || (viewer.id !== null && viewer.id === build.owner.id);
                        return (
                          <article
                            key={build.id}
                            className="flex h-full flex-col rounded-2xl border border-[#e5e5e0] bg-white p-5 transition-colors hover:border-[#d4d4ce]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#111113]">
                                  {build.domain}
                                </span>
                                {build.projectType === "HACKATHON" && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/90 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
                                    <Trophy className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                    Hackathon
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[11px] font-medium text-[#56565c]">
                                {PROJECT_STATUS_LABEL[build.status] ?? build.status}
                              </span>
                            </div>

                            <Link
                              href={`/projects/${build.id}`}
                              className="mt-3 block space-y-1.5 group"
                            >
                              <h3 className="line-clamp-1 text-[17px] font-semibold tracking-[-0.02em] text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                                {build.title}
                              </h3>
                              <p className="line-clamp-2 text-[13px] leading-[1.55] text-[#56565c]">
                                {build.description}
                              </p>
                            </Link>

                            {build.projectType === "HACKATHON" && build.hackathon?.eventName && (
                              <p className="mt-2 line-clamp-1 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                {build.hackathon.eventName}
                                {build.hackathon.track ? ` · ${build.hackathon.track}` : ""}
                              </p>
                            )}

                            {build.requiredSkills.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {build.requiredSkills.slice(0, 3).map((skill) => (
                                  <span
                                    key={skill}
                                    className="rounded-md border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#334155]"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex-1" />

                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#efefe9] pt-3 text-[12px]">
                              {build.owner.id ? (
                                <Link
                                  href={`/profile/${build.owner.id}`}
                                  className="flex min-w-0 items-center gap-2 text-[#56565c] hover:text-[#111113]"
                                >
                                  <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                                    <AvatarImage src={build.owner.avatar} alt={build.owner.name} />
                                    <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
                                      {build.owner.name[0] || "B"}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="truncate">{build.owner.name}</span>
                                </Link>
                              ) : (
                                <span className="flex min-w-0 items-center gap-2 text-[#56565c]">
                                  <Avatar className="h-5 w-5 border border-[#e5e5e0]">
                                    <AvatarImage src={build.owner.avatar} alt={build.owner.name} />
                                    <AvatarFallback className="bg-[#f4f4f0] text-[9px] font-semibold text-[#111113]">
                                      {build.owner.name[0] || "B"}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="truncate">{build.owner.name}</span>
                                </span>
                              )}

                              <div className="flex items-center gap-2">
                                {canUnlink && (
                                  <button
                                    type="button"
                                    disabled={unlinkingProjectId === build.id}
                                    onClick={() => handleUnlinkProject(build.id)}
                                    title="Unlink from community"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#64748b] transition-colors hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                                  >
                                    <Unlink className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <Link
                                  href={`/projects/${build.id}`}
                                  className="inline-flex items-center gap-1 font-semibold text-[#111113] hover:text-[#1d4ed8]"
                                >
                                  View
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "members" && (
                <div className="space-y-4">
                  <div className="relative max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
                    <Input
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members by name, role, or skill..."
                      className="h-10 rounded-full border-[#e5e5e0] bg-white pl-10 text-[13px]"
                    />
                  </div>

                  <div className="divide-y divide-[#efefe9] overflow-hidden rounded-2xl border border-[#e5e5e0] bg-white">
                    {filteredMembers.length === 0 ? (
                      <div className="px-6 py-12 text-center text-[14px] text-[#56565c]">
                        No members match your search.
                      </div>
                    ) : (
                      filteredMembers.map((member) => {
                        const roleMeta = ROLE_META[member.role];
                        const isSelf = viewer.id === member.userId;
                        const canEditRole = isAdmin && !member.isCreator;
                        const canRemove =
                          !member.isCreator &&
                          !isSelf &&
                          (isAdmin || (viewer.role === "MODERATOR" && member.role === "MEMBER"));

                        return (
                          <div
                            key={member.userId}
                            className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <Link href={`/profile/${member.userId}`} className="shrink-0">
                                <Avatar className="h-10 w-10 border border-[#e5e5e0]">
                                  <AvatarImage src={member.avatar} alt={member.name} />
                                  <AvatarFallback className="bg-[#f4f4f0] text-xs font-semibold text-[#111113]">
                                    {member.name[0] || "U"}
                                  </AvatarFallback>
                                </Avatar>
                              </Link>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    href={`/profile/${member.userId}`}
                                    className="truncate text-[14px] font-semibold text-[#111113] hover:text-[#1d4ed8]"
                                  >
                                    {member.name}
                                  </Link>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.className}`}
                                  >
                                    {roleMeta.label}
                                  </span>
                                  {member.isCreator && (
                                    <span className="rounded-full bg-[#111113] px-2 py-0.5 text-[10px] font-semibold text-white">
                                      Creator
                                    </span>
                                  )}
                                </div>
                                {member.bio && (
                                  <p className="line-clamp-1 text-[12px] text-[#56565c]">
                                    {member.bio}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {canEditRole && (
                                <select
                                  aria-label={`Change role for ${member.name}`}
                                  disabled={memberActionId === member.userId}
                                  value={member.role}
                                  onChange={(e) =>
                                    handleRoleChange(
                                      member.userId,
                                      e.target.value as CommunityMemberRole
                                    )
                                  }
                                  className="h-8 rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-3 text-[12px] font-medium text-[#111113] focus:border-[#1d4ed8] focus:outline-none"
                                >
                                  <option value="ADMIN">Admin</option>
                                  <option value="MODERATOR">Moderator</option>
                                  <option value="MEMBER">Member</option>
                                </select>
                              )}
                              {canRemove && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={memberActionId === member.userId}
                                  onClick={() => handleRemoveMember(member.userId, member.name)}
                                  aria-label={`Remove ${member.name}`}
                                  className="h-8 w-8 rounded-full border-[#e5e5e0] p-0 text-[#64748b] hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeTab === "about" && (
                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="space-y-4 lg:col-span-2">
                    <div className="rounded-2xl border border-[#e5e5e0] bg-white p-6">
                      <h2 className="text-[16px] font-semibold text-[#111113]">
                        Overview
                      </h2>
                      <p className="mt-3 whitespace-pre-wrap text-[14px] leading-[1.65] text-[#334155]">
                        {community.description}
                      </p>
                      {community.tags.length > 0 && (
                        <div className="mt-5 flex flex-wrap gap-1.5">
                          {community.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-3 py-1 text-[12px] font-medium text-[#334155]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#e5e5e0] bg-white p-6">
                      <h2 className="text-[16px] font-semibold text-[#111113]">
                        Community rules
                      </h2>
                      {community.rules.length === 0 ? (
                        <p className="mt-2 text-[14px] text-[#56565c]">
                          No specific rules posted yet. Be respectful, share real work, and help others ship.
                        </p>
                      ) : (
                        <ol className="mt-4 space-y-3">
                          {community.rules.map((rule, index) => (
                            <li
                              key={`${index}-${rule.slice(0, 12)}`}
                              className="flex items-start gap-3 text-[14px] leading-[1.55] text-[#334155]"
                            >
                              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f4f4f0] font-mono text-[11px] font-semibold text-[#111113] tabular">
                                {index + 1}
                              </span>
                              <span>{rule}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-6">
                      <h2 className="text-[14px] font-semibold uppercase tracking-[0.04em] text-[#64748b]">
                        Community lead
                      </h2>
                      {community.creator.id ? (
                        <Link
                          href={`/profile/${community.creator.id}`}
                          className="mt-4 flex items-center gap-3 rounded-xl border border-[#e5e5e0] bg-white p-3 transition-colors hover:border-[#1d4ed8]/45"
                        >
                          <Avatar className="h-10 w-10 border border-[#e5e5e0]">
                            <AvatarImage src={community.creator.avatar} alt={community.creator.name} />
                            <AvatarFallback className="bg-[#f4f4f0] text-xs font-semibold text-[#111113]">
                              {community.creator.name[0] || "C"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[#111113]">
                              {community.creator.name}
                            </p>
                            <p className="text-[12px] text-[#56565c]">Creator & Admin</p>
                          </div>
                        </Link>
                      ) : (
                        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#e5e5e0] bg-white p-3">
                          <Avatar className="h-10 w-10 border border-[#e5e5e0]">
                            <AvatarImage src={community.creator.avatar} alt={community.creator.name} />
                            <AvatarFallback className="bg-[#f4f4f0] text-xs font-semibold text-[#111113]">
                              {community.creator.name[0] || "C"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[#111113]">
                              {community.creator.name}
                            </p>
                            <p className="text-[12px] text-[#56565c]">Creator & Admin</p>
                          </div>
                        </div>
                      )}

                      <dl className="mt-5 space-y-2.5 border-t border-[#e5e5e0] pt-4 text-[13px]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#64748b]">Domain</dt>
                          <dd className="font-medium text-[#111113]">{community.domain}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#64748b]">Location</dt>
                          <dd className="font-medium text-[#111113]">{community.location}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#64748b]">Visibility</dt>
                          <dd className="font-medium text-[#111113]">
                            {community.isPrivate ? "Private" : "Public"}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#64748b]">Founded</dt>
                          <dd className="font-mono text-[12px] font-medium text-[#111113] tabular">
                            {new Intl.DateTimeFormat("en-US", {
                              month: "short",
                              year: "numeric",
                              timeZone: "UTC",
                            }).format(new Date(community.createdAt))}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </>
      )}

      {/* Host Event Modal */}
      <Dialog open={eventModalOpen} onOpenChange={setEventModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#e5e5e0] bg-white sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
              Host an event
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateEvent} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="ev-title" className="text-[13px] font-medium text-[#111113]">
                Title
              </Label>
              <Input
                id="ev-title"
                required
                minLength={3}
                maxLength={120}
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Saturday Ship-a-thon #12"
                className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ev-format" className="text-[13px] font-medium text-[#111113]">
                  Format
                </Label>
                <select
                  id="ev-format"
                  value={eventFormat}
                  onChange={(e) => setEventFormat(e.target.value as CommunityEventFormat)}
                  className="flex h-10 w-full rounded-xl border border-[#e5e5e0] bg-[#fafaf8] px-3 text-[13px] text-[#111113] focus:border-[#1d4ed8] focus:outline-none"
                >
                  <option value="HACKATHON">Hackathon</option>
                  <option value="BUILD_NIGHT">Build night</option>
                  <option value="WORKSHOP">Workshop</option>
                  <option value="DEMO_DAY">Demo day</option>
                  <option value="MEETUP">Meetup</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-cap" className="text-[13px] font-medium text-[#111113]">
                  Max attendees{" "}
                  <span className="font-normal text-[#64748b]">(optional)</span>
                </Label>
                <Input
                  id="ev-cap"
                  type="number"
                  min={2}
                  max={10000}
                  value={eventMaxAttendees}
                  onChange={(e) => setEventMaxAttendees(e.target.value)}
                  placeholder="Unlimited"
                  className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-location" className="text-[13px] font-medium text-[#111113]">
                Location or link
              </Label>
              <Input
                id="ev-location"
                required
                minLength={2}
                maxLength={300}
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                placeholder="https://meet.google.com/... or Studio B, Indiranagar"
                className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ev-start" className="text-[13px] font-medium text-[#111113]">
                  Starts at
                </Label>
                <Input
                  id="ev-start"
                  type="datetime-local"
                  required
                  value={eventStartsAt}
                  onChange={(e) => setEventStartsAt(e.target.value)}
                  className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-end" className="text-[13px] font-medium text-[#111113]">
                  Ends at{" "}
                  <span className="font-normal text-[#64748b]">(optional)</span>
                </Label>
                <Input
                  id="ev-end"
                  type="datetime-local"
                  value={eventEndsAt}
                  onChange={(e) => setEventEndsAt(e.target.value)}
                  className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-desc" className="text-[13px] font-medium text-[#111113]">
                Description
              </Label>
              <Textarea
                id="ev-desc"
                required
                minLength={10}
                maxLength={3000}
                rows={4}
                value={eventDescription}
                onChange={(e) => setEventDescription(e.target.value)}
                placeholder="Outline the agenda, what to bring, and what builders will ship."
                className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#efefe9] pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEventModalOpen(false)}
                className="rounded-full border-[#e5e5e0]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creatingEvent}
                className="rounded-full bg-[#111113] px-5 text-white hover:bg-[#1d4ed8]"
              >
                {creatingEvent ? "Publishing..." : "Publish event"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link Project Modal */}
      <Dialog open={linkModalOpen} onOpenChange={setLinkModalOpen}>
        <DialogContent className="rounded-2xl border-[#e5e5e0] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
              Link your project
            </DialogTitle>
          </DialogHeader>

          {linkableProjects.length === 0 ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-[14px] text-[#56565c]">
                All of your owned projects are already linked here, or you haven&apos;t created one yet.
              </p>
              <Link href="/projects/new">
                <Button size="sm" className="rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]">
                  Create a project
                </Button>
              </Link>
            </div>
          ) : (
            <div className="max-h-[340px] divide-y divide-[#efefe9] overflow-y-auto rounded-xl border border-[#e5e5e0]">
              {linkableProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#111113]">
                      {proj.title}
                    </p>
                    <p className="text-[12px] text-[#56565c]">
                      {proj.domain} · {PROJECT_STATUS_LABEL[proj.status] ?? proj.status}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={linkingProjectId === proj.id}
                    onClick={() => handleLinkProject(proj.id)}
                    className="h-8 shrink-0 rounded-full bg-[#111113] px-4 text-[12px] text-white hover:bg-[#1d4ed8]"
                  >
                    {linkingProjectId === proj.id ? "Linking..." : "Link"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Pinned Announcement Modal */}
      <Dialog open={announcementModalOpen} onOpenChange={setAnnouncementModalOpen}>
        <DialogContent className="rounded-2xl border-[#e5e5e0] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[20px] font-semibold tracking-[-0.02em] text-[#111113]">
              {activeAnnouncement ? "Edit pinned announcement" : "Pin an announcement"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveAnnouncement} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="ann-title" className="text-[13px] font-medium text-[#111113]">
                  Title
                </Label>
                <span className="font-mono text-[11px] text-[#64748b] tabular">
                  {announcementTitle.length}/120
                </span>
              </div>
              <Input
                id="ann-title"
                required
                maxLength={120}
                value={announcementTitle}
                onChange={(e) => setAnnouncementTitle(e.target.value)}
                placeholder="Demo day submissions close Friday"
                className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="ann-body" className="text-[13px] font-medium text-[#111113]">
                  Message
                </Label>
                <span className="font-mono text-[11px] text-[#64748b] tabular">
                  {announcementBody.length}/800
                </span>
              </div>
              <Textarea
                id="ann-body"
                required
                maxLength={800}
                rows={4}
                value={announcementBody}
                onChange={(e) => setAnnouncementBody(e.target.value)}
                placeholder="Share a key update, deadline, or resource link for everyone in this community."
                className="rounded-xl border-[#e5e5e0] bg-[#fafaf8]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#efefe9] pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAnnouncementModalOpen(false)}
                className="rounded-full border-[#e5e5e0]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingAnnouncement}
                className="rounded-full bg-[#111113] px-5 text-white hover:bg-[#1d4ed8]"
              >
                {savingAnnouncement
                  ? "Saving..."
                  : activeAnnouncement
                    ? "Save changes"
                    : "Pin announcement"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
