import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanReply, phaseDiagram, toMermaid } from "./lesson.ts";

test("keeps a well-formed reply with a diagram", () => {
  const r = cleanReply(
    JSON.stringify({
      text: "A request travels to the server.",
      diagram: { nodes: [{ id: "c", label: "Client" }, { id: "s", label: "Server" }], edges: [{ from: "c", to: "s", label: "HTTP" }] },
    }),
  );
  assert.equal(r.text, "A request travels to the server.");
  assert.equal(r.diagram.nodes.length, 2);
  assert.equal(r.phase, null);
});

test("drops broken parts instead of failing", () => {
  const r = cleanReply(
    JSON.stringify({
      text: "Hi",
      diagram: { nodes: [{ id: "a", label: "Only one" }], edges: [{ from: "a", to: "ghost" }] },
      phase: { number: 7, title: "Nope", topics: ["x"] },
    }),
  );
  assert.equal(r.diagram, null); // one node is not a diagram
  assert.equal(r.phase, null); // phases are 1 to 3
});

test("treats non-JSON as plain text, and empty as no reply", () => {
  assert.equal(cleanReply("Just words").text, "Just words");
  assert.equal(cleanReply("   "), null);
  assert.equal(cleanReply(JSON.stringify({ text: "" })), null);
});

test("mermaid output escapes labels and ignores model ids", () => {
  const src = toMermaid({
    nodes: [{ id: "weird id;", label: 'Say "hi"\nnow' }, { id: "b", label: "B" }],
    edges: [{ from: "weird id;", to: "b", label: "goes" }],
  });
  assert.match(src, /n0\["Say #quot;hi#quot; now"\]/);
  assert.match(src, /n0 -->\|"goes"\| n1/);
  assert.doesNotMatch(src, /weird id/);
});

test("a phase becomes a chain of its topics", () => {
  const d = phaseDiagram({ number: 1, title: "Basics", topics: ["Variables", "Loops"] });
  assert.deepEqual(d.edges, [{ from: "phase", to: "t0" }, { from: "t0", to: "t1" }]);
  assert.equal(d.nodes[0].label, "Phase 1: Basics");
});
