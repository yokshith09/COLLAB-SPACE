"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  UserRound,
} from "lucide-react";
import { registerUser, resendVerificationEmail } from "@/actions/auth";

export function SignUpForm() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [emailSendFailed, setEmailSendFailed] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [resendError, setResendError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const email = ((formData.get("email") as string) || "").trim().toLowerCase();
    const password = (formData.get("password") as string) || "";

    try {
      const res = await registerUser(formData);

      if (res.error) {
        setError(res.error);
        setIsLoading(false);
        return;
      }

      if (res.requiresVerification) {
        setPendingEmail(res.email || email);
        setEmailSendFailed(Boolean(res.verificationEmailFailed));
        return;
      }

      // Auto login only when email verification is not required
      const signInRes = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (signInRes?.error || signInRes?.ok === false) {
        setError("Account created, but auto-login failed. Please sign in.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch (err) {
      console.error("SIGN_UP_EXCEPTION", err);
      setError("We could not create your account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResend() {
    if (!pendingEmail) return;
    setIsResending(true);
    setResendMessage("");
    setResendError("");

    try {
      const res = await resendVerificationEmail(pendingEmail);
      if (res.error) {
        setResendError(res.error);
      } else {
        setResendMessage(
          res.message || "A new verification link has been sent."
        );
        setEmailSendFailed(false);
      }
    } catch {
      setResendError("Could not resend the verification email right now.");
    } finally {
      setIsResending(false);
    }
  }

  if (pendingEmail) {
    return (
      <div className="space-y-5 rounded-xl border border-[#E5E5E0] bg-[#FAFAF8] p-5 text-[#111113]">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E5E0] bg-[#FFFFFF] text-[#1D4ED8]">
          <Mail className="h-5 w-5" />
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#1D4ED8]">
            Verification required
          </p>
          <h3 className="text-xl font-semibold tracking-tight text-[#111113]">
            Check your inbox
          </h3>
          <p className="text-sm leading-6 text-zinc-600">
            We sent a verification link to{" "}
            <span className="rounded bg-[#F4F4F0] px-1.5 py-0.5 font-mono text-xs font-medium text-[#111113]">
              {pendingEmail}
            </span>
            . Open the link to activate your account before signing in.
          </p>
        </div>

        {emailSendFailed && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Your account was created, but we could not send the email right
              now. Please try resending below.
            </span>
          </div>
        )}

        {resendMessage && (
          <div className="flex items-start gap-2.5 rounded-lg border border-[#1D4ED8]/20 bg-[#1D4ED8]/5 px-3 py-2.5 text-sm text-[#1D4ED8]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resendMessage}</span>
          </div>
        )}

        {resendError && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resendError}</span>
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={handleResend}
          disabled={isResending}
          className="h-11 w-full border-[#E5E5E0] bg-[#FFFFFF] text-[#111113] hover:bg-[#F4F4F0]"
        >
          {isResending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Resend verification email
        </Button>

        <div className="border-t border-[#E5E5E0] pt-4 text-center text-sm text-zinc-600">
          Already verified?{" "}
          <Link
            href="/sign-in"
            className="font-medium text-[#1D4ED8] underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="name">Full name</Label>
        <div className="relative">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="name"
            name="name"
            placeholder="Aarav Mehta"
            autoComplete="name"
            required
            disabled={isLoading}
            className="h-11 pl-10"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email address</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            disabled={isLoading}
            className="h-11 pl-10"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            disabled={isLoading}
            className="h-11 pl-10"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          At least 8 characters with a letter and a number.
        </p>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Create account
        {!isLoading ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>
      <div className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </div>
    </form>
  );
}
