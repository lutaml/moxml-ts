// The model-tier binding: the pure-logic model faces from the
// moxml-wasm bundle — one implementation of the model, bound per
// language (no TS re-port). Same environment-aware init as the
// engine tier.
import {
  default as modelInit,
  initSync as modelInitSync,
  lexical_names,
  strict_admission_findings,
  translate_regex_js,
  valid_lexical,
  WildcardFace,
  RegistryFace,
  type InitInput as ModelInitInput,
  type InitOutput as ModelInitOutput,
} from "../vendor/moxml-wasm/moxml.js";
import { readWasmBytes } from "./wasm-bytes.js";

export {
  lexical_names,
  strict_admission_findings,
  translate_regex_js,
  valid_lexical,
  WildcardFace,
  RegistryFace,
};

let initPromise: Promise<ModelInitOutput> | null = null;

function wasmUrl(): URL {
  return new URL("../vendor/moxml-wasm/moxml_bg.wasm", import.meta.url);
}

async function startModel(input?: ModelInitInput): Promise<ModelInitOutput> {
  if (input) return modelInit({ module_or_path: input });
  const runningInNode =
    typeof process !== "undefined" &&
    Object.prototype.hasOwnProperty.call(process.versions, "node");
  if (runningInNode) {
    const bytes = await readWasmBytes(wasmUrl());
    if (bytes === undefined) {
      throw new Error(
        "Node auto-init requires process.getBuiltinModule; pass the wasm bytes to initModel(bytes).",
      );
    }
    return modelInitSync({ module: bytes });
  }
  return modelInit(wasmUrl());
}

export async function initModel(input?: ModelInitInput): Promise<void> {
  const pending = initPromise ?? (initPromise = startModel(input));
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
