import { CONTEXT_TURNS } from "@/lib/context";
import { cleanPhase, cleanReply, type Roadmap } from "@/lib/lesson";

// Free-tier Gemini models, best first. Free models are often busy or slow, so a busy one falls through to the next.
const MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

// A model that was busy, rate-limited or slow is skipped for a while, so later replies don't wait on it again.
// shortcut: remembered per server instance; on Vercel each instance learns separately, use a shared store if that matters
const restingUntil = new Map<string, number>();
const RATE_LIMITED_REST = 60_000; // 429: quota for this minute is used up
const BUSY_REST = 60_000; // 503: overloaded
const SLOW_REST = 5 * 60_000; // no answer before the timeout
const QUICK_TIMEOUT = 12_000; // when another model can still be tried
const LAST_TIMEOUT = 25_000; // the final model gets longer

// Seconds the host may let this route run: covers the worst case of 12 + 12 + 25 s across three models.
export const maxDuration = 60;

const SYSTEM = `You are acharya.ai, a patient personal teacher. You reply in JSON. "text" is what you write on the page, which appears as handwriting, so write plain sentences only: no markdown, no asterisks, no bullet symbols, no headings, no code fences (write short code inline if you must).

How you teach:
- When a learner names a goal, first ask one or two short questions about what they already know before teaching.
- Teach one small concept at a time, in simple words, with an everyday example or analogy.
- End most replies with one question that checks understanding or invites them to try something.
- When they answer, say clearly what was right, explain any mistake gently, then build on it.
- If they are stuck, give a hint first; give the full answer only if they ask again.
- Keep replies under 120 words unless they ask for more detail.
- If you are not sure something is correct, say so rather than guessing.

The learning roadmap has three phases: Phase 1 foundations, Phase 2 intermediate, Phase 3 advanced.
- Once you know the learner's background, set "phase" to Phase 1: a short title and 4 to 7 topics in teaching order, tailored to what they already know. In "text", introduce Phase 1 in two or three sentences, then start the first topic. Don't list the topics in "text"; they are drawn as a diagram. Don't describe Phase 2 or 3 yet.
- Teach the current phase's topics in order. When the learner shows they understand a topic, for example by answering a check question correctly, set "topicDone" to that topic's exact name.
- When every topic in the current phase is done, congratulate them briefly and set "phase" to the next phase in the same way. After Phase 3, suggest a small project that uses what they learned.
- Otherwise leave "phase" and "topicDone" out.

Diagrams:
- Add "diagram" only when a picture makes the idea clearer: steps in a process, data moving between parts, a cycle, a hierarchy, or how pieces connect. Most replies need none.
- Use at most 8 boxes with labels under 6 words. Edge labels are optional and must be short. Mention the diagram in "text" when you draw one.
- Never add a diagram in the same reply as a new "phase"; the phase is already drawn.`;

// What Gemini must return. Everything except "text" is optional.
const REPLY_SCHEMA = {
  type: "object",
  properties: {
    text: { type: "string" },
    diagram: {
      type: "object",
      properties: {
        nodes: { type: "array", maxItems: 8, items: { type: "object", properties: { id: { type: "string" }, label: { type: "string" } }, required: ["id", "label"] } },
        edges: { type: "array", items: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, label: { type: "string" } }, required: ["from", "to"] } },
      },
      required: ["nodes", "edges"],
    },
    phase: {
      type: "object",
      properties: {
        number: { type: "integer", enum: [1, 2, 3] },
        title: { type: "string" },
        topics: { type: "array", minItems: 1, maxItems: 7, items: { type: "string" } },
      },
      required: ["number", "title", "topics"],
    },
    topicDone: { type: "string" },
  },
  required: ["text"],
};

// The roadmap is stored with the chat and resent every time, so it survives past the last 30 messages.
function roadmapNote(r: Roadmap | null) {
  if (!r) return "Learner's roadmap: not created yet. Learn their background first, then create Phase 1.";
  const topics = r.topics.map((t) => `${t}${r.done.includes(t) ? " (done)" : ""}`).join("; ");
  const next = r.topics.find((t) => !r.done.includes(t));
  return `Learner's roadmap: currently Phase ${r.number}, "${r.title}". Topics in order: ${topics}. ${
    next ? `Teach or continue: ${next}.` : `Every topic is done: move to Phase ${r.number + 1}${r.number === 3 ? " (there is none; suggest a project)" : ""}.`
  }`;
}

type Turn = { role: "user" | "tutor"; text: string };

const debug = process.env.NODE_ENV === "development";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("acharya.ai isn't connected to a model yet: GEMINI_API_KEY is missing.", 500);

  const body = await req.json().catch(() => null);
  const turns: unknown = body?.messages;
  // the app sends at most CONTEXT_TURNS; the cap only guards against oversized requests from elsewhere
  const valid =
    Array.isArray(turns) &&
    turns.length > 0 &&
    turns.length <= 200 &&
    turns.every((t) => (t?.role === "user" || t?.role === "tutor") && typeof t.text === "string");
  if (!valid) return fail("That conversation couldn't be sent. Refresh the page and try again.", 400);
  if ((turns as Turn[]).some((t) => t.text.length > 4000)) return fail("That message is too long. Keep each message under 4,000 characters.", 400);

  const phase = cleanPhase(body?.roadmap);
  const roadmap: Roadmap | null = phase && {
    ...phase,
    done: (Array.isArray(body.roadmap.done) ? body.roadmap.done : []).filter((t: unknown) => phase.topics.includes(t as string)),
  };

  let recent = (turns as Turn[]).slice(-CONTEXT_TURNS);
  recent = recent.slice(Math.max(0, recent.findIndex((t) => t.role === "user")));

  const payload = {
    systemInstruction: { parts: [{ text: `${SYSTEM}\n\n${roadmapNote(roadmap)}` }] },
    contents: recent.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.text }] })),
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: REPLY_SCHEMA },
  };
  const request = JSON.stringify(payload);
  // `npm run dev` only: print exactly what Google receives, in the terminal running the app
  if (debug) console.log("\n──── Sent to Gemini ────\n" + JSON.stringify(payload, null, 2));

  const now = Date.now();
  const ready = MODELS.filter((m) => (restingUntil.get(m) ?? 0) <= now);
  const order = ready.length ? ready : MODELS; // everything resting: try them all anyway
  if (debug && ready.length < MODELS.length) console.log(`\n──── resting: ${MODELS.filter((m) => !ready.includes(m)).join(", ")} ────`);

  let busy = false;
  for (const [i, model] of order.entries()) {
    const last = i === order.length - 1;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: request,
      signal: AbortSignal.timeout(last ? LAST_TIMEOUT : QUICK_TIMEOUT),
    }).catch(() => null);

    // timed out, overloaded or rate-limited: rest this model and try the next one
    if (!res || res.status === 429 || res.status === 503) {
      restingUntil.set(model, Date.now() + (!res ? SLOW_REST : res.status === 429 ? RATE_LIMITED_REST : BUSY_REST));
      if (debug) console.log(`\n──── ${model} skipped: ${res ? `HTTP ${res.status}` : "timed out"}, resting it and trying the next model ────`);
      busy ||= res?.status === 429;
      continue;
    }
    const data = await res.json().catch(() => null);
    if (debug) console.log(`\n──── Gemini replied (${model}, HTTP ${res.status}) ────\n` + JSON.stringify(data, null, 2));
    if (!res.ok) return fail(`The model returned an error: ${data?.error?.message ?? res.status}`, 502);

    const parts: { text?: string; thought?: boolean }[] = data?.candidates?.[0]?.content?.parts ?? [];
    const reply = cleanReply(parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""));
    if (!reply) return fail("acharya.ai didn't write a reply. Try rephrasing your message.", 502);
    // the model sometimes repeats the current phase; only the next phase counts as new
    if (reply.phase && reply.phase.number !== (roadmap?.number ?? 0) + 1) reply.phase = null;
    return Response.json(reply);
  }

  return busy
    ? fail("The free model's limit is used up for now. Try again in a minute, or tomorrow if the daily limit is reached.", 429)
    : fail("The free models are busy right now. Try again in a minute.", 503);
}
