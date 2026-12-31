import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import bcrypt from "bcryptjs";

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
        if (!credentials?.email || !credentials?.password) return null;
        try {
          await connectDB();
          const email = String(credentials.email).trim().toLowerCase();
          const password = String(credentials.password);
          const user = await User.findOne({ email });
          if (!user || !user.password) return null;
          const valid = await bcrypt.compare(password, user.password);
          if (!valid) return null;

          const verificationEnforced =
            Boolean(process.env.RESEND_API_KEY?.trim()) &&
            user.requiresEmailVerification === true &&
            !user.emailVerified;

          if (verificationEnforced) {
            throw new EmailNotVerifiedError();
          }

          return {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            image: user.avatar,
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
