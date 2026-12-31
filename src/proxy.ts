import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

const publicRoutes = [
  "/",
  "/projects",
  "/communities",
  "/about",
  "/how-it-works",
  "/pricing",
  "/sign-in",
  "/sign-up",
  "/verify-email",
];

const publicPrefixes = ["/projects/", "/communities/", "/api/", "/invite/", "/images/"];

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;

  const isPublicRoute =
    publicRoutes.includes(nextUrl.pathname) ||
    publicPrefixes.some((prefix) => nextUrl.pathname.startsWith(prefix));

  if (!isLoggedIn && !isPublicRoute) {
    const signInUrl = new URL("/sign-in", nextUrl);
    signInUrl.searchParams.set("callbackUrl", nextUrl.pathname + nextUrl.search);
    return Response.redirect(signInUrl);
  }
});

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon\\.ico|images/|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|mp4|webm|woff|woff2)$).*)",
  ],
};
