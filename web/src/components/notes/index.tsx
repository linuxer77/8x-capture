"use client";

import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { CaretDownIcon, ChatCircleIcon, SparkleIcon } from "@phosphor-icons/react/ssr";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/button";
import { LoadingMark } from "@/components/loading-mark";
import { item, menu } from "@/components/menu";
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
  discussion?: Pick<ComponentProps<typeof Comments>, "signedIn" | "data" | "second" | "onWrite" | "onChanged">;
  /** It couldn't be loaded, for now. */
  noDiscussion: boolean;
  onRetry: () => void;
  getUrl: () => Promise<string | undefined>;
  onSeek: (ms: number) => void;
  onChanged: () => Promise<void>;
};

const labels = { comments: "Comments", transcript: "Transcript", plan: "Handoff", ask: "Ask AI", bookmarks: "Bookmarks" };
type Tab = keyof typeof labels;
/** What most people come for. The others wait in a menu until they're chosen. */
const MAIN: Tab[] = ["comments", "transcript", "bookmarks"];

/** Beside the video on a wide screen and always in view, under it on a narrow one. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <aside
      aria-label="Notes"
      className="card flex min-w-0 flex-col overflow-hidden lg:sticky lg:top-6 lg:h-[calc(100dvh-7rem)] lg:min-h-[30rem] lg:max-w-[34rem] lg:self-start"
    >
      {children}
    </aside>
  );
}

export function NotesLoading() {
  return (
    <Frame>
      <div className="grid min-h-60 flex-1 place-items-center">
        <LoadingMark />
      </div>
    </Frame>
  );
}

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
  noDiscussion,
  onRetry,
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
    // The owner sees it before there's anything to answer from, so that they know it exists.
    ask: notes.can_ask || Boolean(videoId && offers?.plan),
    bookmarks: video.bookmarks.length > 0,
    comments: discussion ? discussion.data.on || Boolean(videoId) : noDiscussion,
  };
  if (!discussion && !noDiscussion) return <NotesLoading />;
  const all = (Object.keys(labels) as Tab[]).filter((tab) => there[tab]);
  if (!all.length) return null;
  const tab = chosen && there[chosen] ? chosen : all[0];
  const tabs = all.filter((value) => MAIN.includes(value) || value === tab);
  const more = all.filter((value) => !tabs.includes(value));
  const shared = { videoId, notes, onSeek, onChanged };
  return (
    <Frame>
      {(notes.lines.length > 0 || screen.length > 0) && (
        <Find query={query} onQuery={onQuery} said={notes.lines} shown={screen} onShow={onShow} />
      )}
      <Tabs value={tab} onValueChange={(next) => next && setChosen(next)} className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line pr-3">
        <TabsList
          aria-label="About this video"
          className="relative flex min-w-0 gap-5 overflow-x-auto overflow-y-hidden pl-5 [scrollbar-width:none]"
        >
          {tabs.map((value) => (
            <TabsTab
              key={value}
              value={value}
              onClick={(event) => event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
              className="h-12 shrink-0 text-small font-medium text-text-2 transition-colors duration-(--dur-fast) hover:text-text aria-selected:text-text"
            >
              {labels[value]}
              {value === "comments" && !!discussion?.data.comments.length && (
                <span className="ml-1.5 font-mono text-small text-text-2">{discussion.data.comments.length}</span>
              )}
            </TabsTab>
          ))}
          <TabsIndicator className="prism-line absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) transition-[left,width] duration-(--dur-base) ease-out motion-reduce:transition-none" />
        </TabsList>
        {more.length > 0 && (
          <Menu>
            <MenuTrigger
              render={
                <button
                  type="button"
                  className="press flex h-9 shrink-0 items-center gap-1 rounded-control px-2 text-small text-text-2 hover:bg-raised hover:text-text pointer-coarse:h-11"
                />
              }
            >
              More
              <CaretDownIcon aria-hidden size={14} />
            </MenuTrigger>
            <MenuContent className={menu}>
              {more.map((value) => (
                <MenuItem key={value} className={item} onSelect={() => setChosen(value)}>
                  {labels[value]}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        )}
        </div>
        {there.plan && (
          <TabsPanel value="plan" className="flex-col p-5 not-[[hidden]]:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <Plan {...shared} shareId={shareId} title={video.title} bookmarks={video.bookmarks} screen={screen} />
          </TabsPanel>
        )}
        {/* Kept, because it may be preparing the sound. */}
        {there.transcript && (
          <TabsPanel value="transcript" keepMounted className="flex-col p-5 not-[[hidden]]:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <Transcript {...shared} shareId={shareId} title={video.title} bookmarks={video.bookmarks} current={current} getUrl={getUrl} />
          </TabsPanel>
        )}
        {/* Kept, so that the answers aren't lost. */}
        {there.ask && (
          <TabsPanel value="ask" keepMounted className="flex-col p-5 not-[[hidden]]:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            {notes.can_ask ? (
              <Ask shareId={shareId} signedIn={signedIn} onSeek={onSeek} />
            ) : (
              <NothingToAsk writing={notes.transcript === "working"} onStart={() => setChosen("transcript")} />
            )}
          </TabsPanel>
        )}
        {there.bookmarks && (
          <TabsPanel value="bookmarks" className="flex-col p-5 not-[[hidden]]:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <Bookmarks bookmarks={video.bookmarks} onSeek={onSeek} />
          </TabsPanel>
        )}
        {/* Kept, so that a half-written comment isn't lost. */}
        {there.comments && !discussion && (
          <TabsPanel value="comments" className="flex-col p-5 not-[[hidden]]:flex lg:flex-1">
            <Blank icon={ChatCircleIcon} title="Comments didn’t load" action={<Button onClick={onRetry}>Try again</Button>}>
              The video still works. Check your connection.
            </Blank>
          </TabsPanel>
        )}
        {there.comments && discussion && (
          <TabsPanel value="comments" keepMounted className="flex-col p-5 not-[[hidden]]:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <Comments {...discussion} shareId={shareId} videoId={videoId} onSeek={onSeek} />
          </TabsPanel>
        )}
      </Tabs>
      {/* Kept, because it may be reading. It only matters where its text is used. */}
      {videoId && (
        <div hidden={tab !== "ask" && tab !== "plan"}>
          <Screen videoId={videoId} durationMs={video.duration_ms} lines={notes.screen_lines} getUrl={getUrl} onChanged={onChanged} />
        </div>
      )}
    </Frame>
  );
}

function NothingToAsk({ writing, onStart }: { writing: boolean; onStart: () => void }) {
  if (writing) return <p role="status">You can ask as soon as the transcript is written.</p>;
  return (
    <Blank
      icon={SparkleIcon}
      title="Ask about this video"
      action={
        <Button onClick={onStart}>
          Go to transcript
        </Button>
      }
    >
      It answers from the transcript and the text on screen. Make a transcript or read the screen first.
    </Blank>
  );
}
