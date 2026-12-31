"use server";

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import {
  getDatabaseDiagnostic,
  getSafeDatabaseErrorLog,
} from "@/lib/database-diagnostics";
import { isEmailConfigured, sendVerificationEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeCallbackPath } from "@/lib/validation";

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export interface RegisterResult {
  success?: boolean;
  error?: string;
  requiresVerification?: boolean;
  email?: string;
  emailNotConfigured?: boolean;
  verificationEmailFailed?: boolean;
}

export interface AuthenticateResult {
  error: string;
  needsVerification?: boolean;
  email?: string;
}

export interface VerifyEmailResult {
  success?: boolean;
  error?: string;
}

export interface ResendVerificationResult {
  success?: boolean;
  message?: string;
  error?: string;
  errorCode?: "invalid" | "rate_limited" | "failed" | "missing_email";
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function getAppBaseUrl(): string {
  const configuredUrl =
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (!configuredUrl) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "AUTH_URL/NEXTAUTH_URL is not configured in production; falling back to http://localhost:3000."
      );
    }
    return "http://localhost:3000";
  }
  return configuredUrl.replace(/\/+$/, "");
}

function buildVerificationUrl(rawToken: string, email: string): string {
  const params = new URLSearchParams({ token: rawToken, email });
  return `${getAppBaseUrl()}/verify-email?${params.toString()}`;
}

function formatRetryMinutes(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function hasEmailNotVerifiedCode(error: AuthError): boolean {
  if ("code" in error && typeof error.code === "string") {
    if (error.code === "email_not_verified") return true;
  }
  if (error.message.includes("email_not_verified")) {
    return true;
  }
  const cause = error.cause;
  if (cause && typeof cause === "object" && "err" in cause) {
    const inner = cause.err;
    if (inner && typeof inner === "object") {
      if (
        "code" in inner &&
        typeof inner.code === "string" &&
        inner.code === "email_not_verified"
      ) {
        return true;
      }
      if (
        inner instanceof Error &&
        inner.message.includes("email_not_verified")
      ) {
        return true;
      }
    }
  }
  return false;
}

export async function registerUser(
  formData: FormData
): Promise<RegisterResult> {
  const rawName = formData.get("name");
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");

  if (
    typeof rawName !== "string" ||
    typeof rawEmail !== "string" ||
    typeof rawPassword !== "string"
  ) {
    return { error: "Please fill in every field." };
  }

  const name = rawName.trim();
  const email = rawEmail.trim().toLowerCase();
  const password = rawPassword;

  if (!name || !email || !password) {
    return { error: "Please fill in every field." };
  }
  if (name.length > 80) {
    return { error: "Name must be 80 characters or fewer." };
  }
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return { error: "Password must be 72 bytes or fewer." };
  }
  if (
    password.length < 8 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    return {
      error: "Use at least 8 characters with at least one letter and one number.",
    };
  }

  const rateLimit = checkRateLimit(
    `register:${email}`,
    5,
    RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return {
      error: `Too many registration attempts. Please try again in ${formatRetryMinutes(rateLimit.retryAfterSeconds)}.`,
    };
  }

  try {
    await connectDB();
    const existing = await User.findOne({ email });
    if (existing) {
      return { error: "An account already exists for this email." };
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    if (isEmailConfigured()) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

      await User.create({
        name,
        email,
        password: hashedPassword,
        requiresEmailVerification: true,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt,
      });

      const sendResult = await sendVerificationEmail(
        email,
        name,
        buildVerificationUrl(rawToken, email)
      );

      if (!sendResult.sent) {
        console.error(
          "Verification email delivery failed:",
          sendResult.reason || "unknown"
        );
      }

      return {
        success: true,
        requiresVerification: true,
        email,
        ...(sendResult.sent ? {} : { verificationEmailFailed: true }),
      };
    }

    await User.create({
      name,
      email,
      password: hashedPassword,
      requiresEmailVerification: false,
    });

    return {
      success: true,
      requiresVerification: false,
      emailNotConfigured: true,
    };
  } catch (error) {
    const diagnostic = getDatabaseDiagnostic(error);
    console.error("Registration error:", getSafeDatabaseErrorLog(error));
    return { error: diagnostic.message };
  }
}

export async function authenticate(
  email: string,
  password: string,
  redirectTo: string
): Promise<AuthenticateResult | undefined> {
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof redirectTo !== "string"
  ) {
    return { error: "Enter your email and password to continue." };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    return { error: "Enter your email and password to continue." };
  }
  if (normalizedEmail.length > 254 || password.length > 128) {
    return { error: "The email or password does not match an account." };
  }

  const safeRedirectTo = sanitizeCallbackPath(redirectTo, "/dashboard");

  const rateLimit = checkRateLimit(
    `login:${normalizedEmail}`,
    8,
    RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return {
      error: `Too many sign-in attempts. Please try again in ${formatRetryMinutes(rateLimit.retryAfterSeconds)}.`,
    };
  }

  try {
    await signIn("credentials", {
      email: normalizedEmail,
      password,
      redirectTo: safeRedirectTo,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      if (hasEmailNotVerifiedCode(error)) {
        return {
          error: "Please verify your email address before signing in.",
          needsVerification: true,
          email: normalizedEmail,
        };
      }
      switch (error.type) {
        case "CredentialsSignin":
        case "CallbackRouteError":
          return { error: "The email or password does not match an account." };
        default:
          return { error: "Authentication service failed. Check logs." };
      }
    }
    // Next.js throws navigation errors, so we must rethrow (this handles successful redirect)
    throw error;
  }
}

export async function verifyEmailToken(
  token: string
): Promise<VerifyEmailResult> {
  if (typeof token !== "string") {
    return { error: "This verification link is invalid or has expired." };
  }
  const trimmedToken = token.trim();
  if (!trimmedToken || trimmedToken.length > 256) {
    return { error: "This verification link is invalid or has expired." };
  }

  try {
    await connectDB();
    const tokenHash = hashToken(trimmedToken);
    const now = new Date();

    const verifiedUser = await User.findOneAndUpdate(
      {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: { $gt: now },
      },
      {
        $set: {
          emailVerified: now,
          requiresEmailVerification: false,
        },
        $unset: {
          emailVerificationTokenHash: 1,
          emailVerificationExpiresAt: 1,
        },
      },
      { new: true }
    );

    if (!verifiedUser) {
      return { error: "This verification link is invalid or has expired." };
    }

    return { success: true };
  } catch (error) {
    const diagnostic = getDatabaseDiagnostic(error);
    console.error("Email verification error:", getSafeDatabaseErrorLog(error));
    return { error: diagnostic.message };
  }
}

export async function resendVerificationEmail(
  email: string
): Promise<ResendVerificationResult> {
  if (typeof email !== "string") {
    return { error: "Enter a valid email address.", errorCode: "invalid" };
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return {
      error: "Enter a valid email address.",
      errorCode: "missing_email",
    };
  }
  if (normalizedEmail.length > 254 || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    return { error: "Enter a valid email address.", errorCode: "invalid" };
  }

  const rateLimit = checkRateLimit(
    `resend:${normalizedEmail}`,
    3,
    RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return {
      error: `Too many resend requests. Please try again in ${formatRetryMinutes(rateLimit.retryAfterSeconds)}.`,
      errorCode: "rate_limited",
    };
  }

  if (!isEmailConfigured()) {
    return {
      error: "Email verification is not configured on this server.",
      errorCode: "failed",
    };
  }

  const genericMessage =
    "If an unverified account exists for that email, we sent a new verification link.";

  try {
    await connectDB();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user || user.emailVerified || !user.requiresEmailVerification) {
      return { success: true, message: genericMessage };
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
    await user.save();

    const sendResult = await sendVerificationEmail(
      normalizedEmail,
      user.name,
      buildVerificationUrl(rawToken, normalizedEmail)
    );

    if (!sendResult.sent) {
      console.error(
        "Resend verification email delivery failed:",
        sendResult.reason || "unknown"
      );
    }

    return { success: true, message: genericMessage };
  } catch (error) {
    const diagnostic = getDatabaseDiagnostic(error);
    console.error(
      "Resend verification error:",
      getSafeDatabaseErrorLog(error)
    );
    return { error: diagnostic.message, errorCode: "failed" };
  }
}
