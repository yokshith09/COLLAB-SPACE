"use client";

import { useState } from "react";
import { authenticate, resendVerificationEmail } from "@/actions/auth";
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
} from "lucide-react";

function getSafeCallbackUrl() {
  if (typeof window === "undefined") return "/dashboard";
  const callbackUrl = new URLSearchParams(window.location.search).get(
    "callbackUrl"
  );
  if (
    !callbackUrl ||
    !callbackUrl.startsWith("/") ||
    callbackUrl.startsWith("//")
  ) {
    return "/dashboard";
  }
  return callbackUrl;
}

export function SignInForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [resendError, setResendError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    setNeedsVerification(false);
    setResendMessage("");
    setResendError("");

    const formData = new FormData(e.currentTarget);
    const email = ((formData.get("email") as string) || "").trim().toLowerCase();
    const password = (formData.get("password") as string) || "";

    if (!email || !password) {
      setError("Enter your email and password to continue.");
      setIsLoading(false);
      return;
    }

    try {
      const res = await authenticate(email, password, getSafeCallbackUrl());
      if (res?.error) {
        setError(res.error);
        if (res.needsVerification) {
          setNeedsVerification(true);
          setUnverifiedEmail(res.email || email);
        }
      }
      // If successful, the action will throw a redirect error which Next.js catches
      // and redirects the user, so we don't need a success block here unless it throws something else.
    } catch (err) {
      console.error("SIGN_IN_EXCEPTION", err);
      // Only set error if it's not a Next.js redirect
      const message = err instanceof Error ? err.message : "";
      if (!message.includes("NEXT_REDIRECT")) {
        setError("Sign in failed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResend() {
    if (!unverifiedEmail) return;
    setIsResending(true);
    setResendMessage("");
    setResendError("");

    try {
      const res = await resendVerificationEmail(unverifiedEmail);
      if (res.error) {
        setResendError(res.error);
      } else {
        setResendMessage(
          res.message || "A new verification link has been sent."
        );
      }
    } catch {
      setResendError("Could not resend the verification email right now.");
    } finally {
      setIsResending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && (
        <div className="space-y-3 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-3 text-sm text-destructive">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {needsVerification && (
            <div className="space-y-2 border-t border-destructive/20 pt-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResend}
                disabled={isResending}
                className="border-[#E5E5E0] bg-[#FFFFFF] text-[#111113] hover:bg-[#F4F4F0]"
              >
                {isResending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="h-3.5 w-3.5" />
                )}
                Resend verification email
              </Button>
              {resendMessage && (
                <p className="flex items-start gap-2 text-xs text-[#1D4ED8]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{resendMessage}</span>
                </p>
              )}
              {resendError && (
                <p className="text-xs text-destructive">{resendError}</p>
              )}
            </div>
          )}
        </div>
      )}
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
            autoComplete="current-password"
            required
            disabled={isLoading}
            className="h-11 pl-10"
          />
        </div>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Sign in
        {!isLoading ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>
      <div className="text-center text-sm text-muted-foreground">
        New to CollabSpace?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </div>
    </form>
  );
}
