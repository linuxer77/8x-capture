"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import { shape, variants } from "@/components/button";
import { CopyLink } from "@/components/copy-link";
import { LocalTime, useLocal } from "@/components/local-time";
import { Notes, NotesLoading } from "@/components/notes";
import { useComments } from "@/components/notes/use-comments";
import { useNotes } from "@/components/notes/use-notes";
import { useScreen } from "@/components/notes/use-screen";
import { Player, type PlayerHandle } from "@/components/player";
import { Sharing } from "@/components/sharing";
import { VideoActions } from "@/components/video-actions";
import { until } from "@/lib/format";
import { api, type OwnVideo, type SharedVideo } from "@/lib/api";
import { toCaptions } from "@/lib/notes/text";

type SharedViewProps = { signedIn: boolean; shareId: string; video: SharedVideo; startAt: number };

export function SharedView({ signedIn, shareId, video, startAt }: SharedViewProps) {
  const router = useRouter();
  const { own, status, url } = video;
  const expires = useLocal(() =>
    video.expires_at ? `, until ${until(Date.parse(video.expires_at)).replace(/^on /, "")}` : "",
  );
  const player = useRef<PlayerHandle>(null);
  const waiting = status === "uploading";
  const { notes, load } = useNotes(shareId);
  const lines = notes?.lines;
  const captions = useMemo(() => (lines?.length ? toCaptions(lines) : undefined), [lines]);
  /** Goes up when something was written, because it may have been read again. */
  const [changes, setChanges] = useState(0);
  const screen = useScreen(shareId, notes?.screen_lines ? `${notes.screen_lines} ${changes}` : undefined);
  const [query, setQuery] = useState("");
  const { comments, failed: noComments, load: loadComments } = useComments(shareId);
  /** The line being said right now. */
  const [line, setLine] = useState<number>();
  const [second, setSecond] = useState(0);
  const follow = useCallback(
    (seconds: number) => {
      const ms = seconds * 1000;
      setSecond(Math.floor(seconds));
      setLine(lines?.findLast(({ start_ms, end_ms }) => start_ms <= ms && ms < end_ms)?.id);
    },
    [lines],
  );

  function seek(ms: number) {
    player.current?.seek(ms / 1000);
    window.scrollTo({ top: 0 });
  }

  function show(ms: number) {
    player.current?.show(ms / 1000);
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  async function refresh() {
    const { data } = await api.GET("/v1/share/{share_id}", { params: { path: { share_id: shareId } } });
    return data?.url ?? undefined;
  }

  // As large as fits with the title and the settings still in view.
  const width = `max(30rem, calc((100dvh - 21.5rem) * ${video.width / video.height}))`;
  return (
    <div
      className="grid grid-cols-[minmax(0,var(--video))] justify-center gap-x-6 gap-y-10 lg:has-[>aside]:grid-cols-[minmax(0,var(--video))_minmax(20rem,1fr)] xl:gap-x-8 xl:has-[>aside]:grid-cols-[minmax(0,var(--video))_minmax(25rem,1fr)]"
      style={{ "--video": width } as CSSProperties}
    >
      <div className="min-w-0">
        {url ? (
          <Player
            ref={player}
            bookmarks={video.bookmarks}
            comments={comments?.comments}
            captions={captions}
            screen={screen}
            marked={query}
            onTime={follow}
            src={url}
            savable={video.downloads_on || !!own}
            refresh={refresh}
            poster={video.has_poster ? `/api/v1/share/${shareId}/poster` : undefined}
            durationMs={video.duration_ms}
            ratio={video.width / video.height}
            startAt={startAt}
            failure="This video can’t be played right now. The owner may have made it private, or your connection may have dropped. Reload the page to try again."
          />
        ) : (
          <div
            role="status"
            className="grid aspect-video w-full place-items-center rounded-video bg-surface p-6 text-center ring-1 ring-line"
          >
            <div>
              <p className="text-title-3">
                {waiting ? "This video is still uploading" : "This video didn’t finish uploading"}
              </p>
              <p className="mt-2 text-text-2">
                {waiting
                  ? "It’ll start showing here as soon as it’s ready."
                  : "Share the recording again from the computer it was made on."}
              </p>
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="text-title-2 wrap-anywhere">{video.title}</h1>
            <p className="mt-1 text-text-2">
              {video.owner_name}, <LocalTime at={video.created_at} />
              {!own && video.expires_at && expires}
            </p>
          </div>
          {own ? (
            <OwnerControls video={own} commentsOn={comments?.on} onComments={loadComments} />
          ) : (
            video.downloads_on &&
            url && (
              <a href={`/api/v1/share/${shareId}/download`} className={`${shape} ${variants.secondary}`}>
                <DownloadSimpleIcon aria-hidden size={16} />
                Download
              </a>
            )
          )}
        </div>
      </div>
      {url && !notes && <NotesLoading />}
      {url && notes && (
        <Notes
          signedIn={signedIn}
          shareId={shareId}
          video={video}
          notes={notes}
          current={line}
          screen={screen}
          query={query}
          onQuery={setQuery}
          onShow={show}
          noDiscussion={noComments}
          onRetry={() => void loadComments()}
          discussion={
            comments && {
              signedIn,
              data: comments,
              second,
              onWrite: () => player.current?.pause(),
              onChanged: loadComments,
            }
          }
          getUrl={refresh}
          onSeek={seek}
          onChanged={async () => {
            await load();
            setChanges((before) => before + 1);
          }}
        />
      )}
    </div>
  );
}

type OwnerControlsProps = { video: OwnVideo; commentsOn?: boolean; onComments: () => Promise<void> };

function OwnerControls({ video, commentsOn, onComments }: OwnerControlsProps) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>button:first-child]:flex-1">
      <CopyLink variant="primary" shareId={video.share_id} />
      <Sharing video={video} commentsOn={commentsOn} onChanged={() => router.refresh()} onComments={onComments} />
      <VideoActions video={video} onRenamed={() => router.refresh()} onDeleted={() => router.push("/library")} />
    </div>
  );
}
