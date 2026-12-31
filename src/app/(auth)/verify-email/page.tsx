import { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { resendVerificationEmail, verifyEmailToken } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata: Metadata = {
  title: "Verify Email - CollabSpace",
  description: "Confirm your email address to activate your CollabSpace account.",
};

interface VerifyEmailPageProps {
  searchParams: Promise<{
    token?: string;
    email?: string;
    resent?: string;
    resendError?: string;
  }>;
}

export default async function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const { token, email, resent, resendError } = await searchParams;
  const result = token ? await verifyEmailToken(token) : null;
  const isVerified = Boolean(result?.success);
  const isInvalid = Boolean(token && !result?.success);

  async function handleResend(formData: FormData) {
    "use server";
    const targetEmail = String(formData.get("email") || "")
      .trim()
      .toLowerCase();
    const res = await resendVerificationEmail(targetEmail);
    const params = new URLSearchParams();
    if (targetEmail) {
      params.set("email", targetEmail);
    }
    if (res.success) {
      params.set("resent", "1");
    } else if (res.error) {
      params.set("resendError", res.error);
    }
    redirect(`/verify-email?${params.toString()}`);
  }

  return (
    <section className="min-h-[calc(100dvh-4rem)] bg-[#FAFAF8] px-4 py-12 text-[#111113] sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100dvh-10rem)] w-full max-w-lg flex-col justify-center">
        <div className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
          {isVerified ? (
            <div className="space-y-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E5E5E0] bg-[#F4F4F0] text-[#1D4ED8]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#1D4ED8]">
                  Email confirmed
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
                  Email verified
                </h1>
                <p className="text-sm leading-6 text-zinc-600">
                  Your email address has been confirmed. You can now sign in to
                  your CollabSpace workspace.
                </p>
              </div>
              <Button
                asChild
                className="h-11 w-full bg-[#1D4ED8] text-white hover:bg-[#1D4ED8]/90"
              >
                <Link href="/sign-in">
                  Sign in
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E5E5E0] bg-[#F4F4F0] text-[#111113]">
                {isInvalid ? (
                  <AlertCircle className="h-5 w-5 text-destructive" />
                ) : (
                  <Mail className="h-5 w-5 text-[#1D4ED8]" />
                )}
              </div>

              <div className="space-y-2">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#1D4ED8]">
                  Account verification
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
                  {isInvalid
                    ? "Verification link expired"
                    : "Verify your email"}
                </h1>
                <p className="text-sm leading-6 text-zinc-600">
                  {isInvalid
                    ? result?.error ||
                      "This verification link is invalid or has expired."
                    : "Enter your account email below to request a new verification link."}
                </p>
              </div>

              {resent === "1" && (
                <div className="flex items-start gap-2.5 rounded-lg border border-[#1D4ED8]/20 bg-[#1D4ED8]/5 px-3 py-2.5 text-sm text-[#1D4ED8]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    If an unverified account exists for that email, we sent a
                    new verification link.
                  </span>
                </div>
              )}

              {resendError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resendError}</span>
                </div>
              )}

              <form action={handleResend} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="resend-email" className="text-[#111113]">
                    Email address
                  </Label>
                  <Input
                    id="resend-email"
                    name="email"
                    type="email"
                    required
                    defaultValue={email || ""}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="h-11 border-[#E5E5E0] bg-[#FAFAF8] text-[#111113]"
                  />
                </div>
                <Button
                  type="submit"
                  className="h-11 w-full bg-[#1D4ED8] text-white hover:bg-[#1D4ED8]/90"
                >
                  Send verification link
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <div className="border-t border-[#E5E5E0] pt-4 text-center text-sm text-zinc-600">
                Ready to sign in?{" "}
                <Link
                  href="/sign-in"
                  className="font-medium text-[#1D4ED8] underline-offset-4 hover:underline"
                >
                  Back to sign in
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
