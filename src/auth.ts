import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import bcrypt from "bcryptjs";

// Precomputed cost-12 bcrypt hash used to equalize timing when a user does not exist.
const DUMMY_PASSWORD_HASH =
  "$2a$12$C6UzMDM.H6dfI/f/IKxGhu2eO4E4rP4f2eO4E4rP4f2eO4E4rP4f2";

class EmailNotVerifiedError extends CredentialsSignin {
  code = "email_not_verified";
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (
          typeof credentials?.email !== "string" ||
          typeof credentials?.password !== "string"
        ) {
          return null;
        }
        const email = credentials.email.trim().toLowerCase();
        const password = credentials.password;
        if (!email || !password || email.length > 254 || password.length > 128) {
          return null;
        }
        try {
          await connectDB();
          const user = await User.findOne({ email });
          if (!user || !user.password) {
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            return null;
          }
          const valid = await bcrypt.compare(password, user.password);
          if (!valid) return null;

          const verificationEnforced =
            (Boolean(process.env.RESEND_API_KEY?.trim()) ||
              process.env.NODE_ENV === "production") &&
            user.requiresEmailVerification === true &&
            !user.emailVerified;

          if (verificationEnforced) {
            throw new EmailNotVerifiedError();
          }

          void User.updateOne(
            { _id: user._id },
            { $set: { lastLoginAt: new Date() } }
          )
            .exec()
            .catch(() => {});

          return {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
          };
        } catch (error) {
          if (error instanceof EmailNotVerifiedError) {
            throw error;
          }
          return null;
        }
      },
    }),
  ],
});
