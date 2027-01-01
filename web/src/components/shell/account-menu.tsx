"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { BuildingsIcon, CaretUpDownIcon, SignOutIcon, UserCircleIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Initials } from "@/components/initials";
import { item, menu } from "@/components/menu";
import { useSidebar } from "@/components/ui/sidebar";
import { useSignOut } from "@/lib/use-sign-out";

export function AccountMenu({ name, email }: { name: string; email: string }) {
  const { setOpenMobile } = useSidebar();
  const { busy, failed, signOut } = useSignOut("/v1/auth/logout");
  const close = () => setOpenMobile(false);
  return (
    <>
      {failed && (
        <p role="alert" className="rounded-control bg-raised p-3 text-small text-danger ring-1 ring-line-strong">
          You’re still signed in. The server couldn’t be reached, so try again.
        </p>
      )}
      <Menu>
        <MenuTrigger
          render={
            <button
              type="button"
              aria-label={`Account, ${name}`}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-control p-2 text-left transition-colors duration-(--dur-fast) hover:bg-line data-open:bg-line"
            />
          }
        >
          <Initials name={name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-text">{name}</span>
            <span className="block truncate text-small font-normal text-text-2">{email}</span>
          </span>
          <CaretUpDownIcon aria-hidden size={16} className="shrink-0 text-text-2" />
        </MenuTrigger>
        <MenuContent align="start" className={`${menu} z-50! w-56`}>
          <MenuItem className={item} render={<Link href="/account" onClick={close} />}>
            <UserCircleIcon {...sign} />
            Account
          </MenuItem>
          <MenuItem className={item} render={<Link href="/organizations" onClick={close} />}>
            <BuildingsIcon {...sign} />
            Organizations
          </MenuItem>
          <MenuItem className={item} onSelect={() => void signOut()}>
            <SignOutIcon {...sign} />
            {busy ? "Signing out…" : "Sign out"}
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
}

const sign = { "aria-hidden": true, size: 18, weight: "duotone", className: "text-text-2" } as const;
