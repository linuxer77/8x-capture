"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { TimerIcon } from "@phosphor-icons/react/ssr";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { useLocal } from "@/components/local-time";
import { backdrop, panel } from "@/components/panel";
import { api, type OwnVideo } from "@/lib/api";
import { until } from "@/lib/format";

const HOURS = { "1": "In 1 hour", "24": "In 24 hours", "168": "In 7 days" };
type Option = "current" | "never" | "date" | keyof typeof HOURS;

type ExpiryProps = { video: OwnVideo; onChanged: (video: OwnVideo) => void };

/** When a video stops working and is deleted. */
export function Expiry({ video, onChanged }: ExpiryProps) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { expires_at } = video;
  const text = useLocal(() => (expires_at ? `Expires ${until(Date.parse(expires_at))}` : ""));
  const items: { value: Option; label: string }[] = [
    ...(expires_at ? [{ value: "current" as const, label: text }] : []),
    { value: "never", label: "Never expires" },
    ...(["1", "24", "168"] as const).map((value) => ({ value, label: HOURS[value] })),
    { value: "date", label: "On a date…" },
  ];

  async function save(body: { hours?: number; at?: string }) {
    setBusy(true);
    const { data, error } = await api
      .PUT("/v1/videos/{id}/expiry", { params: { path: { id: video.id } }, body })
      .catch(() => ({ data: undefined, error: undefined }));
    setBusy(false);
    setProblem(data ? undefined : (error?.message ?? "That wasn’t saved. Try again."));
    if (data) onChanged(data);
    return Boolean(data);
  }

  function choose(next: Option) {
    setProblem(undefined);
    if (next === "date") setAsking(true);
    else if (next === "never") void save({});
    else if (next !== "current") void save({ hours: Number(next) });
  }

  async function setDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const at = new Date(String(new FormData(event.currentTarget).get("at")));
    if (Number.isNaN(at.getTime())) return setProblem("Choose a date and a time.");
    if (await save({ at: at.toISOString() })) setAsking(false);
  }

  return (
    <div>
      <Choice<Option>
        label="When it expires"
        value={expires_at ? "current" : "never"}
        items={items}
        onChange={choose}
        disabled={busy && !asking}
        icon={<TimerIcon aria-hidden size={16} className="shrink-0 text-text-2" />}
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
          <DialogTitle className="text-title-3">Choose when it expires</DialogTitle>
          <DialogDescription className="mt-2 text-text-2">
            The link stops working then, and we delete the video with everything written about it. The original on
            your computer stays.
          </DialogDescription>
          <form noValidate onSubmit={(event) => void setDate(event)} className="mt-5">
            <label className="block">
              <span className="mb-2 block text-small">Date and time</span>
              <input
                type="datetime-local"
                name="at"
                required
                aria-invalid={problem ? true : undefined}
                onChange={() => setProblem(undefined)}
                className="h-11 w-full rounded-control bg-canvas px-3 text-base ring-1 ring-inset ring-control-line hover:ring-text-2 focus:outline-none focus:ring-2 focus:ring-text aria-invalid:ring-danger sm:text-body"
              />
            </label>
            {problem && (
              <p role="alert" className="mt-2 text-small text-danger">
                {problem}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <DialogClose render={<Button />}>Cancel</DialogClose>
              <Button type="submit" variant="primary" aria-disabled={busy}>
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
