import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getSession, homeFor } from "@/lib/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getSession();
  if (user) redirect(homeFor(user.role));

  return (
    <main className="mx-auto flex w-full max-w-narrow flex-1 flex-col justify-center gap-6 px-4 py-10">
      <p className="text-center text-xl font-semibold">Returns inspection</p>
      <Card className="p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-semibold">Sign in</h1>
        <LoginForm />
      </Card>
    </main>
  );
}
