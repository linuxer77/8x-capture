import { BugIcon, ChatCircleIcon, CheckIcon, LinkSimpleIcon } from "@phosphor-icons/react/ssr";

const shown = "transition-[opacity,translate,scale] duration-500 ease-out motion-reduce:transition-opacity";
const row = "flex items-center justify-between";

/** A drawing of one recording. Every step leaves something on it, so it's finished by the last one. */
export function OneRecording({ step }: { step: number }) {
  const from = (first: number) => (step >= first ? "" : "translate-y-1.5 scale-95 opacity-0");
  return (
    <div className="flex h-(--card) flex-col overflow-hidden rounded-panel bg-surface text-[0.75rem] leading-none text-text-2 ring-1 ring-line-strong ring-inset">
      <div className="relative flex min-h-0 flex-1 flex-col justify-evenly px-4 py-1">
        <div className={row}>
          <span className="text-text">Checkout</span>
          <span className={`flex items-center gap-1.5 font-mono text-[0.6875rem] ${shown} ${step > 0 ? "opacity-0" : ""}`}>
            <span className="size-1.5 animate-pulse rounded-full bg-record motion-reduce:animate-none" />
            REC
          </span>
        </div>
        <div className={row}>
          <span>Customer</span>
          <span className="relative">
            <span className={`transition-[filter] duration-500 ${step >= 3 ? "blur-[5px]" : ""}`}>ada@example.com</span>
            <span
              className={`absolute -inset-x-1.5 -inset-y-1 rounded-small ring-1 transition-opacity duration-500 ring-(--tone) ${step === 3 ? "" : "opacity-0"}`}
            />
          </span>
        </div>
        <div className={row}>
          <span>Subtotal</span>
          <span>$60.00</span>
        </div>
        <div className={row}>
          <span>Discount</span>
          <span>−$18.00</span>
        </div>
        <div className={`${row} text-text`}>
          <span>Total</span>
          <span className="relative">
            $60.00
            <span
              className={`absolute -inset-x-1.5 -inset-y-1 rounded-small ring-1 transition-opacity duration-500 ring-(--tone) ${step === 1 ? "" : "opacity-0"}`}
            />
          </span>
        </div>

        <span
          className={`absolute top-2 right-3 flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1.5 text-[0.6875rem] text-text ring-1 ring-line-strong ${shown} ${from(4)}`}
        >
          <LinkSimpleIcon aria-hidden size={14} className="text-(--tone)" />
          Link copied
        </span>
        <span
          className={`absolute right-16 bottom-1.5 flex items-center gap-1.5 rounded-control rounded-br-none bg-raised px-2.5 py-2 text-text ring-1 ring-line-strong ${shown} ${step === 5 ? "" : from(7)}`}
        >
          <ChatCircleIcon aria-hidden size={14} className="text-(--tone)" />
          Should be $42
        </span>
        <div
          className={`absolute inset-x-2 top-2 bottom-0 flex flex-col justify-evenly rounded-control bg-raised px-3 ring-1 ring-line-strong ${shown} ${from(6)}`}
        >
          {[
            ["Discount doesn’t update the total", ""],
            ["Take $18 off in the total", "0:12"],
            ["Test a cart with a discount", "0:19"],
          ].map(([text, at], index) => (
            <span key={text} className={`flex items-center gap-2 ${index ? "" : "text-text"}`}>
              {index > 0 && <CheckIcon aria-hidden size={14} className="shrink-0 text-(--tone)" />}
              <span className="min-w-0 flex-1 truncate">{text}</span>
              <span className="font-mono text-[0.6875rem]">{at}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative mx-4 h-9 shrink-0 border-t border-line">
        <span className="absolute inset-x-0 top-1/2 h-1 overflow-hidden rounded-full bg-raised">
          <span
            className={`absolute inset-0 origin-left bg-text-3 transition-transform duration-1000 ease-out motion-reduce:transition-none ${step >= 0 ? "" : "scale-x-0"}`}
          />
          {/* What's cut off at both ends. */}
          <span className={`absolute inset-y-0 left-0 bg-surface transition-[width] duration-700 ease-out ${step >= 2 ? "w-[14%]" : "w-0"}`} />
          <span className={`absolute inset-y-0 right-0 bg-surface transition-[width] duration-700 ease-out ${step >= 2 ? "w-[22%]" : "w-0"}`} />
        </span>
        {[step >= 2 ? "left-[14%]" : "left-0", step >= 2 ? "left-[78%]" : "left-full"].map((place, index) => (
          <span
            key={index}
            className={`absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-[calc(50%-2px)] rounded-full transition-[left,opacity] duration-700 ease-out ${place} ${step === 2 ? "bg-(--tone)" : "bg-text-2"} ${step >= 2 ? "" : "opacity-0"}`}
          />
        ))}
        <span
          className={`absolute top-1/2 left-[46%] grid size-5 -translate-x-1/2 -translate-y-[calc(50%-2px)] place-items-center rounded-full bg-raised ring-1 ring-line-strong ${step === 1 ? "text-(--tone)" : "text-text"} transition-[opacity,scale] duration-500 ease-out ${step >= 1 ? "" : "scale-90 opacity-0"}`}
        >
          <BugIcon aria-hidden size={12} />
        </span>
      </div>
    </div>
  );
}
