// The cross-language conformance runner (moxml-ts): every row of the
// vendored dataset (fetched at the moxml-rs pin by fetch-wasm.sh)
// must answer through the wasm faces exactly as the Ruby pins expect.
// Missing rows are failures — coverage is part of conformance. The
// regex family compiles the JS-dialect translation through the real
// JS engine (u flag).
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  canonicalDigestXml,
  canonicalizeXml,
  initModel,
  RegistryFace,
  translate_regex_js,
  valid_lexical,
  WildcardFace,
} from "../src/model.js";
import { c14nCanonicalize, serializeWithOptions } from "../src/engine.js";
import { parse } from "../src/document.js";
import { compileXsd } from "../src/xsd.js";
import { strict_admission_findings } from "../src/model.js";

const dataset = JSON.parse(
  await readFile(new URL("./data/moxml-conformance.json", import.meta.url), "utf8"),
);

beforeAll(async () => {
  await initModel();
});

describe("conformance: builtin_lexical", () => {
  it("carries the family", () => {
    expect(dataset.cases.builtin_lexical.length).toBeGreaterThanOrEqual(80);
  });

  it("answers every row through the wasm face", () => {
    for (const row of dataset.cases.builtin_lexical) {
      expect(valid_lexical(row.type, row.lexical), `${row.type} ${row.lexical}`).toBe(
        row.valid,
      );
    }
  });
});

describe("conformance: xsd_regex_translation", () => {
  it("carries the family", () => {
    expect(dataset.cases.xsd_regex_translation.length).toBeGreaterThanOrEqual(20);
  });

  it("answers every row through the JS engine on the wasm translation", () => {
    for (const row of dataset.cases.xsd_regex_translation) {
      const js = translate_regex_js(row.pattern);
      if (row.translatable) {
        expect(js, `${row.pattern}: dataset says translatable`).toBeDefined();
        let answer: boolean | undefined;
        try {
          answer = new RegExp(js!, "u").test(row.value);
        } catch (e) {
          throw new Error(`${row.pattern}: JS rejects the translation: ${String(e)}`);
        }
        expect(answer, `${row.pattern} on ${JSON.stringify(row.value)}`).toBe(row.matches);
      } else {
        expect(js, `${row.pattern}: dataset says NOT translatable`).toBeUndefined();
      }
    }
  });
});

describe("conformance: schema_wildcards", () => {
  it("carries the family", () => {
    expect(dataset.cases.schema_wildcards.length).toBeGreaterThanOrEqual(20);
  });

  it("answers every row through the wasm face", () => {
    for (const row of dataset.cases.schema_wildcards) {
      const w = new WildcardFace(
        row.constraint,
        row.process,
        row.not_namespace,
        row.not_qname,
      );
      expect(w.covers(row.item_namespace), `covers ${row.constraint} ${row.item_namespace}`).toBe(
        row.covers,
      );
      const exclusion = w.negative_exclusion(
        row.item_qname,
        row.item_namespace,
        row.defined,
        row.sibling_names,
      );
      expect(exclusion ?? null, `exclusion ${row.constraint} ${row.item_qname}`).toBe(
        row.exclusion,
      );
      w.free();
    }
  });
});

describe("conformance: entity_registry", () => {
  it("carries the family", () => {
    expect(dataset.cases.entity_registry.length).toBeGreaterThanOrEqual(10);
  });

  it("answers every row through the wasm face", () => {
    for (const row of dataset.cases.entity_registry) {
      const names = Object.keys(row.seed);
      const lexicals = names.map((n) => row.seed[n] as string);
      const registry = new RegistryFace(names, lexicals);
      const label = `seed ${JSON.stringify(row.seed)} ${row.qname}/${row.qcp}`;
      expect(registry.declared(row.qname), `declared ${label}`).toBe(row.declared);
      expect(registry.codepoint_for_name(row.qname) ?? null, `codepoint ${label}`).toBe(
        row.codepoint,
      );
      expect(registry.names_for_codepoint(row.qcp), `names ${label}`).toEqual(row.names);
      expect(
        registry.primary_name_for_codepoint(row.qcp) ?? null,
        `primary ${label}`,
      ).toBe(row.primary);
      expect(RegistryFace.standard_entity(row.qcp), `standard ${label}`).toBe(row.standard);
      expect(
        registry.should_restore(row.qcp, row.restore_entities, row.mode),
        `restore ${label}`,
      ).toBe(row.restore);
      registry.free();
    }
  });
});

// Families 5-7 (#10): serialization, c14n, xsd_structural — the
// dataset is at schema 5 (the v0.1.3 moxml-rs pin).
//
// Coverage status: FULLY wired at the leptris-v1.6.19 pin — every
// row of all three families answers through the wasm tier. The
// leptris-v1.6.18 bundle diverged from native (its freestanding
// shim's *printf returned 0, so the engine's `out += sprintf(...)`
// emitters never advanced: attribute charrefs vanished on serialize
// and c14n emitted mangled bytes); 1.6.19 carries the shim fix and
// answers the dataset identically to native (leptris-rs#69).
describe("conformance: xsd_structural", () => {
  it("carries the family", () => {
    expect(dataset.cases.xsd_structural.length).toBeGreaterThanOrEqual(6);
  });

  it("answers every row through the wasm engine tier + the strict admission face", async () => {
    // The facade answer = the raw engine verdict AND the strict
    // wildcard admission re-check (the model owns the committed
    // answer on every tier — moxml-rs#17, shipped at the v0.1.3 pin
    // as strict_admission_findings). The re-check closes the
    // strict-admission-undeclared gap the raw engine has.
    for (const row of dataset.cases.xsd_structural) {
      const schema = await compileXsd(row.schema as string);
      const doc = await parse(row.instance as string);
      const { valid, errors } = schema.validate(doc);
      const findings = strict_admission_findings(
        row.schema as string,
        row.instance as string,
      );
      const facadeValid = valid && findings.length === 0;
      const label = `${row.id}: ${errors.join("; ")} ${findings.join(",")}`;
      expect(facadeValid, label).toBe(row.valid);
      schema.dispose();
      doc.dispose();
    }
  });
});

describe("conformance: serialization", () => {
  it("carries the family", () => {
    expect(dataset.cases.serialization.length).toBeGreaterThanOrEqual(20);
  });

  it("answers every row through the wasm serialize face", async () => {
    // serialize_with_options(0, true) delivers the Ruby facade's
    // committed answers: long-form empties, the escaping shapes
    // (attribute charrefs re-escape as numeric references per XML
    // Structures §3.3.3), namespace declarations verbatim — every
    // row, at the leptris-v1.6.19 shim fix.
    for (const row of dataset.cases.serialization) {
      const out = await serializeWithOptions(row.input as string, 0, true);
      expect(out, `row ${row.id}`).toBe(row.output);
    }
  });
});

describe("conformance: c14n", () => {
  it("carries the family", () => {
    expect(dataset.cases.c14n.length).toBeGreaterThanOrEqual(14);
  });

  it("answers every row byte-identically through the engine c14n face", async () => {
    // The canonical form — sorted attributes, long-form empties,
    // expanded references, comments dropped — byte-identical to the
    // Ruby reference and the native build, at the leptris-v1.6.19
    // shim fix (the v1.6.18 wasm32 build mangled these rows).
    for (const row of dataset.cases.c14n) {
      expect(await c14nCanonicalize(row.input as string), `row ${row.id}`).toBe(
        row.canonical,
      );
    }
  });

  it("answers every row through the model C14N + canonical digest face", () => {
    // The moxml-wasm model face (moxml-rs 0.1.10): the same canonical
    // bytes, plus the lowercase SHA-256 digest of the canonical form
    // (the Canon.digest_xml shape).
    for (const row of dataset.cases.c14n) {
      expect(canonicalizeXml(row.input as string), `row ${row.id}`).toBe(
        row.canonical,
      );
      expect(canonicalDigestXml(row.input as string), `digest ${row.id}`).toBe(
        createHash("sha256").update(row.canonical as string).digest("hex"),
      );
    }
  });
});
