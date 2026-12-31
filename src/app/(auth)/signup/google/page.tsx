import { redirect } from "next/navigation";
import { getCurrentUser, getPendingOAuthCookie } from "@/lib/auth";
import { GoogleOnboardingClient } from "@/components/auth/GoogleOnboardingClient";

export const dynamic = "force-dynamic";

export default async function CompleteGoogleSignupPage() {
  const pending = await getPendingOAuthCookie();
  if (!pending) {
    const currentUser = await getCurrentUser();
    if (currentUser) {
      if (currentUser.role === "GUARDIAN") redirect("/guardian");
      if (currentUser.role === "CLUB_ADMIN") redirect("/club/edit");
      if (currentUser.role === "PLATFORM_ADMIN") redirect("/admin");
      redirect("/profile/edit");
    }
    redirect("/signup");
  }

  return (
    <GoogleOnboardingClient
      email={pending.email}
      suggestedName={pending.name}
    />
  );
}
