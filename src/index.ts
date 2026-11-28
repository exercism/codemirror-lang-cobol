import { parser } from "./syntax.grammar";
import {
  LRLanguage, LanguageSupport, TreeIndentContext,
  continuedIndent, flatIndent, foldNodeProp, foldService, indentNodeProp, syntaxTree,
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode } from "@lezer/common";
import { styleTags, tags as t } from "@lezer/highlight";
import { keywordCompletionSource, localCompletionSource } from "./complete";

export {
  keywordCompletionSource, localCompletionSource, snippets,
  verbs, keywords, constants, functions,
} from "./complete";

// Indents the lines inside a block by one unit, and puts the words that
// close or split the block (such as ELSE and END-IF) back at its start.
function blockIndent(closing: RegExp) {
  return (cx: TreeIndentContext) => cx.baseIndent + (closing.test(cx.textAfter) ? 0 : cx.unit);
}

// Folds a block from the end of its first line. If the block ends with a
// terminator such as END-IF, the terminator stays visible.
function foldBlock(node: SyntaxNode, state: EditorState) {
  let from = state.doc.lineAt(node.from).to;
  let last = node.lastChild;
  let to = node.to;
  if (last && /^End/.test(last.name) && last.name != "EndProgramHeader") {
    to = state.doc.lineAt(last.from).from - 1;
  }
  return to > from ? { from, to } : null;
}

// After a finished paragraph, section or division, a new line belongs to
// the last one of them, so its statements and entries line up.
function programIndent(cx: TreeIndentContext) {
  let node = cx.node.childBefore(cx.pos);
  if (!node) return 7;
  for (let last = node.lastChild; last && /Division|Section|Paragraph/.test(last.name) && last.to <= cx.pos; last = last.lastChild)
    node = last;
  let indent = cx.lineIndent(node.from);
  return /^(Paragraph|ProcedureSection)$/.test(node.name) ? indent + cx.unit : indent;
}

function levelOf(state: EditorState, entry: SyntaxNode) {
  let level = entry.getChild("LevelNumber");
  return level ? parseInt(state.sliceDoc(level.from, level.to), 10) : 0;
}

// A group item folds over the entries below it with a higher level
// number, such as the 05 items under an 01.
function foldDataGroup(node: SyntaxNode, state: EditorState) {
  let level = levelOf(state, node);
  if (!level || level >= 66) return null;
  let end = node;
  for (let next = node.nextSibling; next && next.name == "DataEntry"; next = next.nextSibling) {
    let nextLevel = levelOf(state, next);
    if (nextLevel <= level || nextLevel == 66 || nextLevel == 77) break;
    end = next;
  }
  if (end == node) return null;
  let from = state.doc.lineAt(node.from).to;
  return end.to > from ? { from, to: end.to } : null;
}

// Data entries are siblings in the tree, so a group item can't fold
// through foldNodeProp, which only folds nodes that run past their line.
const dataGroupFolding = foldService.of((state, lineFrom, lineTo) => {
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(lineFrom, 1);
  while (node && node.name != "DataEntry") node = node.parent;
  if (!node) {
    let after = syntaxTree(state).resolveInner(lineTo, -1);
    for (let n: SyntaxNode | null = after; n; n = n.parent) if (n.name == "DataEntry") { node = n; break; }
  }
  if (!node || node.from < lineFrom || node.from > lineTo) return null;
  return foldDataGroup(node, state);
});

export const cobolLanguage = LRLanguage.define({
  name: "cobol",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        Program: programIndent,
        "IdentificationDivision EnvironmentDivision DataDivision ProcedureDivision": flatIndent,
        "EnvSection DataSection": flatIndent,
        "Paragraph ProcedureSection EnvParagraph": (cx) => cx.baseIndent + cx.unit,
        "Statement DataEntry FileDescription": continuedIndent(),
        IfStatement: blockIndent(/^\s*(ELSE|END-IF)\b/i),
        PerformStatement: blockIndent(/^\s*END-PERFORM\b/i),
        EvaluateStatement: blockIndent(/^\s*END-EVALUATE\b/i),
        SearchStatement: blockIndent(/^\s*(WHEN|END-SEARCH)\b/i),
        WhenClause: blockIndent(/^\s*(WHEN|END-EVALUATE|END-SEARCH)\b/i),
      }),
      foldNodeProp.add({
        "IdentificationDivision EnvironmentDivision DataDivision ProcedureDivision": foldBlock,
        "EnvSection DataSection ProcedureSection Paragraph": foldBlock,
        "IfStatement EvaluateStatement SearchStatement WhenClause": foldBlock,
        PerformStatement: (node, state) => (node.getChild("EndPerform") ? foldBlock(node, state) : null),
      }),
      styleTags({
        "LineComment FixedComment": t.lineComment,
        CommentEntry: t.comment,
        "SequenceArea Directive": t.meta,
        "Identification Environment Data Procedure Division Section SectionKeyword": t.definitionKeyword,
        "ProgramId CommentParagraphKeyword EnvParagraphKeyword": t.definitionKeyword,
        "Select FileDescriptor Filler Pic Indexed By With Function Keyword": t.keyword,
        Verb: t.keyword,
        "If Then Else EndIf Evaluate When EndEvaluate Search EndSearch": t.controlKeyword,
        "Perform EndPerform Until Varying Times Thru ScopeTerminator EndProgram": t.controlKeyword,
        Figurative: t.atom,
        Number: t.number,
        String: t.string,
        PictureString: t.typeName,
        Identifier: t.variableName,
        "DataName/Identifier IndexName/Identifier FileName/Identifier": t.definition(t.variableName),
        "ParagraphName/Identifier SectionName": t.definition(t.labelName),
        "ProgramName/Identifier ProgramName/Keyword": t.definition(t.namespace),
        "ProcedureName/Identifier": t.labelName,
        "FunctionName/Identifier FunctionName/Keyword": t.function(t.variableName),
        "LevelNumber/Number": t.special(t.number),
        ArithOp: t.arithmeticOperator,
        CompareOp: t.compareOperator,
        "( )": t.paren,
        ".": t.punctuation,
        ":": t.punctuation,
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "*>" },
    closeBrackets: { brackets: ["(", '"', "'"] },
    indentOnInput: /^\s*(ELSE|END-[A-Z]+|WHEN)$/i,
  },
});

/// COBOL support, with completion of keywords, intrinsic functions,
/// snippets and the names declared in the program.
export function cobol() {
  return new LanguageSupport(cobolLanguage, [
    dataGroupFolding,
    cobolLanguage.data.of({ autocomplete: keywordCompletionSource }),
    cobolLanguage.data.of({ autocomplete: localCompletionSource }),
  ]);
}
