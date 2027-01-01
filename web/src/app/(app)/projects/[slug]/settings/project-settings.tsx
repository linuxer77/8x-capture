"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Confirm } from "@/components/confirm";
import { api, type Project } from "@/lib/api";
import { ProjectForm, type ProjectInput } from "../../project-form";

/** Its name, areas and people. Only for whoever manages it. */
export function ProjectSettings({ project }: { project: Project }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const path = { params: { path: { slug: project.slug } } };

  async function save(input: ProjectInput) {
    setSaved(false);
    const { data, error } = await api.PUT("/v1/projects/{slug}", { ...path, body: input });
    if (!data) return error.message;
    setSaved(true);
    router.refresh();
  }

  async function remove() {
    const { error, response } = await api.DELETE("/v1/projects/{slug}", path);
    if (error && response.status !== 404) return error.message;
    router.push("/projects");
    router.refresh();
  }

  return (
    <div className="max-w-[36rem]">
      <h1 className="sr-only">Settings of {project.name}</h1>
      <div className="card p-5">
        <ProjectForm
          organizationId={project.workspace_id}
          project={project}
          action="Save"
          cancel={
            <span role="status" className="mr-auto self-center text-text-2">
              {saved && "Saved"}
            </span>
          }
          onSave={save}
        />
      </div>
      <div className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-medium">Delete this project</h2>
          <p className="mt-0.5 text-small font-normal text-text-2">Its issues and comments go too. The videos stay.</p>
        </div>
        <Confirm action="Delete project" doing="Deleting…" title={`Delete ${project.name}?`} onConfirm={remove}>
          Its issues and comments are deleted for everyone. The videos stay with the people who made them.
        </Confirm>
      </div>
    </div>
  );
}
