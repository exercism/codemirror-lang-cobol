import {
  Completion, CompletionContext, CompletionResult, CompletionSource,
  snippetCompletion,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode, Tree } from "@lezer/common";
import { completeWords } from "./complete-words";

/// The verbs that start a statement, such as `MOVE` and `PERFORM`.
export const verbs: readonly string[] = (
  "ACCEPT ADD CALL CANCEL CLOSE COMPUTE CONTINUE COPY DELETE DISPLAY DIVIDE EVALUATE " +
  "EXIT GO GOBACK IF INITIALIZE INSPECT MERGE MOVE MULTIPLY OPEN PERFORM READ RELEASE " +
  "RETURN REWRITE SEARCH SET SORT START STOP STRING SUBTRACT UNSTRING WRITE"
).split(" ");

/// The other reserved words, such as `TO`, `GIVING` and `END-IF`.
export const keywords: readonly string[] = (
  "IDENTIFICATION ENVIRONMENT DATA PROCEDURE DIVISION SECTION PROGRAM-ID AUTHOR " +
  "CONFIGURATION REPOSITORY INPUT-OUTPUT FILE-CONTROL SELECT ASSIGN ORGANIZATION " +
  "WORKING-STORAGE LOCAL-STORAGE LINKAGE FILE FD PIC PICTURE VALUE VALUES OCCURS " +
  "INDEXED DEPENDING REDEFINES RENAMES USAGE COMP COMP-3 COMP-5 BINARY PACKED-DECIMAL " +
  "FILLER SIGN LEADING TRAILING SEPARATE JUSTIFIED " +
  "TO FROM BY INTO GIVING REMAINDER ROUNDED USING RETURNING " +
  "THEN ELSE END-IF WHEN OTHER ALSO END-EVALUATE UNTIL VARYING AFTER BEFORE WITH TEST " +
  "TIMES THRU THROUGH END-PERFORM END-SEARCH END-STRING END-UNSTRING END-COMPUTE " +
  "END-ADD END-SUBTRACT END-MULTIPLY END-DIVIDE END-READ END-WRITE END-CALL " +
  "AND OR NOT IS EQUAL GREATER LESS THAN NUMERIC ALPHABETIC POSITIVE NEGATIVE " +
  "DELIMITED SIZE POINTER TALLYING REPLACING CONVERTING CHARACTERS ALL LEADING FIRST " +
  "INITIAL FOR AT END ON ERROR OVERFLOW EXCEPTION INVALID KEY NO ADVANCING UPON " +
  "RUN PROGRAM PARAGRAPH CYCLE FUNCTION INTRINSIC ASCENDING DESCENDING INPUT OUTPUT " +
  "EXTEND OF IN COUNT UP DOWN ADDRESS LENGTH"
).split(" ");

/// The figurative constants, such as `ZERO` and `SPACES`.
export const constants: readonly string[] = (
  "ZERO ZEROS ZEROES SPACE SPACES HIGH-VALUE HIGH-VALUES LOW-VALUE LOW-VALUES QUOTE QUOTES " +
  "NULL TRUE FALSE"
).split(" ");

/// The intrinsic functions, called as `FUNCTION name(args)`.
export const functions: readonly string[] = (
  "ABS ACOS ANNUITY ASIN ATAN BYTE-LENGTH CHAR COMBINED-DATETIME CONCATENATE COS " +
  "CURRENT-DATE DATE-OF-INTEGER DATE-TO-YYYYMMDD DAY-OF-INTEGER DAY-TO-YYYYDDD E EXP EXP10 " +
  "FACTORIAL FRACTION-PART HEX-OF INTEGER INTEGER-OF-DATE INTEGER-OF-DAY INTEGER-PART " +
  "LENGTH LOG LOG10 LOWER-CASE MAX MEAN MEDIAN MIDRANGE MIN MOD NUMVAL NUMVAL-C ORD " +
  "ORD-MAX ORD-MIN PI PRESENT-VALUE RANDOM RANGE REM REVERSE SECONDS-PAST-MIDNIGHT SIGN " +
  "SIN SQRT STANDARD-DEVIATION SUBSTITUTE SUM TAN TRIM UPPER-CASE VARIANCE WHEN-COMPILED"
).split(" ");

const snippetTemplates: readonly { template: string; label: string; detail: string }[] = [
  {
    label: "IDENTIFICATION DIVISION",
    detail: "with PROGRAM-ID",
    template: "IDENTIFICATION DIVISION.\nPROGRAM-ID. ${name}.\n${}",
  },
  {
    label: "ENVIRONMENT DIVISION",
    detail: "with intrinsic functions",
    template: "ENVIRONMENT DIVISION.\nCONFIGURATION SECTION.\nREPOSITORY. FUNCTION ALL INTRINSIC.\n${}",
  },
  {
    label: "DATA DIVISION",
    detail: "with WORKING-STORAGE",
    template: "DATA DIVISION.\nWORKING-STORAGE SECTION.\n01 ${name} PIC ${X(10)}.\n${}",
  },
  {
    label: "PROCEDURE DIVISION",
    detail: "with a paragraph",
    template: "PROCEDURE DIVISION.\n${MAIN-PARAGRAPH}.\n\t${}\n\tGOBACK.",
  },
  { label: "PIC", detail: "data item", template: "01 ${name} PIC ${X(10)}." },
  { label: "OCCURS", detail: "table", template: "01 ${table}.\n\t05 ${entry} OCCURS ${10} TIMES PIC ${X}." },
  {
    label: "PERFORM VARYING",
    detail: "loop",
    template: "PERFORM VARYING ${I} FROM 1 BY 1 UNTIL ${I} > ${N}\n\t${}\nEND-PERFORM",
  },
  { label: "PERFORM UNTIL", detail: "loop", template: "PERFORM UNTIL ${condition}\n\t${}\nEND-PERFORM" },
  { label: "PERFORM TIMES", detail: "loop", template: "PERFORM ${N} TIMES\n\t${}\nEND-PERFORM" },
  { label: "IF", detail: "block", template: "IF ${condition}\n\t${}\nEND-IF" },
  { label: "IF", detail: "/ ELSE block", template: "IF ${condition}\n\t${}\nELSE\n\t${}\nEND-IF" },
  {
    label: "EVALUATE",
    detail: "block",
    template: "EVALUATE ${subject}\n\tWHEN ${value}\n\t\t${}\n\tWHEN OTHER\n\t\t${}\nEND-EVALUATE",
  },
  {
    label: "EVALUATE TRUE",
    detail: "block",
    template: "EVALUATE TRUE\n\tWHEN ${condition}\n\t\t${}\n\tWHEN OTHER\n\t\t${}\nEND-EVALUATE",
  },
  {
    label: "STRING",
    detail: "concatenation",
    template: "STRING ${a} DELIMITED BY SIZE\n\t${b} DELIMITED BY SIZE\n\tINTO ${result}\nEND-STRING",
  },
];

// Keywords are offered in the case the student is typing in, so that
// someone who writes `move` gets `to` and not `TO`.
function caseOf(context: CompletionContext) {
  let word = context.matchBefore(/[A-Za-z][\w-]*$/);
  return word && /[a-z]/.test(word.text) && !/[A-Z]/.test(word.text) ? "lower" : "upper";
}

function buildCompletions(lower: boolean): Completion[] {
  let c = (label: string) => (lower ? label.toLowerCase() : label);
  return [
    ...verbs.map((label) => ({ label: c(label), type: "keyword" })),
    ...keywords.filter((k) => verbs.indexOf(k) < 0).map((label) => ({ label: c(label), type: "keyword" })),
    ...constants.map((label) => ({ label: c(label), type: "constant" })),
    ...functions.map((label) => ({ label: c(label), type: "function", detail: "intrinsic" })),
    ...snippetTemplates.map((s) =>
      snippetCompletion(lower ? lowerTemplate(s.template) : s.template, {
        label: c(s.label),
        detail: s.detail,
        type: "keyword",
      })
    ),
  ];
}

// Lowercases a snippet's code and leaves its placeholders as they are.
function lowerTemplate(template: string) {
  return template.split(/(\$\{[^}]*\})/).map((part, i) => (i % 2 ? part : part.toLowerCase())).join("");
}

const upperCompletions = buildCompletions(false);
const lowerCompletions = buildCompletions(true);

/// Snippets for the four divisions, data items, loops, IF and EVALUATE.
export const snippets: readonly Completion[] = snippetTemplates.map((s) =>
  snippetCompletion(s.template, { label: s.label, detail: s.detail, type: "keyword" })
);

const dontComplete = [
  "String", "PictureString", "LineComment", "FixedComment", "CommentEntry", "SequenceArea", "Directive",
];

const upperSource = completeWords(upperCompletions);
const lowerSource = completeWords(lowerCompletions);

/// Completes verbs, keywords, figurative constants, intrinsic functions
/// and snippets, everywhere except in strings, pictures and comments.
export const keywordCompletionSource: CompletionSource = (context) => {
  if (inTextOrComment(context)) return null;
  return caseOf(context) == "lower" ? lowerSource(context) : upperSource(context);
};

// Lezer sometimes stores a comment that sits on its own line inside the
// node before it, such as the name in `PERFORM A-PARA`, where the tree's
// position lookup can't find it. So comments are also found from the
// text of the line.
function inTextOrComment(context: CompletionContext) {
  let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (dontComplete.indexOf(inner.name) > -1) return true;
  let line = context.state.doc.lineAt(context.pos);
  let before = line.text.slice(0, context.pos - line.from);
  if (before.length >= 7 && (before[6] == "*" || before[6] == "/")) return true;
  let quote = "";
  for (let i = 0; i < before.length; i++) {
    let ch = before[i];
    if (quote) { if (ch == quote) quote = ""; }
    else if (ch == '"' || ch == "'") quote = ch;
    else if (ch == "*" && before[i + 1] == ">") return true;
  }
  return false;
}

interface Declared {
  name: string;
  from: number;
  to: number;
  completion: Completion;
}

interface Unit {
  from: number;
  to: number;
  names: Declared[];
}

const definitionTypes: { [node: string]: string } = {
  DataName: "variable",
  IndexName: "variable",
  FileName: "variable",
  ParagraphName: "function",
  SectionName: "function",
};

const unitCache = new WeakMap<Tree, Unit[]>();

// A file can hold several programs, one after another. Each program
// starts at its IDENTIFICATION DIVISION or PROGRAM-ID and ends at its
// END PROGRAM, and its names are visible everywhere in it.
function programUnits(state: EditorState, tree: Tree): Unit[] {
  let cached = unitCache.get(tree);
  if (cached) return cached;
  let units: Unit[] = [];
  let current: Unit | null = null;
  let hasBody = false;
  for (let child = tree.topNode.firstChild; child; child = child.nextSibling) {
    let starts = child.name == "IdentificationDivision" || child.name == "ProgramIdParagraph";
    if (!current || (starts && hasBody)) {
      current = { from: child.from, to: child.to, names: [] };
      units.push(current);
      hasBody = false;
    }
    current.to = child.to;
    if (child.name != "IdentificationDivision" && child.name != "ProgramIdParagraph" &&
        child.name != "CommentParagraph") hasBody = true;
    collect(state, child, current.names);
    if (child.name == "EndProgramHeader") current = null;
  }
  unitCache.set(tree, units);
  return units;
}

function collect(state: EditorState, node: SyntaxNode, out: Declared[]) {
  let cursor = node.cursor();
  do {
    let type = definitionTypes[cursor.name];
    if (!type) continue;
    let name = state.sliceDoc(cursor.from, cursor.to);
    let detail: string | undefined;
    if (cursor.name == "DataName") {
      let level = cursor.node.prevSibling;
      let levelText = level?.name == "LevelNumber" ? state.sliceDoc(level.from, level.to) : "";
      if (levelText == "88") { type = "constant"; detail = "condition"; }
    } else if (cursor.name == "SectionName") {
      detail = "section";
    } else if (cursor.name == "ParagraphName") {
      detail = "paragraph";
    } else if (cursor.name == "FileName") {
      detail = "file";
    }
    out.push({ name, from: cursor.from, to: cursor.to, completion: { label: name, type, detail } });
  } while (cursor.next() && cursor.from < node.to);
}

/// Completes the names declared in the current program: data items,
/// condition names, indexes, files, paragraphs and sections.
export const localCompletionSource: CompletionSource = (context): CompletionResult | null => {
  let tree = syntaxTree(context.state);
  if (inTextOrComment(context)) return null;
  // Match the text, because the tree reads a word that is still being
  // typed, such as `WS-`, as a name followed by a minus sign.
  let typed = context.matchBefore(/[A-Za-z0-9][\w-]*$/);
  if (!typed && !context.explicit) return null;
  let unit = programUnits(context.state, tree).find((u) => context.pos >= u.from && context.pos <= u.to)
    ?? programUnits(context.state, tree).slice(-1)[0];
  if (!unit) return null;
  let seen = new Set<string>();
  let options: Completion[] = [];
  for (let d of unit.names) {
    // Skip the name being typed, and names declared twice.
    if (d.from <= context.pos && d.to >= context.pos) continue;
    let key = d.name.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(d.completion);
  }
  return { options, from: typed ? typed.from : context.pos, validFor: /^[\w-]*$/ };
};
