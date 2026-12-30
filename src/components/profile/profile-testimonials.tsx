"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquareQuote, PenLine, Trash2 } from "lucide-react";
import { addTestimonial, deleteTestimonial } from "@/actions/user";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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

export interface ProfileTestimonialItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  relation: string;
  text: string;
  createdAt: string;
}

interface ProfileTestimonialsProps {
  targetUserId: string;
  targetUserName: string;
  testimonials: ProfileTestimonialItem[];
  currentUserId?: string;
  isOwnProfile: boolean;
  canLeaveTestimonial: boolean;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatTestimonialDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return DATE_FORMATTER.format(parsed);
}

export function ProfileTestimonials({
  targetUserId,
  targetUserName,
  testimonials,
  currentUserId,
  isOwnProfile,
  canLeaveTestimonial,
}: ProfileTestimonialsProps) {
  const router = useRouter();
  const { toast } = useToast();

  const myTestimonial = currentUserId
    ? testimonials.find((t) => t.authorId === currentUserId)
    : undefined;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [relation, setRelation] = useState(myTestimonial?.relation ?? "");
  const [text, setText] = useState(myTestimonial?.text ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openDialog = () => {
    setRelation(myTestimonial?.relation ?? "");
    setText(myTestimonial?.text ?? "");
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedRelation = relation.trim();
    const trimmedText = text.trim();

    if (trimmedRelation.length < 2 || trimmedRelation.length > 80) {
      setFormError("Relation must be between 2 and 80 characters.");
      return;
    }

    if (trimmedText.length < 10 || trimmedText.length > 400) {
      setFormError("Testimonial must be between 10 and 400 characters.");
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const res = await addTestimonial(
        targetUserId,
        trimmedRelation,
        trimmedText
      );

      if (res.error) {
        setFormError(res.error);
        toast({
          title: "Could not save testimonial",
          description: res.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: res.updated ? "Testimonial updated" : "Testimonial posted",
        description: res.updated
          ? "Your testimonial has been updated."
          : `Thanks for vouching for ${targetUserName}.`,
      });
      setDialogOpen(false);
      router.refresh();
    } catch {
      setFormError("Something went wrong. Please try again.");
      toast({
        title: "Something went wrong",
        description: "Please try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (testimonialId: string) => {
    if (deletingId !== null) return;
    setDeletingId(testimonialId);

    try {
      const res = await deleteTestimonial(targetUserId, testimonialId);
      if (res.error) {
        toast({
          title: "Could not delete testimonial",
          description: res.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Testimonial removed",
      });
      router.refresh();
    } catch {
      toast({
        title: "Something went wrong",
        description: "Please try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const canWrite = Boolean(canLeaveTestimonial && !isOwnProfile);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
            Teammate testimonials
          </h2>
          <span className="rounded-full border border-[#e5e5e0] bg-[#fafaf8] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#111113] tabular">
            {testimonials.length}
          </span>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openDialog}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#e5e5e0] bg-[#111113] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
          >
            <PenLine className="h-3.5 w-3.5" />
            {myTestimonial ? "Edit your testimonial" : "Write a testimonial"}
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-[#e5e5e0] bg-white p-5 sm:p-6">
        {testimonials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d4d4ce] bg-[#fafaf8] px-6 py-9 text-center">
            <MessageSquareQuote className="mx-auto h-5 w-5 text-[#56565c]" />
            <p className="mt-2.5 text-[14px] text-[#56565c]">
              No teammate testimonials yet.
            </p>
            {canWrite && (
              <p className="mt-1 text-[12px] text-[#56565c]">
                Share what it was like collaborating with {targetUserName}.
              </p>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {testimonials.map((item) => {
              const canDelete = Boolean(
                currentUserId &&
                  (currentUserId === item.authorId || isOwnProfile)
              );
              const isDeleting = deletingId === item.id;
              const formattedDate = formatTestimonialDate(item.createdAt);

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[14px] leading-[1.6] text-[#111113]">
                      &ldquo;{item.text}&rdquo;
                    </p>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={deletingId !== null}
                        aria-label="Delete testimonial"
                        title="Delete testimonial"
                        className="shrink-0 rounded-full border border-transparent p-1.5 text-[#56565c] transition-colors hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e5e0] pt-3">
                    <Link
                      href={`/profile/${item.authorId}`}
                      className="group flex min-w-0 items-center gap-2.5"
                    >
                      <Avatar className="h-8 w-8 shrink-0 border border-[#e5e5e0]">
                        <AvatarImage
                          src={item.authorAvatar || ""}
                          alt={item.authorName}
                        />
                        <AvatarFallback className="bg-[#f4f4f0] text-[12px] font-medium text-[#111113]">
                          {item.authorName[0] || "B"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[#111113] transition-colors group-hover:text-[#1d4ed8]">
                          {item.authorName}
                        </div>
                        {formattedDate && (
                          <div className="font-mono text-[11px] text-[#56565c] tabular">
                            {formattedDate}
                          </div>
                        )}
                      </div>
                    </Link>

                    <span className="max-w-full truncate rounded-full border border-[#e5e5e0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#111113]">
                      {item.relation}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {Boolean(currentUserId) && !isOwnProfile && !canLeaveTestimonial && (
          <p className="mt-4 text-[12px] text-[#56565c]">
            Collaborate on a project or join the same community to leave a
            testimonial.
          </p>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="border-[#e5e5e0] bg-white sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[22px] font-normal tracking-[-0.02em] text-[#111113]">
              {myTestimonial
                ? "Edit your testimonial"
                : `Write a testimonial for ${targetUserName}`}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="testimonial-relation"
                  className="text-[13px] font-medium text-[#111113]"
                >
                  How you worked together
                </Label>
                <span className="font-mono text-[11px] text-[#56565c] tabular">
                  {relation.length}/80
                </span>
              </div>
              <Input
                id="testimonial-relation"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                placeholder="Teammate on Campus Transit"
                maxLength={80}
                required
                className="border-[#e5e5e0] bg-[#fafaf8] text-[#111113] focus-visible:ring-[#1d4ed8]/30"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="testimonial-text"
                  className="text-[13px] font-medium text-[#111113]"
                >
                  Testimonial
                </Label>
                <span className="font-mono text-[11px] text-[#56565c] tabular">
                  {text.length}/400
                </span>
              </div>
              <Textarea
                id="testimonial-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Highlight their strengths, reliability, or impact on the build..."
                rows={4}
                maxLength={400}
                required
                className="resize-none border-[#e5e5e0] bg-[#fafaf8] text-[#111113] focus-visible:ring-[#1d4ed8]/30"
              />
            </div>

            {formError && (
              <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12px] text-[#b91c1c]">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                disabled={submitting}
                className="inline-flex h-9 items-center justify-center rounded-full border border-[#e5e5e0] bg-white px-4 text-[13px] font-medium text-[#111113] transition-colors hover:bg-[#f4f4f0] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#111113] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {myTestimonial ? "Save changes" : "Post testimonial"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
