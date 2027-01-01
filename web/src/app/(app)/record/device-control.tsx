"use client";

import { MicrophoneIcon, MicrophoneSlashIcon, VideoCameraIcon, VideoCameraSlashIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { Choice } from "@/components/choice";
import { OFF, type useDevice } from "@/lib/recorder/use-device";

type Device = ReturnType<typeof useDevice>;
type DeviceControlProps = {
  name: "microphone" | "camera";
  device: Device;
  /** Shown beside the button while the device is on. */
  live?: ReactNode;
};

const icons = { microphone: [MicrophoneIcon, MicrophoneSlashIcon], camera: [VideoCameraIcon, VideoCameraSlashIcon] } as const;

/** One button that turns a device on and off, and the choice of which one while it's on. */
export function DeviceControl({ name, device, live }: DeviceControlProps) {
  const { state, choices, selected, choose, turnOn } = device;
  const on = selected !== OFF;
  const asking = state === "asking";
  const [On, Off] = icons[name];
  const Icon = on ? On : Off;
  return (
    <div className={`${on ? "min-w-0" : "shrink-0"} flex h-10 items-center rounded-control bg-raised ring-1 ring-inset ring-line-strong pointer-coarse:h-11`}>
      <button
        type="button"
        aria-label={`Turn ${on ? "off" : "on"} ${name}`}
        aria-disabled={asking || state === "blocked"}
        onClick={() => {
          if (asking || state === "blocked") return;
          void (on ? choose(OFF) : turnOn());
        }}
        className={`press flex h-full shrink-0 items-center gap-2 rounded-control px-3 hover:bg-[#222226] ${on ? "" : "text-text-2"}`}
      >
        <Icon aria-hidden size={16} />
        {!on && (asking ? "Waiting…" : `${name === "microphone" ? "Mic" : "Camera"} ${state === "blocked" ? "blocked" : "off"}`)}
      </button>
      {on && (
        <>
          {live}
          <span className="-ml-2 max-w-48 min-w-0 pr-2">
            <Choice
              plain
              label={name === "microphone" ? "Microphone" : "Which camera"}
              value={selected}
              items={choices.map(({ id, label }) => ({ value: id, label }))}
              onChange={(value) => void choose(value)}
            />
          </span>
        </>
      )}
    </div>
  );
}

/** What's wrong with a device, in words. */
export function DeviceMessage({ name, device, warning }: { name: string; device: Device; warning?: string }) {
  const message =
    device.state === "blocked"
      ? `Your browser is blocking the ${name}. Click the icon at the left of the address bar to allow it. You can also record without it.`
      : (device.problem ?? warning);
  return (
    <p role="status" className={message ? "text-small text-warning" : "sr-only"}>
      {message}
    </p>
  );
}
