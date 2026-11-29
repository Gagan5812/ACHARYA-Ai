import { test } from "node:test";
import assert from "node:assert/strict";
import { isGoodbye } from "./goodbye.ts";

test("ends on short sign-offs", () => {
  for (const t of ["bye", "Bye!", "ok bye thanks", "Goodbye", "see you tomorrow", "thanks, good night", "bye-bye"]) {
    assert.equal(isGoodbye(t), true, t);
  }
});

test("keeps going on questions, long messages and lookalike words", () => {
  for (const t of [
    "how do I say goodbye in Spanish?",
    "explain why a bye week matters in league scheduling",
    "byte",
    "let's learn about bypass surgery",
    "hello",
  ]) {
    assert.equal(isGoodbye(t), false, t);
  }
});
