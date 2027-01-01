"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@ui-sdk/react/dialog";
import { PlusIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { backdrop, panel } from "@/components/panel";
import { TextField } from "@/components/text-field";
import { api, type WorkspaceSummary } from "@/lib/api";
import { ProjectForm, type ProjectInput } from "./project-form";

export function NewProject({ organizations }: { organizations: WorkspaceSummary[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id);

  async function create(input: ProjectInput, form: FormData) {
    let id = organizationId;
    if (!id) {
      const made = await api.POST("/v1/workspaces", { body: { name: String(form.get("organization")) } });
      if (!made.data) return made.error.message;
      id = made.data.id;
      // If the project fails, trying again uses the one that's there now.
      setOrganizationId(id);
    }
    const { data, error } = await api.POST("/v1/projects", {
      body: { ...input, workspace_id: id, areas: input.areas.map(({ name }) => name) },
    });
    if (!data) return error.message;
    setOpen(false);
    router.push(`/projects/${data.slug}`);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="primary" />}>
        <PlusIcon aria-hidden size={16} />
        New project
      </DialogTrigger>
      <DialogBackdrop className={backdrop} />
      <DialogContent className={`${panel} max-h-[calc(100dvh-2rem)] overflow-y-auto`}>
        <DialogTitle className="mb-5 text-title-3">New project</DialogTitle>
        <ProjectForm
          organizationId={organizationId}
          action="Create project"
          cancel={<DialogClose render={<Button />}>Cancel</DialogClose>}
          onSave={create}
        >
          {!organizationId && (
            <TextField
              name="organization"
              label="Organization"
              autoComplete="organization"
              maxLength={60}
              invalidMessage="Enter your team’s or company’s name."
              onEdit={() => {}}
            />
          )}
          {organizations.length > 1 && (
            <div>
              <p aria-hidden className="mb-2 text-small">
                Organization
              </p>
              <div className="[&_[role=combobox]]:w-full">
                <Choice
                  label="Organization"
                  value={organizationId}
                  onChange={setOrganizationId}
                  items={organizations.map(({ id, name }) => ({ value: id, label: name }))}
                />
              </div>
            </div>
          )}
        </ProjectForm>
      </DialogContent>
    </Dialog>
  );
}
