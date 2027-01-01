import Image from "next/image";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { ProjectTile } from "@/components/project-tile";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { getProjects, getUser } from "@/lib/server-api";
import { AccountMenu } from "./account-menu";
import { Crumb, Places, PlacesOn, ProjectLink, SignInLink } from "./links";
import { Search } from "./search";
import { ShellState } from "./state";

/** Around every page inside: what there is on the left, and the page as a sheet beside it. */
export function Shell({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <ShellState wide={wide}>
      <Sidebar variant="inset">
        <SidebarHeader>
          <Link href="/" aria-label="8x Capture, home" className="flex h-10 items-center gap-2.5 rounded-small px-2 font-semibold text-text">
            <Image src="/mark.svg" alt="" width={24} height={24} priority unoptimized className="size-6" />
            8x Capture
          </Link>
          <Suspense>
            <SearchFor />
          </Suspense>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <nav aria-label="Main">
              <SidebarMenu>
                <Suspense fallback={<Places />}>
                  <PlacesOn />
                </Suspense>
              </SidebarMenu>
            </nav>
          </SidebarGroup>
          <Suspense>
            <Projects />
          </Suspense>
        </SidebarContent>
        <SidebarFooter>
          <Suspense fallback={<span className="h-13" />}>
            <Account />
          </Suspense>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0 md:ring-1 md:ring-line">
        <header className="flex h-14 shrink-0 items-center gap-2 px-3 sm:px-4">
          <SidebarTrigger className="size-9 text-text-2 hover:text-text pointer-coarse:size-11" />
          <Suspense>
            <Crumb />
          </Suspense>
          <div className="ml-auto">
            <Suspense>
              <Guest />
            </Suspense>
          </div>
        </header>
        {children}
      </SidebarInset>
    </ShellState>
  );
}

const person = () => getUser().catch(() => null);

/** Like repositories, under the organization they belong to. */
async function Projects() {
  const projects = await getProjects().catch(() => null);
  if (!projects || projects === "signed-out") return null;
  const organizations = Map.groupBy(projects, (project) => project.workspace_id);
  return [...organizations].map(([id, all]) => (
    <SidebarGroup key={id}>
      <SidebarGroupLabel render={<Link href={`/organizations/${id}`} className="hover:text-text" />}>
        <span className="truncate">{all[0].workspace_name}</span>
      </SidebarGroupLabel>
      <nav aria-label={`Projects in ${all[0].workspace_name}`}>
        <SidebarMenu>
          {all.map(({ slug, name }) => (
            <ProjectLink key={slug} slug={slug}>
              <ProjectTile small slug={slug} name={name} />
              <span className="truncate">{name}</span>
            </ProjectLink>
          ))}
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  ));
}

async function SearchFor() {
  return <Search signedIn={!!(await person())} />;
}

async function Account() {
  const user = await person();
  return user && <AccountMenu name={user.name} email={user.email} />;
}

async function Guest() {
  return (await person()) ? null : <SignInLink />;
}
