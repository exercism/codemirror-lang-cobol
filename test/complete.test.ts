import { CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, test } from "bun:test";
import { cobol, keywordCompletionSource, localCompletionSource } from "../dist/index.js";

// `|` marks the cursor.
function stateFor(doc: string) {
  let pos = doc.indexOf("|");
  doc = doc.slice(0, pos) + doc.slice(pos + 1);
  let state = EditorState.create({ doc, extensions: [cobol()] });
  // Under load, creating the state may leave the tree half parsed.
  ensureSyntaxTree(state, doc.length, 5000);
  return { state: state.update({}).state, pos };
}

function complete(source: CompletionSource, doc: string, explicit = false) {
  let { state, pos } = stateFor(doc);
  return source(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
}

function labels(result: CompletionResult | null) {
  return result ? result.options.map((o) => o.label) : [];
}

const program = `       IDENTIFICATION DIVISION.
       PROGRAM-ID. counter.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-COUNT PIC 99.
       01 WS-TABLE.
          05 WS-ENTRY OCCURS 5 TIMES INDEXED BY WS-IDX PIC X.
       01 WS-FLAG PIC X.
          88 WS-DONE VALUE "Y".
       PROCEDURE DIVISION.
       MAIN-PARA.
           PERFORM ADD-ONE
           MOVE 1 TO WS-|
           GOBACK.
       ADD-ONE.
           ADD 1 TO WS-COUNT.
`;

describe("local names", () => {
  test("offers data items, indexes, condition names and paragraphs", () => {
    let found = labels(complete(localCompletionSource, program));
    for (let name of ["WS-COUNT", "WS-TABLE", "WS-ENTRY", "WS-IDX", "WS-FLAG", "WS-DONE", "MAIN-PARA", "ADD-ONE"])
      expect(found).toContain(name);
  });

  test("marks condition names and paragraphs", () => {
    let options = complete(localCompletionSource, program)!.options;
    expect(options.find((o) => o.label == "WS-DONE")!.type).toBe("constant");
    expect(options.find((o) => o.label == "ADD-ONE")!.type).toBe("function");
    expect(options.find((o) => o.label == "WS-COUNT")!.type).toBe("variable");
  });

  test("starts the completion at the start of the word", () => {
    let result = complete(localCompletionSource, program)!;
    expect(result.from).toBe(program.indexOf("WS-|"));
  });

  test("offers only the names of the program around the cursor", () => {
    let two = `       PROGRAM-ID. first.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 FIRST-X PIC 9.
       PROCEDURE DIVISION.
           GOBACK.
       END PROGRAM first.
       PROGRAM-ID. second.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 SECOND-X PIC 9.
       PROCEDURE DIVISION.
           MOVE 1 TO S|
           GOBACK.
       END PROGRAM second.
`;
    let found = labels(complete(localCompletionSource, two));
    expect(found).toContain("SECOND-X");
    expect(found).not.toContain("FIRST-X");
  });

  test("offers nothing inside strings or comments", () => {
    expect(complete(localCompletionSource, program.replace("MOVE 1 TO WS-|", 'DISPLAY "WS-|"'))).toBeNull();
    expect(complete(localCompletionSource, program.replace("MOVE 1 TO WS-|", "*> WS-|"))).toBeNull();
    expect(complete(localCompletionSource, program.replace("           MOVE 1 TO WS-|", "      * WS-|"))).toBeNull();
    expect(complete(localCompletionSource, program.replace("MOVE 1 TO WS-|", "MOVE 1 TO WS-COUNT *> WS-|"))).toBeNull();
  });
});

describe("keywords and snippets", () => {
  const proc = `       PROCEDURE DIVISION.
           PERF|
`;

  test("offers verbs, keywords and functions", () => {
    let found = labels(complete(keywordCompletionSource, proc));
    expect(found).toContain("PERFORM");
    expect(found).toContain("MOVE");
    expect(found).toContain("END-PERFORM");
    expect(found).toContain("SPACES");
    expect(found).toContain("UPPER-CASE");
  });

  test("offers the snippets", () => {
    let found = labels(complete(keywordCompletionSource, proc));
    for (let label of ["IDENTIFICATION DIVISION", "ENVIRONMENT DIVISION", "DATA DIVISION", "PROCEDURE DIVISION",
                       "PERFORM VARYING", "IF", "EVALUATE"])
      expect(found).toContain(label);
  });

  test("follows the case of the word being typed", () => {
    let found = labels(complete(keywordCompletionSource, proc.replace("PERF|", "perf|")));
    expect(found).toContain("perform");
    expect(found).toContain("perform varying");
    expect(found).not.toContain("PERFORM");
  });

  test("offers nothing inside strings or comments", () => {
    expect(complete(keywordCompletionSource, proc.replace("PERF|", 'DISPLAY "PERF|"'))).toBeNull();
    expect(complete(keywordCompletionSource, proc.replace("PERF|", "*> PERF|"))).toBeNull();
  });
});
