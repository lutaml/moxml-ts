/** Read local WASM without adding a Node builtin to the module graph. */
export async function readWasmBytes(url: URL): Promise<Uint8Array | undefined> {
  const fs = globalThis.process?.getBuiltinModule?.("fs/promises");
  return fs?.readFile(url);
}
