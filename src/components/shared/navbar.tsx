import { auth, signOut } from "@/auth";
import { NavbarClient } from "./navbar-client";

export async function Navbar() {
  const session = await auth();

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/sign-in" });
  }

  return (
    <NavbarClient
      user={
        session?.user
          ? {
              id: session.user.id,
              name: session.user.name,
              image: session.user.image,
            }
          : null
      }
      signOutAction={handleSignOut}
    />
  );
}
