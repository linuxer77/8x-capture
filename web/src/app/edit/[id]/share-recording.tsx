"use client";

import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/react/progress";
import { ArrowSquareOutIcon, DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { AllowDownloads } from "@/components/allow-downloads";
import { Button } from "@/components/button";
import { CopyLink } from "@/components/copy-link";
import { DeleteRecording } from "@/components/delete-recording";
import { Expiry } from "@/components/expiry";
import { LinkButton } from "@/components/link-button";
import { OwnVisibility } from "@/components/own-visibility";
import { VisibilityChoice } from "@/components/visibility-choice";
import { api, type OwnVideo, type Visibility } from "@/lib/api";
import { defaultTitle, fileSize } from "@/lib/format";
import { withNext } from "@/lib/next-path";
import { type LocalRecording, updateRecording } from "@/lib/recorder/store";
import { cancelSharing, isSharing, saveFile, share, type Sharing, useSharing } from "@/lib/share/session";

type ShareRecordingProps = { recording: LocalRecording; onDeleted: () => void };

/** The title, who can watch, and everything that happens after Share is pressed. */
export function ShareRecording({ recording, onDeleted }: ShareRecordingProps) {
  const { id } = recording;
  const [title, setTitle] = useState(recording.title ?? defaultTitle(recording.startedAt));
  // Only for the project, until they choose otherwise.
  const { issue } = recording;
  const [visibility, setVisibility] = useState<Visibility>(issue ? "private" : "link");
  const [earlier, setEarlier] = useState<Sharing | "signed-out" | undefined>();
  const sharing = useSharing(id);
  const pathname = usePathname();
  const router = useRouter();
  const { id: sharedId, ready: sharedReady } = recording.shared ?? {};

  // Picks up a video that was shared, or half uploaded, before this page opened.
  useEffect(() => {
    // While this page is sharing it, there's nothing to look up.
    if (!sharedId || isSharing(id)) return;
    let current = true;
    void (async () => {
      const { data, response } = await api
        .GET("/v1/videos/{id}/upload", { params: { path: { id: sharedId } } })
        .catch(() => ({ data: undefined, response: undefined }));
      if (!current) return;
      if (response?.status === 401) return setEarlier("signed-out");
      if (response?.status === 404) return void updateRecording(id, { shared: undefined });
      if (!data) return;
      const { video, done, part_count } = data;
      if (video.status === "ready") setEarlier({ phase: "ready", video });
      else if (video.status === "uploading") {
        const share = done.length / part_count;
        setTitle(video.title);
        setEarlier({
          phase: "stopped",
          reason: "retry",
          message: "Your recording is safe on this computer. What’s already uploaded won’t be sent again.",
          share,
          video,
        });
      }
    })();
    return () => {
      current = false;
    };
  }, [id, sharedId, sharedReady]);

  const name = title.trim() || defaultTitle(recording.startedAt);
  const save = () => {
    setEarlier(undefined);
    void saveFile(id, name);
  };
  const { saveWhenDone, shareWhenDone } = recording;
  // What was asked for before recording. The file goes first, and both use the same finished copy.
  const finish = useEffectEvent(async () => {
    if (saveWhenDone && !(await saveFile(id, name))) return;
    if (shareWhenDone) await share(id, { title: name, visibility });
  });
  useEffect(() => {
    if (saveWhenDone || shareWhenDone) void finish();
  }, [saveWhenDone, shareWhenDone]);

  // Only for someone who watched it finish, not for one who comes back to edit it.
  const watched = useRef(false);
  const phase = sharing?.phase;
  const went = sharing?.phase === "notes" || sharing?.phase === "ready" ? sharing.issue : undefined;
  // An issue opens at once. Its screen and sound are read meanwhile.
  const openAt = went ?? (sharing?.phase === "ready" && sharing.open ? `/v/${sharing.video.share_id}` : undefined);
  useEffect(() => {
    if (phase === "preparing" || phase === "uploading" || phase === "notes") watched.current = true;
    if (openAt && watched.current) router.replace(openAt);
  }, [phase, openAt, router]);

  const known = sharedId ? earlier : undefined;
  const state = sharing ?? (known === "signed-out" ? undefined : known);
  const running = state?.phase === "preparing" || state?.phase === "uploading" || state?.phase === "notes";
  const video = state && "video" in state ? state.video : undefined;
  const start = () => {
    setEarlier(undefined);
    void share(id, { title: name, visibility });
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="sr-only">{title}</h1>
          <input
            aria-label="Title"
            value={video?.title ?? title}
            readOnly={!!state}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => void updateRecording(id, { title: title.trim() || undefined })}
            onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
            className="-ml-2 h-9 w-full truncate rounded-small bg-transparent px-2 text-title-3 outline-none not-read-only:hover:bg-surface not-read-only:focus:bg-surface not-read-only:focus:ring-2 not-read-only:focus:ring-text"
          />
          <p className="mt-0.5 text-small font-normal text-text-2">
            {fileSize(recording.size)}.{" "}
            {state?.phase === "ready"
              ? "The original is still only on this computer."
              : issue
                ? `For ${issue.projectName}. Only people in that project can watch it.`
                : "Only in this browser until you share or download it. Once shared, it can be searched, and you can ask AI about it."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!running && (
            <DeleteRecording
              recording={
                state?.phase === "ready"
                  ? { ...recording, shared: { id: state.video.id, shareId: state.video.share_id, ready: true } }
                  : recording
              }
              onDeleted={onDeleted}
            />
          )}
          {!state && (
            <>
              <Button onClick={save}>
                <DownloadSimpleIcon aria-hidden size={16} />
                Download
              </Button>
              {!issue && <VisibilityChoice value={visibility} onChange={setVisibility} />}
              <Button variant="primary" onClick={start}>
                {recording.shared ? "Continue sharing" : !issue ? "Share" : issue.number ? "Complete the issue" : "Create issue"}
              </Button>
            </>
          )}
        </div>
      </div>
      {known === "signed-out" && !sharing && (
        <Strip>
          <p className="text-text-2">You’ve shared this recording. Sign in to see it.</p>
          <LinkButton href={withNext("/sign-in", pathname)}>Sign in</LinkButton>
        </Strip>
      )}
      {state && (
        <Status
          state={state}
          id={id}
          pathname={pathname}
          onStart={state.phase === "stopped" && state.toSave ? save : start}
          onVideo={(video) => setEarlier({ phase: "ready", video })}
        />
      )}
    </>
  );
}

type StatusProps = {
  state: Sharing;
  id: string;
  pathname: string;
  onStart: () => void;
  onVideo: (video: OwnVideo) => void;
};

function Status({ state, id, pathname, onStart, onVideo }: StatusProps) {
  const [changed, setChanged] = useState<OwnVideo>();
  const cancel = () => void cancelSharing(id).catch(() => {});

  if (state.phase === "preparing" || state.phase === "uploading" || state.phase === "notes") {
    const uploading = state.phase === "uploading";
    const online = state.phase === "notes";
    return (
      <Strip>
        <Progress value={Math.floor(state.share * 100)} className="min-w-0 flex-1 basis-60">
          <div className="flex justify-between gap-4">
            <ProgressLabel>
              {online
                ? "Your link works. Reading the screen and the sound. Keep this tab open."
                : !uploading
                  ? state.toSave
                    ? "Making your file. Keep this tab open."
                    : "Preparing your video. Keep this tab open."
                  : state.offline
                    ? "You’re offline. The upload carries on when you’re back."
                    : "Uploading. Keep this tab open."}
            </ProgressLabel>
            <ProgressValue className="font-mono text-small tabular-nums" />
          </div>
          <ProgressTrack className="mt-3 h-1 overflow-hidden rounded-full bg-line-strong">
            <ProgressIndicator className="prism-line h-full rounded-full transition-[width] duration-(--dur-base)" />
          </ProgressTrack>
        </Progress>
        {(uploading || online) && <CopyLink shareId={state.video.share_id} />}
        {!online && <Button onClick={cancel}>Cancel</Button>}
      </Strip>
    );
  }

  if (state.phase === "stopped") {
    const signedOut = state.reason === "signed-out";
    const heading = signedOut
      ? "Sign in to share"
      : state.share !== undefined
        ? `Upload stopped at ${Math.floor(state.share * 100)}%`
        : state.reason === "limit"
          ? "This video can’t be shared yet"
          : state.toSave
            ? "The file wasn’t made"
            : "Sharing stopped";
    return (
      <Strip alert>
        <div className="min-w-0 flex-1 basis-60">
          <p className="font-medium">{heading}</p>
          <p className="mt-0.5 text-text-2">
            {signedOut ? "You need an account to share. Your recording stays on this computer." : state.message}
          </p>
        </div>
        <Button onClick={cancel}>{signedOut ? "Not now" : "Cancel"}</Button>
        {signedOut ? (
          <>
            <LinkButton href={withNext("/sign-up", pathname)}>Create account</LinkButton>
            <LinkButton href={withNext("/sign-in", pathname)} variant="primary">
              Sign in
            </LinkButton>
          </>
        ) : (
          <>
            {state.reason === "limit" && <LinkButton href="/library">See your videos</LinkButton>}
            <Button variant="primary" onClick={onStart}>
              {state.share !== undefined ? "Continue upload" : "Try again"}
            </Button>
          </>
        )}
      </Strip>
    );
  }

  const video = changed ?? state.video;
  const change = (next: OwnVideo) => {
    setChanged(next);
    onVideo(next);
  };
  return (
    <Strip>
      <p className="min-w-0 flex-1 basis-40 font-medium" role="status">
        Your video is ready
      </p>
      <LinkButton href={`/api/v1/videos/${video.id}/download`} prefetch={false}>
        <DownloadSimpleIcon aria-hidden size={16} />
        Download
      </LinkButton>
      <LinkButton href={`/v/${video.share_id}`}>
        <ArrowSquareOutIcon aria-hidden size={16} />
        Open
      </LinkButton>
      <CopyLink shareId={video.share_id} variant="primary" />
      <div className="flex basis-full flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-3">
        <OwnVisibility video={video} onChanged={change} />
        <Expiry video={video} onChanged={change} />
        <AllowDownloads video={video} onChanged={change} />
      </div>
    </Strip>
  );
}

function Strip({ alert, children }: { alert?: boolean; children: ReactNode }) {
  return (
    <div
      role={alert ? "alert" : undefined}
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 card p-4"
    >
      {children}
    </div>
  );
}
