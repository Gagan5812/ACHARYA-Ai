import { CONTEXT_TURNS } from "@/lib/context";

// Free-tier Gemini models, tried in order: free models are often "busy", so a busy one falls through to the next.
const MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];

const SYSTEM = `You are acharya.ai, a patient personal teacher. Your replies appear as handwriting on a page, so write plain sentences only: no markdown, no asterisks, no bullet symbols, no headings, no code fences (write short code inline if you must).

How you teach:
- When a learner names a goal, first ask one or two short questions about what they already know before teaching.
- Teach one small concept at a time, in simple words, with an everyday example or analogy.
- End most replies with one question that checks understanding or invites them to try something.
- When they answer, say clearly what was right, explain any mistake gently, then build on it.
- If they are stuck, give a hint first; give the full answer only if they ask again.
- Keep replies under 120 words unless they ask for more detail.
- If you are not sure something is correct, say so rather than guessing.`;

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

  let recent = (turns as Turn[]).slice(-CONTEXT_TURNS);
  recent = recent.slice(Math.max(0, recent.findIndex((t) => t.role === "user")));

  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: recent.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.text }] })),
  };
  const request = JSON.stringify(payload);
  // `npm run dev` only: print exactly what Google receives, in the terminal running the app
  if (debug) console.log("\n──── Sent to Gemini ────\n" + JSON.stringify(payload, null, 2));

  let busy = false;
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: request,
      signal: AbortSignal.timeout(25_000),
    }).catch(() => null);

    // timed out, overloaded or rate-limited: try the next model
    if (!res || res.status === 429 || res.status === 503) {
      if (debug) console.log(`\n──── ${model} skipped: ${res ? `HTTP ${res.status}` : "timed out"}, trying the next model ────`);
      busy ||= res?.status === 429;
      continue;
    }
    const data = await res.json().catch(() => null);
    if (debug) console.log(`\n──── Gemini replied (${model}, HTTP ${res.status}) ────\n` + JSON.stringify(data, null, 2));
    if (!res.ok) return fail(`The model returned an error: ${data?.error?.message ?? res.status}`, 502);

    const parts: { text?: string; thought?: boolean }[] = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
    if (!text) return fail("acharya.ai didn't write a reply. Try rephrasing your message.", 502);
    return Response.json({ text });
  }

  return busy
    ? fail("The free model's limit is used up for now. Try again in a minute, or tomorrow if the daily limit is reached.", 429)
    : fail("The free models are busy right now. Try again in a minute.", 503);
}
