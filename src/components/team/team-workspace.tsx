"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { cn, daysLeft, timeAgo } from "@/lib/utils";

interface WorkspaceMember {
  id: string;
  userId: string;
  role: string;
  user: { id: string; name: string; avatar?: string };
}

interface WorkspaceMessage {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
  sender: { id: string; name: string; avatar?: string };
}

interface WorkspaceNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  author: { id: string; name: string };
}

interface WorkspaceTask {
  id: string;
  title: string;
  description?: string;
  status: string;
  assignedTo?: string;
  dueDate?: string | null;
  bountyAmount?: number | null;
  bountyStatus?: string | null;
}

interface TeamWorkspaceProps {
  project: {
    id: string;
    title: string;
    domain: string;
    status: string;
    teamSizeMax: number;
    ownerId: string;
    team: WorkspaceMember[];
    messages: WorkspaceMessage[];
    notes: WorkspaceNote[];
    tasks: WorkspaceTask[];
  };
  isOwner: boolean;
  currentUser: { id: string; name: string; avatar?: string };
}

type WorkspaceTab = "chat" | "notes" | "tasks";

const COLUMNS: Array<{ key: "TODO" | "IN_PROGRESS" | "DONE"; label: string; dot: string }> = [
  { key: "TODO", label: "To do", dot: "bg-[#94a3b8]" },
  { key: "IN_PROGRESS", label: "In progress", dot: "bg-[#1d4ed8]" },
  { key: "DONE", label: "Done", dot: "bg-[#059669]" },
];

export function TeamWorkspace({
  project,
  isOwner,
  currentUser,
}: TeamWorkspaceProps) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [messages, setMessages] = useState<WorkspaceMessage[]>(project.messages);
  const [newMessage, setNewMessage] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const [notes, setNotes] = useState<WorkspaceNote[]>(project.notes);
  const [noteOpen, setNoteOpen] = useState(false);
  const [selectedNote, setSelectedNote] = useState<WorkspaceNote | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [tasks, setTasks] = useState<WorkspaceTask[]>(project.tasks);
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskBounty, setTaskBounty] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const shouldScrollRef = useRef(true);
  const prevCountRef = useRef(project.messages.length);
  const pollGenerationRef = useRef(0);

  const memberNameMap = useMemo(
    () => new Map(project.team.map((m) => [m.userId, m.user.name])),
    [project.team]
  );

  // Smart polling: only polls when Chat tab is active AND browser tab is visible
  useEffect(() => {
    if (activeTab !== "chat") return;

    let controller: AbortController | null = null;
    let stopped = false;

    const poll = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      controller?.abort();
      controller = new AbortController();
      const pollGen = pollGenerationRef.current;
      try {
        const res = await fetch(`/api/teams/messages?projectId=${project.id}`, {
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          stopped = true;
          clearInterval(interval);
          toast({
            title: res.status === 401 ? "Session expired" : "Access revoked",
            description:
              res.status === 401
                ? "Please sign in again to sync messages."
                : "You no longer have access to this team chat.",
            variant: "destructive",
          });
          return;
        }
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as WorkspaceMessage[] | null;
        if (!Array.isArray(data) || pollGen !== pollGenerationRef.current) return;
        setMessages((prev) => {
          if (
            prev.length === data.length &&
            prev[prev.length - 1]?.id === data[data.length - 1]?.id
          ) {
            return prev;
          }
          return data;
        });
      } catch {
        // Ignore aborted or transient polling failures
      }
    };

    const interval = setInterval(poll, 5000);
    return () => {
      stopped = true;
      clearInterval(interval);
      controller?.abort();
    };
  }, [activeTab, project.id, toast]);

  // Only auto-scroll when a new message arrives AND user is near bottom (or sent it)
  useEffect(() => {
    if (messages.length > prevCountRef.current && shouldScrollRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  function handleChatScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldScrollRef.current = distanceFromBottom < 120;
  }

  async function sendMessage() {
    const content = newMessage.trim();
    if (!content || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await fetch("/api/teams/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, content }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data === "object" && "id" in data) {
        pollGenerationRef.current += 1;
        shouldScrollRef.current = true;
        setMessages((prev) => [...prev, data as WorkspaceMessage]);
        setNewMessage("");
      } else {
        const errorMsg =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Please try again.";
        toast({ title: "Failed to send", description: errorMsg, variant: "destructive" });
      }
    } catch {
      toast({
        title: "Failed to send",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSendingMsg(false);
    }
  }

  async function createNote() {
    if (!noteTitle.trim() || !noteContent.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const res = await fetch("/api/teams/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          title: noteTitle.trim(),
          content: noteContent.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data === "object" && "id" in data) {
        setNotes((prev) => [data as WorkspaceNote, ...prev]);
        setNoteOpen(false);
        setNoteTitle("");
        setNoteContent("");
        toast({ title: "Note saved" });
      } else {
        const errorMsg =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Please try again.";
        toast({ title: "Could not save note", description: errorMsg, variant: "destructive" });
      }
    } catch {
      toast({
        title: "Could not save note",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingNote(false);
    }
  }

  async function createTask() {
    if (!taskTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      const res = await fetch("/api/teams/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          title: taskTitle.trim(),
          description: taskDesc.trim() || null,
          assignedTo: taskAssignee || null,
          dueDate: taskDue || null,
          bountyAmount: taskBounty || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data === "object" && "id" in data) {
        setTasks((prev) => [data as WorkspaceTask, ...prev]);
        setTaskOpen(false);
        setTaskTitle("");
        setTaskDesc("");
        setTaskAssignee("");
        setTaskDue("");
        setTaskBounty("");
        toast({ title: "Task created" });
      } else {
        const errorMsg =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Please try again.";
        toast({ title: "Could not create task", description: errorMsg, variant: "destructive" });
      }
    } catch {
      toast({
        title: "Could not create task",
        description: "Network error. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingTask(false);
    }
  }

  async function updateTaskStatus(taskId: string, status: string) {
    const previous = tasks;
    setUpdatingTaskId(taskId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
    try {
      const res = await fetch(`/api/teams/tasks/${taskId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const errorMsg =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : undefined;
        setTasks(previous);
        toast({ title: "Failed to update task", description: errorMsg, variant: "destructive" });
      }
    } catch {
      setTasks(previous);
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function copyTaskId(taskId: string) {
    if (typeof window === "undefined") return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(taskId);
      setCopiedTaskId(taskId);
      toast({
        title: "Task ID copied",
        description: `Use "Fixes #${taskId}" in your GitHub PR.`,
      });
      setTimeout(() => setCopiedTaskId(null), 1600);
    } catch {
      toast({
        title: "Copy failed",
        description: taskId,
        variant: "destructive",
      });
    }
  }

  const tabs: Array<{ id: WorkspaceTab; label: string; count: number; icon: typeof MessageSquare }> = [
    { id: "chat", label: "Chat", count: messages.length, icon: MessageSquare },
    { id: "notes", label: "Notes", count: notes.length, icon: FileText },
    { id: "tasks", label: "Tasks", count: tasks.length, icon: CheckSquare },
  ];

  const openTasksCount = tasks.filter((t) => t.status !== "DONE").length;

  return (
    <div className="mx-auto flex min-h-[calc(100svh-7.5rem)] max-w-[1320px] flex-col gap-6 px-1 py-4 sm:py-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#e5e5e0] pb-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <Link
            href={`/projects/${project.id}`}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748b] transition-colors hover:text-[#111113]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to project
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#111113] sm:text-[26px]">
              {project.title}
            </h1>
            <span className="rounded-full bg-[#f4f4f0] px-2.5 py-0.5 text-[11px] font-medium text-[#334155]">
              {project.domain}
            </span>
          </div>
          <p className="text-[13px] text-[#56565c] tabular">
            {project.team.length}/{project.teamSizeMax} seats · {openTasksCount} open {openTasksCount === 1 ? "task" : "tasks"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Team avatar stack */}
          <div className="flex items-center gap-2 rounded-full border border-[#e5e5e0] bg-white px-3 py-1.5">
            <div className="flex -space-x-2">
              {project.team.slice(0, 5).map((m) => (
                <Avatar key={m.id} className="h-7 w-7 border-2 border-white">
                  <AvatarImage src={m.user.avatar || ""} alt={m.user.name} />
                  <AvatarFallback className="bg-[#f4f4f0] text-[10px] font-semibold text-[#111113]">
                    {m.user.name[0]}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#334155] tabular">
              <Users className="h-3.5 w-3.5 text-[#64748b]" />
              {project.team.length}
            </span>
          </div>

          {isOwner && (
            <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-full" asChild>
              <Link href={`/projects/${project.id}/settings`}>
                <Settings className="h-3.5 w-3.5" /> Settings
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Segmented Workspace Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full flex-nowrap items-center overflow-x-auto rounded-full bg-[#f4f4f0] p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium transition-colors sm:gap-2 sm:px-4",
                  active ? "text-[#111113]" : "text-[#56565c] hover:text-[#111113]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="workspaceTabPill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-sm"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{tab.label}</span>
                <span className="relative z-10 rounded-full bg-[#f4f4f0] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569] tabular">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "chat" && (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#64748b]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
            Live sync
          </span>
        )}

        {activeTab === "notes" && (
          <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-9 gap-1.5 rounded-full bg-[#111113] px-4 text-white hover:bg-[#1d4ed8]">
                <Plus className="h-4 w-4" /> New note
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New shared note</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <Input
                  placeholder="Note title"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <Textarea
                  placeholder="Capture decisions, links, or sprint notes..."
                  rows={6}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
                <Button
                  className="w-full rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                  onClick={createNote}
                  disabled={savingNote || !noteTitle.trim() || !noteContent.trim()}
                >
                  {savingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save note"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {activeTab === "tasks" && (
          <Dialog open={taskOpen} onOpenChange={setTaskOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-9 gap-1.5 rounded-full bg-[#111113] px-4 text-white hover:bg-[#1d4ed8]">
                <Plus className="h-4 w-4" /> New task
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New task</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <Input
                  placeholder="Task title"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
                <Textarea
                  placeholder="Acceptance criteria or notes (optional)"
                  rows={3}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                />
                <select
                  aria-label="Assign member"
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {project.team.map((m) => (
                    <option key={m.id} value={m.userId}>
                      {m.user.name}
                    </option>
                  ))}
                </select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    type="date"
                    aria-label="Due date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                  />
                  <Input
                    type="number"
                    placeholder="Bounty ($) optional"
                    value={taskBounty}
                    onChange={(e) => setTaskBounty(e.target.value)}
                    min={0.01}
                    max={1000000}
                    step="any"
                  />
                </div>
                <Button
                  className="w-full rounded-full bg-[#1d4ed8] text-white hover:bg-[#1e40af]"
                  onClick={createTask}
                  disabled={savingTask || !taskTitle.trim()}
                >
                  {savingTask ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create task"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* CHAT TAB */}
      {activeTab === "chat" && (
        <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-[#e5e5e0] bg-white">
          <div
            ref={scrollContainerRef}
            onScroll={handleChatScroll}
            className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[58svh] min-h-[340px]"
          >
            {messages.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <MessageSquare className="mb-2 h-8 w-8 text-[#cbd5e1]" />
                <p className="text-[14px] font-medium text-[#111113]">No messages yet</p>
                <p className="mt-0.5 text-[13px] text-[#64748b]">
                  Kick off the room with goals, links, or your first milestone.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isOwn = m.senderId === currentUser.id;
                return (
                  <div
                    key={m.id}
                    className={cn("flex gap-2.5", isOwn && "justify-end")}
                  >
                    {!isOwn && (
                      <Avatar className="mt-0.5 h-8 w-8 shrink-0 border border-[#e5e5e0]">
                        <AvatarImage src={m.sender?.avatar || ""} alt={m.sender?.name || ""} />
                        <AvatarFallback className="bg-[#f4f4f0] text-[11px] font-semibold text-[#111113]">
                          {m.sender?.name?.[0] || "?"}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div
                      className={cn(
                        "max-w-[85%] space-y-1 sm:max-w-[76%]",
                        isOwn && "flex flex-col items-end"
                      )}
                    >
                      {!isOwn && (
                        <p className="px-1 text-[11px] font-medium text-[#64748b]">
                          {m.sender?.name || "Member"}
                        </p>
                      )}
                      <div
                        className={cn(
                          "break-words rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed sm:px-4",
                          isOwn
                            ? "bg-[#111113] text-white"
                            : "bg-[#f4f4f0] text-[#111113]"
                        )}
                      >
                        {m.content}
                      </div>
                      <p className="px-1 text-[10px] text-[#94a3b8]">
                        {timeAgo(m.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-[#e5e5e0] bg-[#fafaf8] p-3"
          >
            <Input
              aria-label="Send a message"
              placeholder="Write a message to your team..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              className="h-10 flex-1 rounded-full border-[#e5e5e0] bg-white px-4 text-[14px]"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newMessage.trim() || sendingMsg}
              className="h-10 shrink-0 gap-1.5 rounded-full bg-[#1d4ed8] px-3.5 text-white hover:bg-[#1e40af] sm:px-5"
            >
              {sendingMsg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Send
            </Button>
          </form>
        </div>
      )}

      {/* NOTES TAB */}
      {activeTab === "notes" && (
        <>
          {notes.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] py-16 text-center">
              <FileText className="mb-2 h-8 w-8 text-[#94a3b8]" />
              <p className="text-[14px] font-medium text-[#111113]">No shared notes yet</p>
              <p className="mt-0.5 text-[13px] text-[#64748b]">
                Keep specs, meeting recaps, and decisions in one place.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNote(n)}
                  className="flex flex-col justify-between rounded-2xl border border-[#e5e5e0] bg-white p-5 text-left transition-colors hover:border-[#1d4ed8]/45"
                >
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#111113]">{n.title}</h3>
                    <p className="mt-2 line-clamp-5 whitespace-pre-wrap text-[13px] leading-relaxed text-[#56565c]">
                      {n.content}
                    </p>
                  </div>
                  <p className="mt-4 border-t border-[#efefe9] pt-3 text-[11px] text-[#64748b]">
                    {n.author?.name || "Unknown"} · {timeAgo(n.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}

          <Dialog open={Boolean(selectedNote)} onOpenChange={(open) => !open && setSelectedNote(null)}>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>{selectedNote?.title}</DialogTitle>
              </DialogHeader>
              <div className="max-h-[60svh] overflow-y-auto whitespace-pre-wrap text-[14px] leading-relaxed text-[#334155]">
                {selectedNote?.content}
              </div>
              <p className="text-[12px] text-[#64748b]">
                Written by {selectedNote?.author?.name || "Unknown"} ·{" "}
                {selectedNote ? timeAgo(selectedNote.updatedAt) : ""}
              </p>
            </DialogContent>
          </Dialog>
        </>
      )}

      {/* TASKS TAB */}
      {activeTab === "tasks" && (
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                className="flex flex-col gap-3 rounded-2xl bg-[#f4f4f0]/75 p-4"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData("text/plain");
                  const dragged = tasks.find((t) => t.id === taskId);
                  if (dragged && dragged.status !== col.key) {
                    updateTaskStatus(taskId, col.key);
                  }
                  setDraggingTaskId(null);
                }}
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                    <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#334155]">
                      {col.label}
                    </h3>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569] tabular">
                    {colTasks.length}
                  </span>
                </div>

                <div className="min-h-[140px] space-y-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[#d4d4ce] text-[12px] text-[#64748b]">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((t) => (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", t.id);
                          setDraggingTaskId(t.id);
                        }}
                        onDragEnd={() => setDraggingTaskId(null)}
                        className={cn(
                          "cursor-grab space-y-2.5 rounded-xl border border-[#e5e5e0] bg-white p-4 transition-all active:cursor-grabbing hover:border-[#1d4ed8]/40",
                          draggingTaskId === t.id && "scale-[0.98] opacity-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[14px] font-medium leading-snug text-[#111113]">
                            {t.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => copyTaskId(t.id)}
                            title="Copy Task ID for GitHub PR"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#f4f4f0] px-1.5 py-0.5 font-mono text-[10px] text-[#56565c] transition-colors hover:bg-[#e5e5e0] hover:text-[#111113]"
                          >
                            {copiedTaskId === t.id ? (
                              <Check className="h-2.5 w-2.5 text-[#047857]" />
                            ) : (
                              <Copy className="h-2.5 w-2.5" />
                            )}
                            #{t.id.slice(-5)}
                          </button>
                        </div>

                        {t.description && (
                          <p className="line-clamp-2 text-[12px] leading-relaxed text-[#56565c]">
                            {t.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748b]">
                          <span>
                            {t.assignedTo
                              ? memberNameMap.get(t.assignedTo) || "Member"
                              : "Unassigned"}
                          </span>
                          {t.dueDate && <span>Due: {daysLeft(t.dueDate)}</span>}
                        </div>

                        {t.bountyAmount ? (
                          <span className="inline-flex rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                            ${t.bountyAmount}{" "}
                            {t.bountyStatus === "PAID"
                              ? "· Paid"
                              : t.bountyStatus === "CLAIMED"
                                ? "· Claimed"
                                : "bounty"}
                          </span>
                        ) : null}

                        {/* Keyboard & touch-friendly status selector */}
                        <div className="border-t border-[#efefe9] pt-2.5">
                          <select
                            aria-label={`Status for ${t.title}`}
                            value={t.status}
                            disabled={updatingTaskId === t.id}
                            onChange={(e) => updateTaskStatus(t.id, e.target.value)}
                            className="h-8 w-full rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-2.5 text-[12px] font-medium text-[#334155] outline-none focus:border-[#1d4ed8]"
                          >
                            {COLUMNS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                Move to: {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
