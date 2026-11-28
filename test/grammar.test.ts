import { testTree } from "@lezer/generator/dist/test";
import { cobolLanguage } from "../dist/index.js";

import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { describe, test } from "bun:test";

const caseDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "cases");
const parser = cobolLanguage.parser.configure({ strict: true });

// The test cases use the same format as Lezer's fileTests. We read them
// ourselves because fileTests trims the leading spaces from the code, and
// in fixed-format COBOL the first seven columns matter.
const caseExpr = /\s*#[ \t]*(.*)\n([^]*?)==+>([^]*?)(?:$|\n+(?=#))/gy;

for (const file of fs.readdirSync(caseDir)) {
  if (!/\.txt$/.test(file)) continue;
  const contents = fs.readFileSync(path.join(caseDir, file), "utf8");
  describe(file.replace(/\.txt$/, ""), () => {
    caseExpr.lastIndex = 0;
    for (let m; (m = caseExpr.exec(contents)); ) {
      const name = m[1];
      const text = m[2].replace(/^(?:[ \t]*\n)+/, "").replace(/\s+$/, "");
      const expected = m[3].trim();
      test(name, () => testTree(parser.parse(text), expected));
      if (caseExpr.lastIndex == contents.length) break;
    }
  });
}
