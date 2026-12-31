import { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { resendVerificationEmail, verifyEmailToken } from "@/actions/auth";
import { normalizeQueryParam } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata: Metadata = {
  title: "Verify Email - CollabSpace",
  description: "Confirm your email address to activate your CollabSpace account.",
};

const RESEND_ERROR_MESSAGES: Record<string, string> = {
  invalid: "Enter a valid email address.",
  missing_email: "Enter your email address to request a verification link.",
  rate_limited:
    "Too many resend requests. Please wait a few minutes and try again.",
  failed:
    "Unable to send a verification email right now. Please try again later.",
};

interface VerifyEmailPageProps {
  searchParams: Promise<{
    token?: string | string[];
    email?: string | string[];
    resent?: string | string[];
    resendError?: string | string[];
    verified?: string | string[];
    verifyError?: string | string[];
  }>;
}

export default async function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const rawParams = await searchParams;
  const token = normalizeQueryParam(rawParams.token, 256);
  const email = normalizeQueryParam(rawParams.email, 254);
  const resent = normalizeQueryParam(rawParams.resent, 8);
  const resendErrorCode = normalizeQueryParam(rawParams.resendError, 32);
  const verified = normalizeQueryParam(rawParams.verified, 8);
  const verifyError = normalizeQueryParam(rawParams.verifyError, 32);

  const isVerified = verified === "1";
  const hasPendingToken = Boolean(token) && !isVerified && !verifyError;
  const isInvalid = verifyError === "invalid";
  const resendErrorMessage = Object.prototype.hasOwnProperty.call(
    RESEND_ERROR_MESSAGES,
    resendErrorCode
  )
    ? RESEND_ERROR_MESSAGES[resendErrorCode]
    : null;

  async function handleConfirmVerification(formData: FormData) {
    "use server";
    const rawToken = formData.get("token");
    const submittedToken = typeof rawToken === "string" ? rawToken.trim() : "";
    if (!submittedToken) {
      redirect("/verify-email?verifyError=invalid");
    }
    const res = await verifyEmailToken(submittedToken);
    if (res.success) {
      redirect("/verify-email?verified=1");
    }
    redirect("/verify-email?verifyError=invalid");
  }

  async function handleResend(formData: FormData) {
    "use server";
    const rawEmail = formData.get("email");
    const targetEmail =
      typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
    const params = new URLSearchParams();
    if (targetEmail) {
      params.set("email", targetEmail);
    } else {
      params.set("resendError", "missing_email");
      redirect(`/verify-email?${params.toString()}`);
    }
    const res = await resendVerificationEmail(targetEmail);
    if (res.success) {
      params.set("resent", "1");
    } else {
      const code =
        res.errorCode &&
        Object.prototype.hasOwnProperty.call(
          RESEND_ERROR_MESSAGES,
          res.errorCode
        )
          ? res.errorCode
          : "failed";
      params.set("resendError", code);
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
          ) : hasPendingToken ? (
            <div className="space-y-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E5E5E0] bg-[#F4F4F0] text-[#1D4ED8]">
                <Mail className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#1D4ED8]">
                  Account verification
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[#111113]">
                  Confirm your email
                </h1>
                <p className="text-sm leading-6 text-zinc-600">
                  Click the button below to confirm your email address and
                  activate your CollabSpace account.
                </p>
              </div>
              <form action={handleConfirmVerification} className="space-y-4">
                <input type="hidden" name="token" value={token} />
                <Button
                  type="submit"
                  className="h-11 w-full bg-[#1D4ED8] text-white hover:bg-[#1D4ED8]/90"
                >
                  Confirm email address
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
              <div className="border-t border-[#E5E5E0] pt-4 text-center text-sm text-zinc-600">
                <Link
                  href="/sign-in"
                  className="font-medium text-[#1D4ED8] underline-offset-4 hover:underline"
                >
                  Back to sign in
                </Link>
              </div>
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
                    ? "This verification link is invalid or has expired."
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

              {resendErrorMessage && (
                <div className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resendErrorMessage}</span>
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
