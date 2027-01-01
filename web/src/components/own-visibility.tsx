"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { backdrop, panel } from "@/components/panel";
import { PasswordField } from "@/components/text-field";
import { VisibilityIcon, visibilityLabels } from "@/components/visibility-choice";
import { api, type OwnVideo, type Visibility } from "@/lib/api";

type OwnVisibilityProps = { video: OwnVideo; onChanged: (video: OwnVideo) => void };

const NOT_SAVED = "That wasn’t saved. Try again.";

/** Shows the new choice at once, and goes back if the server didn't accept it. */
export function OwnVisibility({ video, onChanged }: OwnVisibilityProps) {
  const [wanted, setWanted] = useState<Visibility>();
  const [problem, setProblem] = useState<string>();
  const [asking, setAsking] = useState(false);
  const value = wanted ?? video.visibility;
  const items: { value: Visibility | "change"; label: string }[] = [
    ...(["link", "password", "private"] as const).map((value) => ({ value, label: value === "private" && video.in_issue ? "Only you and its project" : visibilityLabels[value] })),
    ...(video.visibility === "password" ? [{ value: "change" as const, label: "Change password…" }] : []),
  ];

  /** Returns what went wrong, if anything did. */
  async function save(visibility: Visibility, password?: string) {
    const { data, error } = await api
      .PATCH("/v1/videos/{id}", { params: { path: { id: video.id } }, body: { visibility, password } })
      .catch(() => ({ data: undefined, error: undefined }));
    if (!data) return error?.message ?? NOT_SAVED;
    onChanged(data);
  }

  async function choose(next: Visibility | "change") {
    setProblem(undefined);
    if (next === "password" || next === "change") return setAsking(true);
    setWanted(next);
    if (await save(next)) setProblem(NOT_SAVED);
    setWanted(undefined);
  }

  async function setPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    const failure = await save("password", password);
    setProblem(failure);
    if (!failure) setAsking(false);
  }

  const changing = video.visibility === "password";
  return (
    <div>
      <Choice<Visibility | "change">
        label="Who can watch"
        value={value}
        items={items}
        onChange={(next) => void choose(next)}
        disabled={!!wanted}
        icon={<VisibilityIcon value={value} />}
      />
      {problem && !asking && (
        <p role="alert" className="mt-2 text-small text-danger">
          {problem}
        </p>
      )}
      <Dialog
        open={asking}
        onOpenChange={(open) => {
          setAsking(open);
          setProblem(undefined);
        }}
      >
        <DialogBackdrop className={backdrop} />
        <DialogContent className={panel}>
          <DialogTitle className="text-title-3">{changing ? "Change the password" : "Set a password"}</DialogTitle>
          <DialogDescription className="mt-2 text-text-2">
            {changing
              ? "Everyone who used the old one has to enter the new one."
              : "People need the link and this password. Until they enter it, they can’t see the title or the video."}
          </DialogDescription>
          <form onSubmit={(event) => void setPassword(event)} className="mt-5">
            <PasswordField
              name="password"
              label="Password"
              isNew
              minLength={6}
              invalidMessage="Use at least 6 characters."
              serverError={problem}
              onEdit={() => setProblem(undefined)}
              hint="We can’t show it to you again, so keep a copy."
            />
            <div className="mt-6 flex justify-end gap-3">
              <DialogClose render={<Button />}>Cancel</DialogClose>
              <Button type="submit" variant="primary">
                Save password
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
