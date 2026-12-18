# moxml

The moxml XML processing model — TypeScript implementation.

moxml is a *correct/harmonized* XML model engine: it does not parse XML itself. Engines parse and evaluate; moxml owns the single committed answer to every semantic question — node identity and document order, namespaces, XPath 1.0 result semantics, serialization, XSD validation semantics, error shapes — so that *which engine is running* is a deployment decision, never an API decision.

## The contract

The normative contract is the moxml processing model: [`docs/_references/processing-model.adoc`](https://github.com/moxml/moxml-ruby/blob/main/docs/_references/processing-model.adoc) in moxml/moxml-ruby, pinned executable expectations in `spec/consistency/`. It is living and versioned — not a frozen interface snapshot. Every face implemented here carries mirrored conformance pins so cross-language agreement is tested, never assumed.

## Scope of this package

- **Engine backend (v1, only)**: leptris-wasm — the same engine everywhere, no browser-vs-Node divergence. Runs in browsers and Node.
- **Model faces mirrored from moxml-rs**: document order, error taxonomy, validation semantics, serialization contracts.
- **Acceptance baseline**: the faces the legacy Opal surface pinned (parse, XPath, serialize, builder, entities) — the Opal suite's expectations become this package's acceptance tests.

Non-goals (v1): DOM / xmldom alternate backends (later, only behind the same cross-backend conformance gates), HTML parsing.

## Initialization

The wasm engine starts on first use, or explicitly with `initEngine()` / `initModel()`:

- **Node and Bun**: automatic. The bytes are read through `process.getBuiltinModule("fs/promises")`, so no `node:*` import appears in the module graph.
- **Browsers**: automatic. The bundler resolves the `.wasm` URL from `import.meta.url`.
- **Edge runtimes (workerd and similar)**: pass the compiled `WebAssembly.Module` to `initEngine(module)` / `initModel(module)` (module-based init, see #41).

The module graph reachable from the main entry contains no `node:*` imports, so bundling for the browser or an edge runtime never pulls in a Node builtin. `test/module-graph.test.ts` guards this.

## Roadmap

See [docs/architecture.md](docs/architecture.md) for the layered architecture and phased plan (shared across moxml, moxml-rs, moxml-ts).

## Team

Permissions mirror [moxml/moxml-ruby](https://github.com/moxml/moxml-ruby) (staff admin; developers/ci/editors push). All changes via PRs.

## Gaps that need a wasm export (not shimmed here)

These need a change in moxml-rs / leptris, so they are not faked in TypeScript;
`test/codec-faces.test.ts` pins each so it goes red when the export lands.

- Parse policy: a parse-options argument with a maximum entity expansion
  (a 10^6x entity bomb currently expands in full).

Comment, CDATA and processing-instruction constructors, attribute removal
and parse-error positions shipped in leptris-wasm 1.6.16; the Document face
exposes `createComment`, `createCData` and `createProcessingInstruction`.
