import type { Bookmark, Line, Plan } from "@/lib/api";
import { clock } from "@/lib/format";

/** Captions in the format browsers read. */
export function toCaptions(lines: Line[]) {
  const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23);
  const plain = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const cues = lines.map(({ id, start_ms, end_ms, text }) => {
    // At the moment one ends and the next begins, Chrome would show both.
    const end = Math.max(start_ms, end_ms - 2) + 1;
    return `${id}\n${stamp(start_ms)} --> ${stamp(end)}\n${plain(text)}`;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

const names = { bug: "Bug", change: "Change", decision: "Decision" };
const at = (ms: number, link: string) => `[${clock(ms)}](${link}?t=${Math.floor(ms / 1000)})`;

/** What was said and marked, in order. `link` is where the video is. */
export function transcriptMarkdown(title: string, lines: Line[], bookmarks: Bookmark[], link: string) {
  const moments = [
    ...lines.map(({ start_ms, text }) => ({ ms: start_ms, text })),
    ...bookmarks.map(({ at_ms, label, note }) => ({ ms: at_ms, text: `**${names[label]}${note && `: ${note}`}**` })),
  ].sort((a, b) => a.ms - b.ms);
  return `# ${title}\n\nVideo: ${link}\n\n${moments.map(({ ms, text }) => `- ${at(ms, link)} ${text}`).join("\n")}\n`;
}

/** The plan for an issue or a coding agent. `link` is where the video is. */
export function toMarkdown(title: string, plan: Plan, link: string) {
  const moments = (times: number[]) =>
    times.map((ms) => at(ms, link)).join(", ");
  const list = (heading: string, items: string[], mark: string) =>
    items.length ? [`## ${heading}`, items.map((item) => `${mark} ${item}`).join("\n")] : [];
  const steps = plan.steps.map(
    ({ title, detail, evidence }, index) =>
      `${index + 1}. **${title}**${detail && `\n   ${detail.replaceAll("\n", "\n   ")}`}${evidence.length ? `\n   Seen at ${moments(evidence)}` : ""}`,
  );
  return [
    `# ${title}`,
    plan.goal,
    ...(steps.length ? ["## Steps", steps.join("\n")] : []),
    ...list("Done when", plan.acceptance_checks, "- [ ]"),
    ...list("Open questions", plan.open_questions, "-"),
    `Video: ${link}`,
  ].join("\n\n");
}
