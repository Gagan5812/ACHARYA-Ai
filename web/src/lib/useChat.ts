"use client";

import { useEffect, useRef, useState } from "react";
import { isGoodbye } from "@/lib/goodbye";
import { ensureUser, supabase } from "@/lib/supabase";

export type Msg = { role: "user" | "tutor"; text: string; fresh?: boolean };
export type Conversation = { id: string; title: string; ended_at: string | null; created_at: string };

// shortcut: canned replies stand in for the tutor, replace with the Claude API call in the next milestone
function tutorReply(text: string, isFirst: boolean) {
  return isFirst
    ? `Good goal. Before I build your path for “${text}”, tell me where you're starting from: have you studied anything close to this before?`
    : "Live teaching isn't connected yet. This preview shows the chat design; the tutor arrives in the next milestone.";
}

const FAREWELL = "Goodbye, and well done today. Start a new chat whenever you want to keep learning.";

const errorText = (e: unknown) => (e as { message?: string })?.message ?? String(e);

export function useChat() {
  const db = supabase;
  const initial: Msg[] = [];
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [typing, setTyping] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [history, setHistory] = useState<Conversation[]>([]);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  // refs, because end() can be clicked while send() is still awaiting the database
  const idRef = useRef<string | null>(null);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!db) return;
    ensureUser()
      .then(() => db.from("conversations").select("id, title, ended_at, created_at").order("created_at", { ascending: false }))
      .then(({ data, error }) => (error ? setError(error.message) : setHistory(data)))
      .catch((e) => setError(errorText(e)));
  }, [db]);

  const setId = (id: string | null) => {
    idRef.current = id;
    setConversationId(id);
  };

  const save = async (id: string, msg: Msg) => {
    const { error } = await db!.from("messages").insert({ conversation_id: id, role: msg.role, text: msg.text });
    if (error) throw error;
  };

  const markEnded = (id: string) => {
    const ended_at = new Date().toISOString();
    setHistory((h) => h.map((c) => (c.id === id ? { ...c, ended_at } : c)));
    db!.from("conversations").update({ ended_at }).eq("id", id).then(({ error }) => error && setError(error.message));
  };

  // Stops a pending reply and closes the chat for good.
  const end = () => {
    stopped.current = true;
    clearTimeout(timer.current);
    setTyping(false);
    setEnded(true);
    if (db && idRef.current) markEnded(idRef.current);
  };

  // Cancels anything in flight before switching to another chat.
  const leave = () => {
    stopped.current = true;
    clearTimeout(timer.current);
    setTyping(false);
  };

  const send = async (text: string) => {
    const isFirst = !messages.some((m) => m.role === "user");
    const userMsg: Msg = { role: "user", text };
    stopped.current = false;
    setMessages((m) => [...m, userMsg]);
    setTyping(true);

    let id = idRef.current;
    if (db) {
      try {
        if (!id) {
          await ensureUser();
          const { data, error } = await db.from("conversations").insert({ title: text.slice(0, 60) }).select("id, title, ended_at, created_at").single();
          if (error) throw error;
          id = data.id;
          setId(data.id);
          setHistory((h) => [data, ...h]);
          if (stopped.current) markEnded(data.id);
        }
        await save(id!, userMsg);
      } catch (e) {
        setError(errorText(e));
      }
    }
    if (stopped.current) return;

    timer.current = setTimeout(() => {
      const bye = isGoodbye(text);
      const reply: Msg = { role: "tutor", text: bye ? FAREWELL : tutorReply(text, isFirst), fresh: true };
      setMessages((m) => [...m, reply]);
      setTyping(false);
      if (db && id) save(id, reply).catch((e) => setError(errorText(e)));
      if (bye) end();
    }, 900);
  };

  const open = async (c: Conversation) => {
    if (!db) return;
    leave();
    const { data, error } = await db.from("messages").select("role, text").eq("conversation_id", c.id).order("id");
    if (error) return setError(error.message);
    setMessages(data as Msg[]);
    setId(c.id);
    setEnded(!!c.ended_at);
  };

  const reset = () => {
    leave();
    setMessages(initial);
    setId(null);
    setEnded(false);
  };

  return { messages, typing, send, reset, open, end, ended, history, conversationId, error };
}
