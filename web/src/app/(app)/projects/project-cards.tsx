import { CaretRightIcon, RadioButtonIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { ProjectTile } from "@/components/project-tile";
import { Tag } from "@/components/tag";
import type { ProjectSummary } from "@/lib/api";

/** One card for each, like repositories. `within` leaves out the organization, where it's known. */
export function ProjectCards({ projects, within }: { projects: ProjectSummary[]; within?: boolean }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map(({ slug, name, workspace_name, areas, open_issues, people }) => (
        <li key={slug} className="min-w-0">
          <Link
            href={`/projects/${slug}`}
            className="group flex h-full flex-col gap-5 rounded-panel bg-surface p-4 ring-1 ring-line transition-[background-color,box-shadow] duration-(--dur-fast) hover:bg-raised hover:ring-line-strong"
          >
            <span className="flex items-center gap-3">
              <ProjectTile slug={slug} name={name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{name}</span>
                {!within && <span className="block truncate text-small font-normal text-text-2">{workspace_name}</span>}
              </span>
              <CaretRightIcon aria-hidden size={16} className="shrink-0 text-text-3 group-hover:text-text" />
            </span>
            <span className="flex flex-1 flex-wrap content-start gap-1.5">
              {areas.map((area) => (
                <Tag key={area}>{area}</Tag>
              ))}
            </span>
            <span className="flex items-center gap-5 text-small font-normal text-text-2 tabular-nums">
              <span className="flex items-center gap-1.5">
                <RadioButtonIcon aria-hidden size={16} weight="duotone" className={open_issues ? "text-success" : ""} />
                {open_issues ? `${open_issues} open` : "Nothing open"}
              </span>
              <span className="flex items-center gap-1.5">
                <UsersThreeIcon aria-hidden size={16} weight="duotone" />
                {people === 1 ? "1 person" : `${people} people`}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
