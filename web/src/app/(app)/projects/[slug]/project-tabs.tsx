"use client";

import { GearSixIcon, PlayIcon, RadioButtonIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { tab, tabCount, tabs } from "@/components/tab";

type ProjectTabsProps = { slug: string; open: number; videos: number; manages: boolean };

export function ProjectTabs({ slug, open, videos, manages }: ProjectTabsProps) {
  const path = usePathname();
  const home = `/projects/${slug}` as const;
  const all = [
    { href: home, name: "Issues", icon: RadioButtonIcon, count: open },
    { href: `${home}/videos`, name: "Videos", icon: PlayIcon, count: videos },
    ...(manages ? [{ href: `${home}/settings`, name: "Settings", icon: GearSixIcon, count: 0 }] : []),
  ] as const;
  // One issue, and a new one, are part of the issues.
  const here = all.slice(1).find(({ href }) => path === href)?.href ?? home;
  return (
    <nav aria-label="Project" className={tabs}>
      {all.map(({ href, name, icon: Icon, count }) => (
        <Link key={href} href={href} aria-current={href === here ? "page" : undefined} className={tab}>
          <Icon aria-hidden size={16} />
          {name}
          {count > 0 && <span className={tabCount}>{count}</span>}
        </Link>
      ))}
    </nav>
  );
}
