import { ChatCircleIcon, PlayIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Initials } from "@/components/initials";
import { IssueState } from "@/components/issue-state";
import { LocalTime } from "@/components/local-time";
import { Poster } from "@/components/poster";
import { Tag } from "@/components/tag";
import type { IssueSummary } from "@/lib/api";

/** `across` names the project too, for a list with more than one. */
export function IssueRows({ issues, across }: { issues: IssueSummary[]; across?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {issues.map((issue) => (
        <li key={`${issue.project} ${issue.number}`}>
          <Link
            href={`/projects/${issue.project}/${issue.number}`}
            className="flex items-start gap-3 px-4 py-3.5 -outline-offset-2 transition-colors duration-(--dur-fast) hover:bg-raised"
          >
            <span className="pt-px">
              <IssueState done={issue.done} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="line-clamp-2 font-medium wrap-anywhere">{issue.title}</span>
                {issue.area_name && <Tag>{issue.area_name}</Tag>}
              </span>
              <span className="mt-1 block text-small font-normal text-text-2">
                {across && `${issue.project_name} `}#{issue.number} opened <LocalTime at={issue.created_at} /> by {issue.reporter_name}
              </span>
            </span>
            <span className="flex h-6 shrink-0 items-center gap-4 text-small text-text-2 max-sm:hidden">
              {issue.comments > 0 && (
                <span className="flex items-center gap-1.5 tabular-nums">
                  <ChatCircleIcon role="img" aria-label="Comments:" size={16} />
                  {issue.comments}
                </span>
              )}
              {!across && (
                <span className="w-6">
                  {issue.assignee_name && (
                    <span title={`Assigned to ${issue.assignee_name}`}>
                      <span className="sr-only">Assigned to {issue.assignee_name}</span>
                      <Initials small name={issue.assignee_name} />
                    </span>
                  )}
                </span>
              )}
            </span>
            {issue.share_id && <Thumbnail shareId={issue.share_id} poster={issue.has_poster} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Thumbnail({ shareId, poster }: { shareId: string; poster: boolean }) {
  return (
    <span className="relative grid aspect-video w-20 shrink-0 place-items-center self-center overflow-hidden rounded-small bg-raised ring-1 ring-line-strong">
      {poster && <Poster shareId={shareId} />}
      <span className="relative grid size-5 place-items-center rounded-full bg-black/65 text-white">
        <PlayIcon role="img" aria-label="Has a video" size={10} weight="fill" />
      </span>
    </span>
  );
}
