import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { initEngine, parse } from "../src/index.js";
import { initModel, valid_lexical } from "../src/model.js";

// Keep explicit-input initialization isolated from tests that initialize
// without arguments: each tier memoizes its first initialization promise.
it("initializes the engine with the caller's compiled wasm module", async () => {
  const bytes = await readFile(
    new URL("../vendor/leptris-wasm/leptris_bg.wasm", import.meta.url),
  );
  const module = await WebAssembly.compile(bytes);
  await initEngine(module);

  const doc = await parse("<root><child>text</child></root>");
  expect(doc.rootName()).toBe("root");
  expect(doc.xpath("/root/child")).toBe("text");
});

it("initializes the model with the caller's compiled wasm module", async () => {
  const bytes = await readFile(
    new URL("../vendor/moxml-wasm/moxml_bg.wasm", import.meta.url),
  );
  const module = await WebAssembly.compile(bytes);
  await initModel(module);

  expect(valid_lexical("xs:boolean", "true")).toBe(true);
  expect(valid_lexical("xs:boolean", "invalid")).toBe(false);
});
