// Engine-tier binding: lazy, environment-aware initialization of the
// vendored leptris-wasm bundle. The bundle is pinned by
// scripts/fetch-wasm.sh (.pin records the leptris-rs release); Node
// reads the file, browsers let the bundler resolve the URL.
import {
  c14n_canonicalize as wasmC14nCanonicalize,
  default as wasmInit,
  initSync,
  parse_html as wasmParseHtml,
  serialize_with_options as wasmSerializeWithOptions,
  type InitInput,
  type InitOutput,
  type WasmDocument as NativeDocument,
} from "../vendor/leptris-wasm/leptris.js";
import { readWasmBytes } from "./wasm-bytes.js";

/** Canonicalize (C14N 1.0, comments stripped): the engine's
 * canonical form — sorted attributes, long-form empties, expanded
 * references — the shape the conformance dataset's c14n family
 * pins. */
export async function c14nCanonicalize(xml: string): Promise<string> {
  await engine();
  return wasmC14nCanonicalize(xml, false);
}

/** Serialize with emitter options (indent, expand_empty): the
 * long-form-empty posture the conformance dataset's serialization
 * family pins. */
export async function serializeWithOptions(
  xml: string,
  indent: number,
  expandEmpty: boolean,
): Promise<string> {
  await engine();
  return wasmSerializeWithOptions(xml, indent, expandEmpty);
}

let initPromise: Promise<InitOutput> | null = null;

function wasmUrl(): URL {
  return new URL("../vendor/leptris-wasm/leptris_bg.wasm", import.meta.url);
}

async function startEngine(input?: InitInput): Promise<InitOutput> {
  if (input) return wasmInit({ module_or_path: input });
  const runningInNode =
    typeof process !== "undefined" &&
    Object.prototype.hasOwnProperty.call(process.versions, "node");
  if (runningInNode) {
    const bytes = await readWasmBytes(wasmUrl());
    if (bytes === undefined) {
      throw new Error(
        "Node auto-init requires process.getBuiltinModule; pass the wasm bytes to initEngine(bytes).",
      );
    }
    return initSync({ module: bytes });
  }
  return wasmInit(wasmUrl());
}

export async function initEngine(input?: InitInput): Promise<void> {
  const pending = initPromise ?? (initPromise = startEngine(input));
  try {
    await pending;
  } catch (err) {
    // A failed attempt is not memoized: the caller may retry with a
    // different input (e.g. a compiled module after an auto-init that
    // had no wasm source in this runtime, #47).
    if (initPromise === pending) initPromise = null;
    throw err;
  }
}

/** The WHATWG HTML parse on the engine tier (the wasm face shipped
 * with the tier-2 faces; leptris-rs#22's ask). One engine everywhere:
 * HTML parses through leptris too, never a second parser. */
export async function parseHtml(html: string): Promise<NativeDocument> {
  await initEngine();
  return wasmParseHtml(html);
}

export async function engine(): Promise<InitOutput> {
  await initEngine();
  return initPromise!;
}
