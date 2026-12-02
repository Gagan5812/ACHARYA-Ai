"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Feather, LogIn, SquarePen, X } from "lucide-react";
import Diagram from "@/components/Diagram";
import Flame from "@/components/Flame";
import { useChat, type Msg } from "@/lib/useChat";

// shortcut: hidden until Google sign-in is enabled in Supabase; set to true to show it
const GOOGLE_SIGN_IN = false;

// how fast replies are "written": 0.08 letters per millisecond, about 80 a second
const LETTERS_PER_MS = 0.08;

const SUGGESTIONS = ["Learn Node.js from scratch", "Understand recursion", "Get ready for calculus", "Start learning Spanish"];
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function Chat() {
  const chat = useChat();
  const scroller = useRef<HTMLDivElement>(null);
  // stable, so a reply that is mid-writing doesn't restart when the page re-renders
  // returns nothing on purpose: newer Chrome returns a Promise from scrollTo, and an effect's return value
  // is called as its cleanup, which crashed the page ("i is not a function") when a question was asked
  const toBottom = useCallback(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, []);
  useEffect(() => {
    toBottom();
  }, [toBottom, chat.messages, chat.typing]);

  const title = chat.history.find((c) => c.id === chat.conversationId)?.title ?? "New chat";

  return (
    <section id="chat" className="paper flex h-dvh flex-col lg:flex-row">
      {/* Left page: the contents, i.e. chat history */}
      <aside className="flex max-h-48 shrink-0 flex-col gap-4 overflow-y-auto px-6 py-5 shadow-[inset_0_-22px_24px_-22px_rgba(110,80,50,0.4)] lg:max-h-none lg:w-80 lg:px-10 lg:py-10 lg:shadow-[inset_-30px_0_34px_-26px_rgba(110,80,50,0.45)]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-3xl font-semibold text-ink">Contents</h2>
          <button
            onClick={chat.reset}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-ink/30 px-4 py-1.5 text-sm text-ink transition hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ink"
          >
            <SquarePen className="size-4" /> New chat
          </button>
        </div>
        {GOOGLE_SIGN_IN && (chat.user && !chat.user.is_anonymous ? (
          <p className="flex flex-wrap items-baseline gap-x-3 font-pencil text-base text-pencil">
            Signed in as {chat.user.user_metadata.full_name ?? chat.user.email}
            <button onClick={chat.signOut} className="text-ink underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-ink">
              Sign out
            </button>
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-pencil text-base text-pencil">Sign in to keep your chats on every device.</p>
            <button
              onClick={chat.signIn}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 py-1.5 text-sm text-paper hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <LogIn className="size-4" /> Sign in with Google
            </button>
          </div>
        ))}
        <ul className="space-y-1">
          {chat.history.length === 0 && <li className="font-pencil text-lg text-pencil">Your chats appear here once you start one.</li>}
          {chat.history.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => chat.open(c)}
                className={`flex w-full items-baseline gap-2 py-1 text-left focus-visible:outline-2 focus-visible:outline-ink ${
                  c.id === chat.conversationId ? "font-semibold text-ink" : "text-ink/75 hover:text-ink"
                }`}
              >
                <span className="truncate font-serif text-lg">{c.title}</span>
                <span className="min-w-4 flex-1 border-b-2 border-dotted border-ink/25" />
                <span className="shrink-0 whitespace-nowrap font-pencil text-sm text-pencil">{shortDate(c.created_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Right page: the conversation, written on ruled paper */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <header className="flex items-center gap-4 px-6 pt-5 pb-2 sm:pl-24 lg:pt-10">
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-serif text-2xl font-semibold text-ink">{title}</h3>
            {chat.roadmap && (
              <p className="truncate font-pencil text-base text-pencil">
                Phase {chat.roadmap.number}: {chat.roadmap.title}, {chat.roadmap.done.length} of {chat.roadmap.topics.length} topics done
              </p>
            )}
          </div>
          {chat.messages.length > 0 && !chat.ended && (
            <button
              onClick={chat.end}
              className="flex shrink-0 items-center gap-2 rounded-full border border-ink/30 px-4 py-1.5 text-sm text-ink transition hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ink"
            >
              <X className="size-4" /> End chat
            </button>
          )}
        </header>

        <div className="relative min-h-0 flex-1">
          {/* the red margin line; who wrote each line sits to its left */}
          <div className="pointer-events-none absolute inset-y-0 left-14 w-px bg-margin sm:left-20" />
          <div ref={scroller} className="ruled h-full overflow-y-auto py-8 pr-6 pl-18 sm:pl-24">
            {/* wide enough for a diagram beside the writing; the writing itself stays at a readable width */}
            <div className="max-w-6xl">
              {chat.messages.length === 0 && (
                <>
                  <Line by="tutor">
                    <p className="font-hand text-[1.75rem] leading-8">What would you like to learn today?</p>
                  </Line>
                  <ul className="mb-8">
                    {SUGGESTIONS.map((s) => (
                      <li key={s}>
                        <button
                          onClick={() => chat.send(s)}
                          className="font-pencil text-xl leading-8 text-pencil underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-ink"
                        >
                          – {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {chat.messages.map((m, i) => (
                <Line key={i} by={m.role}>
                  {m.role === "tutor" ? (
                    <div className="grid gap-x-12 gap-y-6 xl:grid-cols-[minmax(0,42rem)_minmax(16rem,1fr)] xl:items-start">
                      <p className="whitespace-pre-line font-hand text-[1.75rem] leading-8">
                        <Written msg={m} onWrite={toBottom} />
                      </p>
                      {/* the pen starts drawing once the text is written */}
                      {m.diagram && <Diagram data={m.diagram} animate={!!m.fresh} drawAfter={m.fresh ? m.text.length / LETTERS_PER_MS : 0} />}
                    </div>
                  ) : (
                    <p className="max-w-2xl whitespace-pre-line font-pencil text-xl leading-8 text-pencil">{m.text}</p>
                  )}
                </Line>
              ))}

              {chat.typing && (
                <Line by="tutor">
                  <p className="h-8" aria-label="acharya.ai is writing">
                    <Feather className="size-6 text-ink motion-safe:animate-pulse" />
                  </p>
                </Line>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 pt-3 pb-6 sm:pl-24">
          {chat.error && <p role="alert" className="mb-2 font-hand text-xl text-[#a3123a]">{chat.error}</p>}
          {chat.ended ? (
            <div className="flex flex-wrap items-center gap-4">
              <p className="font-hand text-2xl text-ink">This chat has ended.</p>
              <button
                onClick={chat.reset}
                className="flex items-center gap-2 rounded-full bg-ink px-5 py-2 text-sm font-medium text-paper hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <SquarePen className="size-4" /> Start a new chat
              </button>
            </div>
          ) : (
            <Composer onSend={chat.send} placeholder={chat.messages.length ? "Write your reply" : "Write what you want to learn"} />
          )}
        </div>
      </div>
    </section>
  );
}

// One entry on the page, with the writer marked in the margin.
function Line({ by, children }: { by: Msg["role"]; children: React.ReactNode }) {
  return (
    <div className="relative mb-8">
      <span className="absolute top-0 -left-14 flex h-8 w-10 items-center justify-end sm:-left-18">
        {by === "tutor" ? <Flame className="h-6 w-5" /> : <span className="font-pencil text-base text-pencil">You</span>}
      </span>
      {children}
    </div>
  );
}

// Reveals a fresh reply at writing speed, with the quill at the tip, as if being written.
// Based on elapsed time, so a throttled background tab still finishes on schedule.
function Written({ msg, onWrite }: { msg: Msg; onWrite: () => void }) {
  const [shown, setShown] = useState(() =>
    msg.fresh && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : msg.text.length,
  );
  const done = shown >= msg.text.length;
  useEffect(() => {
    if (done) return;
    const start = performance.now();
    const t = setInterval(() => {
      setShown(Math.min(msg.text.length, Math.floor((performance.now() - start) * LETTERS_PER_MS)));
      onWrite();
    }, 30);
    return () => clearInterval(t);
  }, [done, msg.text.length, onWrite]);

  return (
    <>
      <span aria-hidden={!done}>{msg.text.slice(0, shown)}</span>
      {!done && (
        <>
          <Feather className="ml-1 inline size-6 -translate-y-1 text-ink" aria-hidden="true" />
          <span className="sr-only">{msg.text}</span>
        </>
      )}
    </>
  );
}

function Composer({ onSend, placeholder }: { onSend: (text: string) => void; placeholder: string }) {
  const [text, setText] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <form onSubmit={submit} className="flex max-w-2xl items-end gap-3">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 min-w-0 flex-1 border-b-2 border-rule bg-transparent font-pencil text-xl text-pencil outline-none placeholder:text-pencil/50 focus:border-ink/50"
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!text.trim()}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ArrowUp className="size-5" />
      </button>
    </form>
  );
}
