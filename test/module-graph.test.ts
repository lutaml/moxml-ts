import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, it } from "vitest";

it("keeps Node builtins out of the public source module graph", () => {
  const root = fileURLToPath(new URL("../src/", import.meta.url));
  const filesToVisit = [resolve(root, "index.ts")];
  const visited = new Set<string>();
  const forbidden: string[] = [];

  while (filesToVisit.length) {
    const file = filesToVisit.pop()!;
    if (visited.has(file)) continue;
    visited.add(file);
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function visit(node: ts.Node): void {
      let specifier: ts.Node | undefined;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        specifier = node.moduleSpecifier;
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        specifier = node.arguments[0];
      }
      if (specifier && ts.isStringLiteralLike(specifier)) {
        const name = specifier.text;
        if (name.startsWith("node:") || isBuiltin(name)) {
          forbidden.push(`${relative(root, file)}: ${name}`);
        } else if (name.startsWith(".")) {
          const target = resolve(dirname(file), name.replace(/\.js$/, ".ts"));
          if (target.startsWith(root.endsWith(sep) ? root : root + sep)) {
            filesToVisit.push(target);
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }

  expect(forbidden).toEqual([]);
});
