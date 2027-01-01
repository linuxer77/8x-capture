import { DetectiveIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/button";
import { Toggle } from "@/components/toggle";
import type { Edits } from "@/lib/edits";
import type { Found } from "@/lib/find/find";
import { exactTime } from "@/lib/format";
import type { Finding } from "./use-find";

const kinds: Record<Found["kind"], string> = {
  ...{ email: "Email", key: "Key", password: "Password", card: "Card number", phone: "Phone number" },
  ...{ account: "Bank account", code: "QR code", other: "Private detail" },
};

type PrivateDetailsProps = {
  finding?: Finding;
  edits: Edits;
  onStart: () => void;
  onCancel: () => void;
  onClose: () => void;
  onSeek: (time: number) => void;
  commit: (edits: Edits) => void;
};

export function PrivateDetails({ finding, edits, onStart, onCancel, onClose, onSeek, commit }: PrivateDetailsProps) {
  if (finding?.state === "looking") {
    const percent = Math.floor(finding.share * 100);
    return (
      <div>
        <div className="flex items-baseline justify-between text-small">
          <span>{percent ? "Looking through the video" : "Getting ready"}</span>
          <span className="font-mono text-text-2 tabular-nums">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Looking for private details"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-1 overflow-hidden rounded-full bg-line-strong"
        >
          <div
            style={{ transform: `scaleX(${finding.share})` }}
            className="size-full prism-line origin-left transition-transform duration-(--dur-base)"
          />
        </div>
        <Note>Keep this page open. If you share before it’s done, what it finds won’t be hidden.</Note>
        <Button className="mt-3" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    );
  }

  const find = (label: string) => (
    <Button className="w-full" onClick={onStart}>
      <DetectiveIcon aria-hidden size={16} />
      {label}
    </Button>
  );
  if (finding?.state === "failed") {
    return (
      <div>
        <p role="alert" className="mb-3 text-small text-danger">
          The search stopped. Nothing was changed. Close other tabs if this computer is low on memory, then try again.
        </p>
        {find("Try again")}
      </div>
    );
  }
  if (finding?.state === "done" && !finding.found.length) {
    return (
      <div>
        <p role="status">Nothing found.</p>
        <Note>It can miss things. Watch the video yourself before you share it.</Note>
        <Button className="mt-3" onClick={onClose}>
          Done
        </Button>
      </div>
    );
  }
  if (finding?.state === "done") {
    const hidden = new Set(edits.masks.map(({ id }) => id));
    const isHidden = ({ masks }: Found) => masks.some(({ id }) => hidden.has(id));
    return (
      <div>
        <p role="status">
          Found {finding.found.length} and hid {finding.found.length === 1 ? "it" : "them"}. Switch off what’s fine to
          show.
        </p>
        <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto border-y border-line">
          {finding.found.map((one) => (
            <li key={one.id} className="flex items-center gap-3">
              <button
                type="button"
                title={one.text}
                onClick={() => onSeek((one.masks[0].start + one.masks[0].end) / 2)}
                className="min-w-0 flex-1 py-2.5 text-left hover:text-text-2"
              >
                <span className="block truncate font-mono text-small">{one.kind === "code" ? "QR code" : one.text}</span>
                <span className="block text-small text-text-2">
                  {one.kind !== "code" && `${kinds[one.kind]}, `}
                  <span className="font-mono">{exactTime(one.masks[0].start)}</span>
                </span>
              </button>
              <label className="grid min-h-11 place-items-center pr-0.5">
                <span className="sr-only">Hide {one.text}</span>
                <Toggle
                  checked={isHidden(one)}
                  onChange={(hide) => {
                    const own = new Set(one.masks.map(({ id }) => id));
                    const others = edits.masks.filter(({ id }) => !own.has(id));
                    commit({ ...edits, masks: hide ? [...others, ...one.masks] : others });
                  }}
                />
              </label>
            </li>
          ))}
        </ul>
        <Note>It can miss things. Watch the video yourself before you share it.</Note>
        <Button className="mt-3" onClick={onClose}>
          Done
        </Button>
      </div>
    );
  }
  return (
    <div>
      {find("Find private details")}
      <Note>
        Looks for emails, keys, passwords and names, and hides them. The video stays on this computer. It can miss
        things, so check it yourself too.
      </Note>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-small font-normal text-text-2">{children}</p>;
}
