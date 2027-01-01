"use client";

import { ArrowUpRightIcon, PencilSimpleIcon, RectangleIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { Button } from "@/components/button";
import type { DrawingTool } from "@/lib/edits";

export const drawingNames: Record<DrawingTool, string> = { pen: "Pen", arrow: "Arrow", box: "Box" };
const icons = { pen: PencilSimpleIcon, arrow: ArrowUpRightIcon, box: RectangleIcon };
/** Ink, chosen to stand out on any page. */
const colors = { Red: "#ff3b30", Yellow: "#ffd60a", Blue: "#2f7bff" };

export type Ink = { tool: DrawingTool; color: string };
export const firstInk: Ink = { tool: "arrow", color: colors.Red };

export function DrawingIcon({ tool }: { tool: DrawingTool }) {
  const Icon = icons[tool];
  return <Icon aria-hidden size={16} className="shrink-0" />;
}

/** Takes the place of Play while someone draws on the picture. */
type DrawToolsProps = {
  ink: Ink;
  onChange: (change: Partial<Ink>) => void;
  onDone: () => void;
  /** More tools, between the colours and Done. */
  children?: ReactNode;
};

export function DrawTools({ ink, onChange, onDone, children }: DrawToolsProps) {
  return (
    <div role="group" aria-label="Drawing" className="mr-auto flex items-center gap-1">
      {(Object.keys(icons) as DrawingTool[]).map((tool) => (
        <Pick key={tool} name={drawingNames[tool]} pressed={ink.tool === tool} onClick={() => onChange({ tool })}>
          <DrawingIcon tool={tool} />
        </Pick>
      ))}
      <span aria-hidden className="mx-1.5 h-5 w-px bg-line-strong" />
      {Object.entries(colors).map(([name, color]) => (
        <Pick key={name} name={name} pressed={ink.color === color} ring onClick={() => onChange({ color })}>
          <span
            className={`size-3.5 rounded-full ring-offset-2 ring-offset-canvas ${ink.color === color ? "ring-2 ring-text" : ""}`}
            style={{ background: color }}
          />
        </Pick>
      ))}
      {children}
      <Button className="ml-2" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

type PickProps = {
  name: string;
  pressed?: boolean;
  /** Shows that it's pressed by itself. */
  ring?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

export function Pick({ name, pressed, ring, disabled, onClick, children }: PickProps) {
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`press grid size-9 place-items-center rounded-control hover:bg-raised disabled:opacity-40 pointer-coarse:size-11 ${
        ring ? "" : "aria-pressed:bg-text aria-pressed:text-canvas"
      }`}
    >
      {children}
    </button>
  );
}
