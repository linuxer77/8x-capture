"use client";

import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { CircleUser, Film, LogOut, Video } from "lucide-react";
import Link from "next/link";
import { useSignOut } from "@/lib/use-sign-out";
import { Initials } from "./initials";
import { item, menu } from "./menu";

type AccountMenuProps = { name: string; email: string; current?: string };

export function AccountMenu({ name, email, current }: AccountMenuProps) {
  const { busy, failed, signOut } = useSignOut("/v1/auth/logout");
  const page = (which: string) => (current === which ? "page" : undefined);
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Account, ${name}`}
        className="press group grid size-11 place-items-center rounded-full"
      >
        <span className="rounded-full ring-text-2 group-hover:ring-1 group-aria-expanded:ring-1 group-aria-expanded:ring-text">
          <Initials name={name} />
        </span>
      </MenuTrigger>
      <MenuContent align="end" sideOffset={10} className={`${menu} w-64`}>
        <div className="px-2 pt-2 pb-2.5">
          <p className="truncate font-semibold" title={name}>
            {name}
          </p>
          <p className="truncate text-small font-normal text-text-2" title={email}>
            {email}
          </p>
        </div>
        <MenuSeparator className="mx-1 mb-1 h-px bg-line-strong" />
        <MenuItem className={item} render={<Link href="/record" aria-current={page("record")} />}>
          <Video aria-hidden size={16} strokeWidth={1.5} className="text-text-2" />
          Record
        </MenuItem>
        <MenuItem className={item} render={<Link href="/library" aria-current={page("recordings")} />}>
          <Film aria-hidden size={16} strokeWidth={1.5} className="text-text-2" />
          Recordings
        </MenuItem>
        <MenuItem className={item} render={<Link href="/account" aria-current={page("account")} />}>
          <CircleUser aria-hidden size={16} strokeWidth={1.5} className="text-text-2" />
          Account
        </MenuItem>
        <MenuSeparator className="m-1 h-px bg-line-strong" />
        <MenuItem className={item} closeOnSelect={false} onSelect={() => void signOut()}>
          <LogOut aria-hidden size={16} strokeWidth={1.5} className="text-text-2" />
          {busy ? "Signing out…" : "Sign out"}
        </MenuItem>
        {failed && (
          <p role="alert" className="px-2 py-1.5 text-small text-danger">
            You’re still signed in. The server couldn’t be reached, so try again.
          </p>
        )}
      </MenuContent>
    </Menu>
  );
}
