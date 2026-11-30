import { spawnSync } from "node:child_process";
import { describe, expect, test } from "bun:test";

// Some of these once made the parser run forever.
const unfinished = [
  "IF FUNCTION",
  "IF FUNCTION MOD",
  "IF FUNCTION MOD\n\n",
  "IF A = 1 OR FUNCTION MOD",
  "IF A = 1 DISPLAY B ELSE IF FUNCTION MOD",
  "IF A = 1 IF FUNCTION",
  "EVALUATE A WHEN FUNCTION MOD",
  "SEARCH FUNCTION MOD",
  "PERFORM UNTIL FUNCTION MOD",
  "PERFORM UNTIL A = 1 IF FUNCTION MOD",
  "IF FUNCTION MOD(1 2)",
  "IF FUNCTION MOD(1 2",
  "DISPLAY FUNCTION",
  "COMPUTE A = FUNCTION",
  "SET A TO FUNCTION PI",
].flatMap((code) => [
  "       PROCEDURE DIVISION.\n       MAIN.\n           " + code,
  "       PROCEDURE DIVISION.\n           " + code,
  "       PROCEDURE DIVISION.\n       A SECTION.\n       B.\n           MOVE 1 TO C. " + code,
]);

const programs = [
  `000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. GARDEN.
000300 AUTHOR. A GARDENER
000400     WHO LIKES PLANTS.
000500 ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT PLOT-FILE ASSIGN TO "plots.txt"
              ORGANIZATION IS LINE SEQUENTIAL.
       REPOSITORY.
           FUNCTION ALL INTRINSIC.
       DATA DIVISION.
       FILE SECTION.
       FD PLOT-FILE.
       01 PLOT-LINE PIC X(80).
       WORKING-STORAGE SECTION.
      * The plants and their heights.
       01 WS-PLANTS.
          05 WS-PLANT OCCURS 5 TIMES INDEXED BY WS-I PIC IS X(10).
          05 FILLER PIC $$$,$$9.99- VALUE ZERO.
       77 WS-TOTAL PIC 9(5)V99 COMP-3 VALUE 12.50.
       77 WS-NAME PIC X(40) VALUE "A long name that goes
      -    "on over the line".
       PROCEDURE DIVISION.
       MAIN-LOGIC SECTION.
       START-UP.
           PERFORM VARYING WS-I FROM 1 BY 1 UNTIL WS-I > 5
              IF FUNCTION MOD(WS-I 2) = 0 AND NOT WS-TOTAL > 3
                 DISPLAY "It's " FUNCTION TRIM(WS-PLANT(WS-I))
              ELSE
                 IF WS-TOTAL = FUNCTION PI THEN
                    ADD 1 TO WS-TOTAL GIVING WS-TOTAL
                 END-IF
              END-IF
           END-PERFORM
           EVALUATE TRUE ALSO FUNCTION LENGTH(WS-NAME)
              WHEN WS-TOTAL > 10 ALSO 3 PERFORM WATER-PLANTS THRU DONE
              WHEN OTHER PERFORM WATER-PLANTS 3 TIMES
           END-EVALUATE.
           SEARCH WS-PLANT
              AT END DISPLAY X"0A" UPON CONSOLE
              WHEN WS-PLANT(WS-I) = SPACES NEXT SENTENCE
           END-SEARCH.
           IF FUNCTION MAX(WS-TOTAL 2) > 1 GO TO DONE.
           COMPUTE WS-TOTAL ROUNDED = (WS-TOTAL ** 2) / -3.5.
       WATER-PLANTS.
           STRING WS-NAME(1:4) DELIMITED BY SIZE INTO WS-NAME
           END-STRING.
       DONE.
           EXIT PROGRAM.
       END PROGRAM GARDEN.
`,
  `       identification division.
       program-id. short.
       data division.
       working-storage section.
       01 n pic 99.
       procedure division using n.
         if function mod(n 3) = 0 and function mod(n 5) = 0 *> both
           display "both" else display 'neither'
         end-if
         perform until function max(n 1) > 5 add 1 to n end-perform
       if n = function e`,
];

// A child process parses the programs, so that a parse that never ends can
// be stopped.
function parseInChild(documents: string[], parseDocument: string, timeout: number) {
  let script = `
    import { readFileSync } from "node:fs";
    import { TreeFragment } from "@lezer/common";
    import { cobolLanguage } from ${JSON.stringify(new URL("../dist/index.js", import.meta.url).pathname)};
    function parse(code, end, fragments) {
      let tree = cobolLanguage.parser.parse(code.slice(0, end), fragments);
      if (tree.length != end) throw new Error("Stopped early in " + JSON.stringify(code.slice(0, end)));
      return tree;
    }
    for (let code of JSON.parse(readFileSync(0, "utf8"))) { ${parseDocument} }
  `;
  let { signal, stderr } = spawnSync(process.execPath, ["--eval", script], {
    cwd: import.meta.dirname,
    input: JSON.stringify(documents),
    timeout,
    encoding: "utf8",
  });
  return { signal, stderr };
}

const finished = { signal: null, stderr: "" };

describe("unfinished code", () => {
  for (let code of unfinished) {
    test(JSON.stringify(code), () => {
      expect(parseInChild([code], "parse(code, code.length)", 4000)).toEqual(finished);
    });
  }

  test("cut off at any position", () => {
    let parsePrefixes = "for (let end = 0; end <= code.length; end++) parse(code, end)";
    expect(parseInChild(programs, parsePrefixes, 20000)).toEqual(finished);
  }, 30000);

  test("typed one character at a time", () => {
    let typeProgram = `
      let tree = parse(code, 0);
      for (let end = 1; end <= code.length; end++) {
        let typed = { fromA: end - 1, toA: end - 1, fromB: end - 1, toB: end };
        tree = parse(code, end, TreeFragment.applyChanges(TreeFragment.addTree(tree), [typed]));
      }`;
    expect(parseInChild(programs, typeProgram, 20000)).toEqual(finished);
  }, 30000);
});
