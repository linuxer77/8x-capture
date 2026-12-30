"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { api } from "@/lib/api";

export function SignOut() {
  const [busy, setBusy] = useState<"here" | "everywhere">();
  const [failed, setFailed] = useState(false);

  async function signOut(where: "here" | "everywhere") {
    if (busy) return;
    setBusy(where);
    setFailed(false);
    try {
      const { response } = await api.POST(
        where === "here" ? "/v1/auth/logout" : "/v1/auth/logout-everywhere",
      );
      if (response.ok || response.status === 401) {
        // A full load, so nothing from this account stays in memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
        return;
      }
    } catch {
      // Reported below.
    }
    setBusy(undefined);
    setFailed(true);
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => signOut("here")} aria-disabled={!!busy}>
          {busy === "here" ? "Signing out…" : "Sign out"}
        </Button>
        <Button onClick={() => signOut("everywhere")} aria-disabled={!!busy}>
          {busy === "everywhere" ? "Signing out…" : "Sign out on every device"}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="mt-4 text-danger">
          You’re still signed in. The server couldn’t be reached, so try again.
        </p>
      )}
    </div>
  );
}
