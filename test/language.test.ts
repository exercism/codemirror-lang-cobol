import { ensureSyntaxTree, foldable, getIndentation, indentUnit } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, test } from "bun:test";
import { cobol } from "../dist/index.js";

function stateFor(doc: string) {
  let state = EditorState.create({ doc, extensions: [cobol(), indentUnit.of("   ")] });
  ensureSyntaxTree(state, doc.length, 5000);
  return state.update({}).state;
}

const doc = `       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-TABLE.
          05 WS-ENTRY OCCURS 5 TIMES PIC X.
          05 WS-OTHER PIC 9.
       01 WS-I PIC 9.
       PROCEDURE DIVISION.
       MAIN.
           PERFORM VARYING WS-I FROM 1 BY 1 UNTIL WS-I > 5
              IF WS-ENTRY(WS-I) = SPACE
                 DISPLAY "blank"
              ELSE
                 DISPLAY "set"
              END-IF
           END-PERFORM
           GOBACK.
`;

function lineStart(state: EditorState, n: number) {
  return state.doc.line(n).from;
}

describe("folding", () => {
  const state = stateFor(doc);
  const fold = (n: number) => {
    let line = state.doc.line(n);
    return foldable(state, line.from, line.to);
  };

  test("folds a group item over its children", () => {
    expect(fold(3)).toEqual({ from: state.doc.line(3).to, to: state.doc.line(5).to });
  });

  test("folds an inline PERFORM and keeps END-PERFORM visible", () => {
    expect(fold(9)).toEqual({ from: state.doc.line(9).to, to: state.doc.line(14).to });
  });

  test("folds an IF and keeps END-IF visible", () => {
    expect(fold(10)).toEqual({ from: state.doc.line(10).to, to: state.doc.line(13).to });
  });

  test("folds a paragraph", () => {
    expect(fold(8)).toEqual({ from: state.doc.line(8).to, to: state.doc.line(16).to - 0 });
  });
});

describe("indentation", () => {
  test("indents the body of an IF and puts ELSE and END-IF back", () => {
    let base = `       PROCEDURE DIVISION.
       MAIN.
           IF WS-X = 1
`;
    let state = stateFor(base + "x");
    expect(getIndentation(state, state.doc.length - 1)).toBe(14);
    state = stateFor(base + "              MOVE 1 TO WS-Y\n           ELSE");
    expect(getIndentation(state, lineStart(state, 5))).toBe(11);
  });

  test("indents statements in a paragraph", () => {
    let state = stateFor(`       PROCEDURE DIVISION.
       MAIN.
`);
    expect(getIndentation(state, lineStart(state, 3))).toBe(10);
  });

  test("puts END-PERFORM back at the PERFORM", () => {
    let state = stateFor(`       PROCEDURE DIVISION.
       MAIN.
           PERFORM 3 TIMES
              DISPLAY "x"
           END-PERFORM.`);
    expect(getIndentation(state, lineStart(state, 4))).toBe(14);
    expect(getIndentation(state, lineStart(state, 5))).toBe(11);
  });
});
