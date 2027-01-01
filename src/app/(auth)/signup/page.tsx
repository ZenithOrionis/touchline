import { redirect } from "next/navigation";
import { getCurrentUser, getDefaultHomeForRole } from "@/lib/auth";
import { SignupClient } from "@/components/auth/SignupClient";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultHomeForRole(user.role));
  }
  return <SignupClient />;
}
