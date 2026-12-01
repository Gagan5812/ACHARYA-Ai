"use client";

import { useEffect, useRef, useState } from "react";
import { CONTEXT_TURNS } from "@/lib/context";
import { isGoodbye } from "@/lib/goodbye";
import { phaseDiagram, type Diagram, type Roadmap, type TutorReply } from "@/lib/lesson";
import type { User } from "@supabase/supabase-js";
import { ensureUser, finishSignIn, signInWithGoogle, signOut, supabase } from "@/lib/supabase";

export type Msg = { role: "user" | "tutor"; text: string; diagram?: Diagram | null; fresh?: boolean };
export type Conversation = { id: string; title: string; ended_at: string | null; created_at: string; roadmap: Roadmap | null };

const CONVERSATION_FIELDS = "id, title, ended_at, created_at, roadmap";

// Asks the server route, which holds the model key.
async function tutorReply(messages: Msg[], roadmap: Roadmap | null, signal: AbortSignal) {
  const res = await fetch("/api/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: messages.slice(-CONTEXT_TURNS).map(({ role, text }) => ({ role, text })), roadmap }),
    signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.text) throw new Error(data?.error ?? "acharya.ai couldn't reply. Try again.");
  return data as TutorReply;
}

const FAREWELL = "Goodbye, and well done today. Start a new chat whenever you want to keep learning.";

const errorText = (e: unknown) => (e as { message?: string })?.message ?? String(e);
const historyError = (e: unknown) => `Chat history isn't saving: ${errorText(e)}`;

export function useChat() {
  const db = supabase;
  const initial: Msg[] = [];
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [typing, setTyping] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [history, setHistory] = useState<Conversation[]>([]);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [roadmap, setRoadmapState] = useState<Roadmap | null>(null);
  // refs, because end() can be clicked while send() is still awaiting the database
  const idRef = useRef<string | null>(null);
  const stopped = useRef(false);
  const pending = useRef<AbortController>(undefined);
  const roadmapRef = useRef<Roadmap | null>(null);

  useEffect(() => {
    if (!db) return;
    const load = () =>
      db
        .from("conversations")
        .select(CONVERSATION_FIELDS)
        .order("created_at", { ascending: false })
        .then(({ data, error }) => (error ? setError(historyError(error)) : setHistory(data)));

    finishSignIn()
      .then(async (backFromGoogle) => {
        await ensureUser();
        await load();
        if (backFromGoogle) document.getElementById("chat")?.scrollIntoView();
      })
      .catch((e) => setError(errorText(e)));

    const { data } = db.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      // deferred: supabase must not be called from inside this callback
      if (event === "SIGNED_IN") setTimeout(load);
      if (event === "SIGNED_OUT") {
        idRef.current = null;
        setConversationId(null);
        setMessages([]);
        setHistory([]);
        setEnded(false);
        roadmapRef.current = null;
        setRoadmapState(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  const signIn = () => signInWithGoogle().catch((e) => setError(`Google sign-in didn't start: ${errorText(e)}`));

  const setId = (id: string | null) => {
    idRef.current = id;
    setConversationId(id);
  };

  const save = async (id: string, msg: Msg) => {
    const { error } = await db!.from("messages").insert({ conversation_id: id, role: msg.role, text: msg.text, diagram: msg.diagram ?? null });
    if (error) throw error;
  };

  const setRoadmap = (r: Roadmap | null) => {
    roadmapRef.current = r;
    setRoadmapState(r);
  };

  // A new phase replaces the plan; a finished topic is ticked off. Saved with the chat.
  const updateRoadmap = (id: string | null, reply: TutorReply) => {
    const current = roadmapRef.current;
    let next = current;
    if (reply.phase) next = { ...reply.phase, done: [] };
    else if (current && reply.topicDone) {
      const topic = current.topics.find((t) => t.toLowerCase() === reply.topicDone!.toLowerCase());
      if (topic && !current.done.includes(topic)) next = { ...current, done: [...current.done, topic] };
    }
    if (next === current) return;
    setRoadmap(next);
    if (!db || !id) return;
    setHistory((h) => h.map((c) => (c.id === id ? { ...c, roadmap: next } : c)));
    db.from("conversations").update({ roadmap: next }).eq("id", id).then(({ error }) => error && setError(historyError(error)));
  };

  const markEnded = (id: string) => {
    const ended_at = new Date().toISOString();
    setHistory((h) => h.map((c) => (c.id === id ? { ...c, ended_at } : c)));
    db!.from("conversations").update({ ended_at }).eq("id", id).then(({ error }) => error && setError(historyError(error)));
  };

  // Stops a pending reply and closes the chat for good.
  const end = () => {
    stopped.current = true;
    pending.current?.abort();
    setTyping(false);
    setEnded(true);
    if (db && idRef.current) markEnded(idRef.current);
  };

  // Cancels anything in flight before switching to another chat.
  const leave = () => {
    stopped.current = true;
    pending.current?.abort();
    setTyping(false);
  };

  const send = async (text: string) => {
    const userMsg: Msg = { role: "user", text };
    const conversation = [...messages, userMsg];
    stopped.current = false;
    setError("");
    setMessages((m) => [...m, userMsg]);
    setTyping(true);

    let id = idRef.current;
    if (db) {
      try {
        if (!id) {
          await ensureUser();
          const { data, error } = await db.from("conversations").insert({ title: text.slice(0, 60) }).select(CONVERSATION_FIELDS).single();
          if (error) throw error;
          id = data.id;
          setId(data.id);
          setHistory((h) => [data, ...h]);
          if (stopped.current) markEnded(data.id);
        }
        await save(id!, userMsg);
      } catch (e) {
        setError(historyError(e));
      }
    }
    if (stopped.current) return;

    // goodbyes are answered here, so they don't use up the model's free requests
    const bye = isGoodbye(text);
    let answer: TutorReply = { text: FAREWELL, diagram: null, phase: null, topicDone: null };
    if (!bye) {
      pending.current = new AbortController();
      try {
        answer = await tutorReply(conversation, roadmapRef.current, pending.current.signal);
      } catch (e) {
        if (!stopped.current) {
          setError(errorText(e));
          setTyping(false);
        }
        return;
      }
      if (stopped.current) return;
    }

    // a new phase is drawn as its own diagram
    const reply: Msg = { role: "tutor", text: answer.text, diagram: answer.phase ? phaseDiagram(answer.phase) : answer.diagram, fresh: true };
    updateRoadmap(id, answer);
    setMessages((m) => [...m, reply]);
    setTyping(false);
    if (db && id) save(id, reply).catch((e) => setError(historyError(e)));
    if (bye) end();
  };

  const open = async (c: Conversation) => {
    if (!db) return;
    leave();
    const { data, error } = await db.from("messages").select("role, text, diagram").eq("conversation_id", c.id).order("id");
    if (error) return setError(historyError(error));
    setMessages(data as Msg[]);
    setId(c.id);
    setEnded(!!c.ended_at);
    setRoadmap(c.roadmap);
  };

  const reset = () => {
    leave();
    setMessages(initial);
    setId(null);
    setEnded(false);
    setRoadmap(null);
  };

  return { messages, typing, send, reset, open, end, ended, history, conversationId, error, user, signIn, signOut, roadmap };
}
