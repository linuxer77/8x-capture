import { useState } from "react";
import { api } from "./api";

export function useSignOut(path: "/v1/auth/logout" | "/v1/auth/logout-everywhere") {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { response } = await api.POST(path);
      if (response.ok || response.status === 401) {
        // A full load, so nothing from this account stays in memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
        return;
      }
    } catch {
      // The caller says so.
    }
    setBusy(false);
    setFailed(true);
  }

  return { busy, failed, signOut };
}
