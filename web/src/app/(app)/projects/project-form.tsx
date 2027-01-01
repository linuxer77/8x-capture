"use client";

import { PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { TextField } from "@/components/text-field";
import { api, NO_CONNECTION, type Project } from "@/lib/api";

export type ProjectInput = {
  name: string;
  areas: { id?: string; name: string }[];
  everyone: boolean;
  people: string[];
};

type ProjectFormProps = {
  /** Whose members can be chosen. Missing while there is no organization yet. */
  organizationId?: string;
  /** The one being changed. */
  project?: Project;
  action: string;
  cancel: ReactNode;
  /** More questions, above the rest. */
  children?: ReactNode;
  /** Returns what went wrong, if anything did. */
  onSave: (input: ProjectInput, form: FormData) => Promise<string | undefined>;
};

const access = [
  { value: "everyone", label: "Everyone in the organization" },
  { value: "chosen", label: "Only people you choose" },
];

export function ProjectForm({ organizationId, project, action, cancel, children, onSave }: ProjectFormProps) {
  const [areas, setAreas] = useState(() =>
    (project?.areas ?? [{ name: "Frontend" }, { name: "Backend" }]).map((area, key) => ({ ...area, key })),
  );
  const [nextKey, setNextKey] = useState(areas.length);
  const [everyone, setEveryone] = useState(project?.everyone ?? true);
  const [people, setPeople] = useState<string[]>(() => (project?.everyone ? [] : project?.people.map(({ id }) => id)) ?? []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function save(form: FormData) {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    const input = {
      name: String(form.get("name")),
      areas: areas.filter(({ name }) => name.trim()).map(({ name, ...area }) => ({ id: "id" in area ? area.id : undefined, name })),
      everyone,
      people: everyone ? [] : people,
    };
    setProblem(await onSave(input, form).catch(() => NO_CONNECTION));
    setBusy(false);
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save(new FormData(event.currentTarget));
      }}
    >
      {children}
      <TextField
        name="name"
        label="Project name"
        autoComplete="off"
        maxLength={60}
        defaultValue={project?.name}
        invalidMessage="Enter a name."
        onEdit={() => setProblem(undefined)}
      />
      <fieldset>
        <legend className="mb-2 text-small">Areas</legend>
        <ul className="flex flex-wrap gap-2">
          {areas.map(({ key, name }, index) => (
            <li
              key={key}
              className="flex h-10 items-center rounded-control bg-canvas ring-1 ring-inset ring-control-line focus-within:ring-2 focus-within:ring-text pointer-coarse:h-11"
            >
              <input
                aria-label={`Area ${index + 1}`}
                value={name}
                maxLength={30}
                size={Math.max(6, name.length)}
                autoComplete="off"
                autoFocus={!name}
                onChange={(event) =>
                  setAreas(areas.map((area) => (area.key === key ? { ...area, name: event.target.value } : area)))
                }
                className="h-full min-w-0 bg-transparent pl-3 text-base outline-none sm:text-body"
              />
              <button
                type="button"
                aria-label={`Remove ${name || "area"}`}
                onClick={() => setAreas(areas.filter((area) => area.key !== key))}
                className="grid h-full w-9 place-items-center rounded-control text-text-2 hover:text-text"
              >
                <XIcon aria-hidden size={14} />
              </button>
            </li>
          ))}
          {areas.length < 12 && (
            <li>
              <Button
                variant="quiet"
                className="px-3"
                onClick={() => {
                  setAreas([...areas, { key: nextKey, name: "" }]);
                  setNextKey(nextKey + 1);
                }}
              >
                <PlusIcon aria-hidden size={16} />
                Add
              </Button>
            </li>
          )}
        </ul>
      </fieldset>
      {organizationId && (
        <div>
          <p aria-hidden className="mb-2 text-small">
            Who can open it
          </p>
          <div className="[&_[role=combobox]]:w-full">
            <Choice
              label="Who can open it"
              value={everyone ? "everyone" : "chosen"}
              onChange={(next) => setEveryone(next === "everyone")}
              items={access}
            />
          </div>
          {!everyone && <People key={organizationId} organizationId={organizationId} chosen={people} onChange={setPeople} />}
        </div>
      )}
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      <div className="mt-1 flex justify-end gap-3">
        {cancel}
        <Button type="submit" variant="primary" aria-disabled={busy}>
          {busy ? "Saving…" : action}
        </Button>
      </div>
    </form>
  );
}

type PeopleProps = { organizationId: string; chosen: string[]; onChange: (chosen: string[]) => void };

function People({ organizationId, chosen, onChange }: PeopleProps) {
  const [members, setMembers] = useState<{ id: string; name: string; you: boolean; owner: boolean }[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    void api
      .GET("/v1/workspaces/{id}", { params: { path: { id: organizationId } } })
      .then(({ data, error }) => (data ? setMembers(data.members) : setProblem(error.message)))
      .catch(() => setProblem(NO_CONNECTION));
  }, [organizationId]);

  // Whoever manages it always has access, so there's nothing to choose.
  const others = members?.filter(({ you, owner }) => !you && !owner);
  return (
    <div className="mt-3">
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      {others?.length === 0 && (
        <p className="text-text-2">Nobody else is in the organization yet. Invite people from its page.</p>
      )}
      {!!others?.length && (
        <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-control bg-canvas py-1 ring-1 ring-line-strong">
          {others.map(({ id, name }) => (
            <li key={id}>
              <label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 hover:bg-raised pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  className="size-4 shrink-0"
                  checked={chosen.includes(id)}
                  onChange={(event) =>
                    onChange(event.target.checked ? [...chosen, id] : chosen.filter((other) => other !== id))
                  }
                />
                <span className="min-w-0 wrap-anywhere">{name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
