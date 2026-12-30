import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { safeNext, withNext } from "@/lib/next-path";
import { getUser, hasGithub } from "@/lib/server-api";
import { AuthForm } from "./auth-form";
import { GithubButton } from "./github-button";

const notices: Record<string, string> = {
  github_cancelled: "GitHub sign-in was cancelled. You can try again or use your email.",
  github_expired: "That GitHub sign-in took too long or was opened in another browser. Try again.",
  github_no_email: "Your GitHub account has no verified email. Verify one on GitHub, or sign up with your email.",
  github_email_taken: "This email already has an account with a password. Sign in with that password instead.",
  github_unavailable: "GitHub sign-in didn’t work. Try again, or use your email.",
};

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function AuthPage({ mode, search }: { mode: "sign-in" | "sign-up"; search: Search }) {
  const params = await search;
  const next = safeNext(params.next);
  // If the API is down the form still shows, and says so when it is sent.
  const [user, github] = await Promise.all([
    getUser().catch(() => null),
    hasGithub().catch(() => false),
  ]);
  if (user) redirect(next as Route);

  const isNew = mode === "sign-up";
  const notice = notices[String(params.error)];
  return (
    <>
      {notice && (
        <p role="status" className="mb-6 text-text-2">
          {notice}
        </p>
      )}
      {github && <GithubButton next={next} />}
      <AuthForm mode={mode} next={next} />
      <p className="mt-6 text-text-2">
        {isNew ? "Already have an account? " : "New here? "}
        <Link href={withNext(isNew ? "/sign-in" : "/sign-up", next) as Route} className="text-link text-text">
          {isNew ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}
