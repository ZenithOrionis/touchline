import { redirect } from "next/navigation";
import { getPendingOAuthCookie } from "@/lib/auth";
import { GoogleOnboardingClient } from "@/components/auth/GoogleOnboardingClient";

export const dynamic = "force-dynamic";

export default async function CompleteGoogleSignupPage() {
  const pending = await getPendingOAuthCookie();
  if (!pending) {
    redirect("/signup");
  }

  return (
    <GoogleOnboardingClient
      email={pending.email}
      suggestedName={pending.name}
    />
  );
}
