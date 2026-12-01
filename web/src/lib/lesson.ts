// Shapes the tutor returns, and the helpers that make them safe to draw.

export type Diagram = { nodes: { id: string; label: string }[]; edges: { from: string; to: string; label?: string }[] };
export type Phase = { number: number; title: string; topics: string[] };
export type Roadmap = Phase & { done: string[] };
export type TutorReply = { text: string; diagram: Diagram | null; phase: Phase | null; topicDone: string | null };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []);

function cleanDiagram(raw: unknown): Diagram | null {
  const d = raw as Partial<Diagram> | null;
  const nodes = list(d?.nodes)
    .map((n) => ({ id: str(n?.id, 40), label: str(n?.label, 60) }))
    .filter((n) => n.id && n.label)
    .slice(0, 10);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = list(d?.edges)
    .map((e) => ({ from: str(e?.from, 40), to: str(e?.to, 40), label: str(e?.label, 40) || undefined }))
    .filter((e) => ids.has(e.from) && ids.has(e.to));
  return nodes.length >= 2 ? { nodes, edges } : null;
}

export function cleanPhase(raw: unknown): Phase | null {
  const p = raw as Partial<Phase> | null;
  const number = Number(p?.number);
  const topics = list(p?.topics).map((t) => str(t, 80)).filter(Boolean).slice(0, 10);
  if (![1, 2, 3].includes(number) || topics.length === 0) return null;
  return { number, title: str(p?.title, 60) || `Phase ${number}`, topics };
}

// The model's JSON is untrusted: keep only well-formed parts. Plain text (not JSON) is kept as the answer.
export function cleanReply(raw: string): TutorReply | null {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return raw.trim() ? { text: raw.trim(), diagram: null, phase: null, topicDone: null } : null;
  }
  const text = str(data?.text, 6000);
  if (!text) return null;
  return { text, diagram: cleanDiagram(data.diagram), phase: cleanPhase(data.phase), topicDone: str(data.topicDone, 80) || null };
}

// A new phase is drawn as its topics in teaching order.
export const phaseDiagram = (p: Phase): Diagram => ({
  nodes: [{ id: "phase", label: `Phase ${p.number}: ${p.title}` }, ...p.topics.map((t, i) => ({ id: `t${i}`, label: t }))],
  edges: p.topics.map((_, i) => ({ from: i ? `t${i - 1}` : "phase", to: `t${i}` })),
});

const quote = (s: string) => `"${s.replace(/"/g, "#quot;").replace(/[\r\n]+/g, " ")}"`;

// Mermaid source with our own node ids, so model-chosen ids or labels can't break the syntax.
export function toMermaid(d: Diagram) {
  const key = new Map(d.nodes.map((n, i) => [n.id, `n${i}`]));
  return [
    "flowchart TD",
    ...d.nodes.map((n) => `  ${key.get(n.id)}[${quote(n.label)}]`),
    ...d.edges.map((e) => `  ${key.get(e.from)} -->${e.label ? `|${quote(e.label)}|` : ""} ${key.get(e.to)}`),
  ].join("\n");
}
