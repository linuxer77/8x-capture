"use client";

import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { type ComponentProps, useState } from "react";
import { Button } from "@/components/button";
import type { Notes as NotesData, ScreenLine, SharedVideo } from "@/lib/api";
import { Ask } from "./ask";
import { Bookmarks } from "./bookmarks";
import { Comments } from "./comments";
import { Find } from "./find";
import { Plan } from "./plan";
import { Screen } from "./screen";
import { Transcript } from "./transcript";

type NotesProps = {
  signedIn: boolean;
  shareId: string;
  video: SharedVideo;
  notes: NotesData;
  current?: number;
  /** The text on screen. */
  screen: ScreenLine[];
  query: string;
  onQuery: (query: string) => void;
  /** Goes to a moment and stops there. */
  onShow: (ms: number) => void;
  /** Missing until it has loaded. */
  discussion?: Pick<ComponentProps<typeof Comments>, "signedIn" | "data" | "second" | "onChanged">;
  getUrl: () => Promise<string | undefined>;
  onSeek: (ms: number) => void;
  onChanged: () => Promise<void>;
};

const labels = { plan: "Handoff", transcript: "Transcript", screen: "On screen", ask: "Ask AI", bookmarks: "Bookmarks", comments: "Comments" };
type Tab = keyof typeof labels;

/** Everything written about a video. Only what there is, or what the owner can make, is shown. */
export function Notes({
  signedIn,
  shareId,
  video,
  notes,
  current,
  screen,
  query,
  onQuery,
  onShow,
  discussion,
  getUrl,
  onSeek,
  onChanged,
}: NotesProps) {
  const [chosen, setChosen] = useState<Tab>();
  const { offers } = notes;
  const videoId = video.own?.id;
  const there: Record<Tab, boolean> = {
    plan: Boolean(notes.plan || offers?.plan),
    transcript: Boolean(notes.transcript || offers?.transcript),
    screen: Boolean(notes.screen_lines || videoId),
    // The owner sees it before there's anything to answer from, so that they know it exists.
    ask: notes.can_ask || Boolean(videoId && offers?.plan),
    bookmarks: video.bookmarks.length > 0,
    comments: Boolean(discussion && (discussion.data.on || videoId)),
  };
  const tabs = (Object.keys(labels) as Tab[]).filter((tab) => there[tab]);
  if (!tabs.length) return null;
  // A plan needs a transcript first, so an owner without one starts there.
  const first = there.plan && !notes.plan && there.transcript ? "transcript" : tabs[0];
  const tab = chosen && there[chosen] ? chosen : first;
  const shared = { videoId, notes, onSeek, onChanged };
  return (
    <>
      {(notes.lines.length > 0 || screen.length > 0) && (
        <Find query={query} onQuery={onQuery} said={notes.lines} shown={screen} onShow={onShow} />
      )}
      <Tabs value={tab} onValueChange={(next) => next && setChosen(next)} className="mt-10">
        <TabsList aria-label="About this video" className="relative flex gap-4 overflow-x-auto overflow-y-hidden border-b border-line max-sm:mask-r-from-90% max-sm:pr-8 sm:gap-6">
          {tabs.map((value) => (
            <TabsTab
              key={value}
              value={value}
              className="h-11 shrink-0 text-small font-medium sm:text-body text-text-2 transition-colors duration-(--dur-fast) hover:text-text aria-selected:text-text"
            >
              {labels[value]}
              {value === "comments" && !!discussion?.data.comments.length && (
                <span className="ml-1.5 font-mono text-small text-text-2">{discussion.data.comments.length}</span>
              )}
            </TabsTab>
          ))}
          <TabsIndicator className="absolute -bottom-px left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-text transition-[left,width] duration-(--dur-base) ease-out motion-reduce:transition-none" />
        </TabsList>
        {there.plan && (
          <TabsPanel value="plan" className="pt-6">
            <Plan {...shared} shareId={shareId} title={video.title} bookmarks={video.bookmarks} screen={screen} />
          </TabsPanel>
        )}
        {/* Kept, because it may be preparing the sound. */}
        {there.transcript && (
          <TabsPanel value="transcript" keepMounted className="pt-6">
            <Transcript {...shared} shareId={shareId} title={video.title} bookmarks={video.bookmarks} current={current} getUrl={getUrl} />
          </TabsPanel>
        )}
        {/* Kept, because it may be reading. */}
        {there.screen && (
          <TabsPanel value="screen" keepMounted className="pt-6">
            <Screen {...shared} shareId={shareId} title={video.title} durationMs={video.duration_ms} lines={screen} getUrl={getUrl} onSeek={onShow} />
          </TabsPanel>
        )}
        {/* Kept, so that the answers aren't lost. */}
        {there.ask && (
          <TabsPanel value="ask" keepMounted className="pt-6">
            {notes.can_ask ? (
              <Ask shareId={shareId} signedIn={signedIn} onSeek={onSeek} />
            ) : (
              <NothingToAsk writing={notes.transcript === "working"} onStart={() => setChosen("screen")} />
            )}
          </TabsPanel>
        )}
        {there.bookmarks && (
          <TabsPanel value="bookmarks" className="pt-4">
            <Bookmarks bookmarks={video.bookmarks} onSeek={onSeek} />
          </TabsPanel>
        )}
        {/* Kept, so that a half-written comment isn't lost. */}
        {there.comments && discussion && (
          <TabsPanel value="comments" keepMounted className="pt-6">
            <Comments {...discussion} shareId={shareId} videoId={videoId} onSeek={onSeek} />
          </TabsPanel>
        )}
      </Tabs>
    </>
  );
}

function NothingToAsk({ writing, onStart }: { writing: boolean; onStart: () => void }) {
  if (writing) return <p role="status">You can ask as soon as the transcript is written.</p>;
  return (
    <div className="max-w-[60ch]">
      <p className="text-text-2">
        Ask what was said, shown or decided in this video. It answers from the transcript and the text on screen, so make one
        of them first.
      </p>
      <Button className="mt-4" onClick={onStart}>
        Go to On screen
      </Button>
    </div>
  );
}
