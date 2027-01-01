import { CheckCircleIcon, RadioButtonIcon } from "@phosphor-icons/react/ssr";

/** Open or completed, as a sign beside a title. */
export function IssueState({ done }: { done: boolean }) {
  const Icon = done ? CheckCircleIcon : RadioButtonIcon;
  return (
    <Icon
      role="img"
      aria-label={done ? "Completed" : "Open"}
      size={18}
      weight="duotone"
     
      className={`shrink-0 ${done ? "text-done" : "text-success"}`}
    />
  );
}
