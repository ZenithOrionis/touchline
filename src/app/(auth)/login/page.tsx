import { redirect } from "next/navigation";
import { getCurrentUser, getDefaultHomeForRole } from "@/lib/auth";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultHomeForRole(user.role));
  }
  return <LoginClient />;
}
