import { notFound, redirect } from "next/navigation";
import { withNext } from "@/lib/next-path";
import { getIssues, getProject } from "@/lib/server-api";

/** The project and its issues, for someone who may see them. Anyone else signs in, or is told there's nothing. */
export async function openProject(params: Promise<{ slug: string }>, page = "") {
  const { slug } = await params;
  const [project, issues] = await Promise.all([getProject(slug), getIssues(slug)]);
  if (project === "signed-out" || issues === "signed-out") redirect(withNext("/sign-in", `/projects/${slug}${page}`));
  if (!project || !issues) notFound();
  return { project, issues };
}
