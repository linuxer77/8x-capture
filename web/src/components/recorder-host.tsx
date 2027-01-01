"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore } from "react";
import { FloatingControls, type Live, PageControls } from "@/components/recording-controls";
import { clock } from "@/lib/format";
import { recorder } from "@/lib/recorder/session";

/** Sits above every page, so a recording carries on while someone looks around the site. */
export function RecorderHost() {
  const router = useRouter();
  const session = useSyncExternalStore(recorder.subscribe, recorder.get, recorder.getServer);
  const controls = recorder.getControls();
  const live = "elapsedMs" in session;
  const doneId = session.phase === "done" ? session.id : undefined;
  const title = !live
    ? undefined
    : session.phase === "paused"
      ? `Paused ${clock(session.elapsedMs)}`
      : `● Recording ${clock(session.elapsedMs)}`;

  useEffect(() => {
    if (!doneId) return;
    router.push(`/edit/${doneId}`);
    recorder.reset();
  }, [doneId, router]);

  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  useEffect(() => {
    if (!live) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  return (
    <>
      {controls && <FloatingControls session={session} target={controls} />}
      {live && (
        <Suspense>
          <OnPage live={session} />
        </Suspense>
      )}
    </>
  );
}

/** The editor has its own use for the same keys. */
function OnPage({ live }: { live: Live }) {
  return <PageControls live={live} keys={/^\/(record|projects\/[^/]+\/(new|\d+\/fix))$/.test(usePathname())} />;
}
