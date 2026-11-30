import { ExternalTokenizer, InputStream, Stack } from "@lezer/lr";
import {
  SequenceArea, FixedComment,
  Identifier, Number, String, PictureString, CommentEntry,
  Verb, Keyword, Figurative, ScopeTerminator, SectionName, SectionKeyword,
  Identification, Environment, Data, Procedure, Division, Section,
  ProgramId, CommentParagraphKeyword, EnvParagraphKeyword,
  Select, FileDescriptor, Filler, Pic, Indexed, By,
  If, Then, Else, EndIf, Evaluate, When, EndEvaluate,
  Perform, EndPerform, Until, Varying, With, Times, Thru,
  Search, EndSearch, Function, EndProgram, endOfFile,
  noArguments,
} from "./syntax.grammar.terms";

const newline = 10, carriageReturn = 13, space = 32, tab = 9;
const doubleQuote = 34, singleQuote = 39, hyphen = 45, underscore = 95, dot = 46;
const star = 42, slash = 47, comma = 44, semicolon = 59;
const greater = 62, openParen = 40;

function isEOL(ch: number) {
  return ch == newline || ch == carriageReturn || ch < 0;
}

function isSpace(ch: number) {
  return ch == space || ch == tab;
}

function isAlnum(ch: number) {
  return (ch >= 48 && ch <= 57) || (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122);
}

function isDigit(ch: number) {
  return ch >= 48 && ch <= 57;
}

function upper(ch: number) {
  return ch >= 97 && ch <= 122 ? ch - 32 : ch;
}

// Fixed format: columns 1 to 6 hold a sequence number, and column 7 is the
// indicator. A `*` or `/` there makes the whole line a comment. A `-`
// continues the previous line, and a `D` marks a debugging line, which we
// treat as normal code.
export const lineStart = new ExternalTokenizer((input) => {
  let prev = input.peek(-1);
  if (prev >= 0 && prev != newline) return;
  let len = 0;
  while (len < 7 && !isEOL(input.peek(len))) len++;
  if (len == 7) {
    let indicator = input.peek(6);
    if (indicator == star || indicator == slash) {
      while (!isEOL(input.next)) input.advance();
      input.acceptToken(FixedComment);
      return;
    }
    let ind = upper(indicator);
    let marked = indicator == hyphen || (ind == 68 /* D */ && isSpace(input.peek(7)));
    let filled = false;
    for (let i = 0; i < 6; i++) if (!isSpace(input.peek(i))) filled = true;
    if (marked) input.acceptToken(SequenceArea, 7);
    else if (filled) input.acceptToken(SequenceArea, 6);
    return;
  }
  // A short line with something in the sequence area, such as "000100".
  let filled = false;
  for (let i = 0; i < len; i++) if (!isSpace(input.peek(i))) filled = true;
  if (filled && len == 6) input.acceptToken(SequenceArea, 6);
});

const verbs = new Set(
  ("ACCEPT ADD ALLOCATE ALTER CALL CANCEL CLOSE COMMIT COMPUTE CONTINUE COPY DELETE DISPLAY " +
    "DIVIDE ENTRY EXIT FREE GENERATE GO GOBACK INITIALIZE INITIATE INSPECT INVOKE MERGE MOVE " +
    "MULTIPLY OPEN RAISE READ RELEASE REPLACE RESUME RETURN REWRITE ROLLBACK SET SORT START STOP " +
    "STRING SUBTRACT SUPPRESS TERMINATE TRANSFORM UNLOCK UNSTRING VALIDATE WRITE").split(" ")
);

const scopeTerminators = new Set(
  ("END-ACCEPT END-ADD END-CALL END-COMPUTE END-DELETE END-DISPLAY END-DIVIDE END-MULTIPLY " +
    "END-READ END-RETURN END-REWRITE END-START END-STRING END-SUBTRACT END-UNSTRING END-WRITE " +
    "END-EXEC END-INVOKE").split(" ")
);

const figuratives = new Set(
  ("ZERO ZEROS ZEROES SPACE SPACES HIGH-VALUE HIGH-VALUES LOW-VALUE LOW-VALUES QUOTE QUOTES " +
    "NULL NULLS TRUE FALSE").split(" ")
);

const keywords = new Set(
  ("ACCESS ADDRESS ADVANCING AFTER ALL ALPHABET ALPHABETIC ALPHABETIC-LOWER ALPHABETIC-UPPER " +
    "ALPHANUMERIC ALPHANUMERIC-EDITED ALSO AND ANY ARE AREA AREAS ASCENDING ASSIGN AT BASED " +
    "BEFORE BINARY BINARY-CHAR BINARY-DOUBLE BINARY-LONG BINARY-SHORT BIT BLANK BLOCK BOOLEAN " +
    "BOTTOM CHARACTER CHARACTERS CLASS COLLATING COMMON COMP COMP-1 COMP-2 COMP-3 COMP-4 " +
    "COMP-5 COMP-6 COMP-X COMPUTATIONAL COMPUTATIONAL-1 COMPUTATIONAL-2 COMPUTATIONAL-3 " +
    "COMPUTATIONAL-4 COMPUTATIONAL-5 COMPUTATIONAL-X CONFIGURATION CONSOLE CONTAINS CONTENT " +
    "CONVERTING CORR CORRESPONDING CRT CURRENCY CURSOR CYCLE DEBUGGING DECIMAL-POINT " +
    "DECLARATIVES DEFAULT DELIMITED DELIMITER DEPENDING DESCENDING DOWN DUPLICATES DYNAMIC END " +
    "EQUAL EQUALS ERROR EXCEPTION EXTEND EXTERNAL FILE FLOAT-LONG FLOAT-SHORT FOR FROM " +
    "GIVING GLOBAL GREATER IN INITIAL INPUT INPUT-OUTPUT INTO INTRINSIC INVALID I-O IS JUST " +
    "JUSTIFIED KEY LEADING LEFT LESS LINAGE LINKAGE LOCAL-STORAGE LOCK MODE " +
    "NATIONAL NATIVE NEGATIVE NEXT NO NOT NUMERIC NUMERIC-EDITED OCCURS OF OFF OMITTED ON " +
    "OPTIONAL OR ORGANIZATION OTHER OUTPUT OVERFLOW PACKED-DECIMAL POINTER POSITIVE PROGRAM " +
    "PROGRAM-POINTER RECORD RECORDING RECORDS RECURSIVE REDEFINES REFERENCE RELATIVE REMAINDER " +
    "RENAMES REPLACING REPORT RETURNING REWIND RIGHT ROUNDED RUN SCREEN SENTENCE " +
    "SEPARATE SEQUENTIAL SIGN SIZE STANDARD STATUS SYNC SYNCHRONIZED TALLYING TEST THAN TO " +
    "TRAILING UP UPON USAGE USING VALUE VALUES WORKING-STORAGE").split(" ")
);

const specific: { [word: string]: number } = {
  IDENTIFICATION: Identification, ID: Identification,
  ENVIRONMENT: Environment, DATA: Data, PROCEDURE: Procedure,
  DIVISION: Division, SECTION: Section,
  "PROGRAM-ID": ProgramId, "FUNCTION-ID": ProgramId,
  AUTHOR: CommentParagraphKeyword, INSTALLATION: CommentParagraphKeyword,
  "DATE-WRITTEN": CommentParagraphKeyword, "DATE-COMPILED": CommentParagraphKeyword,
  SECURITY: CommentParagraphKeyword, REMARKS: CommentParagraphKeyword,
  "SOURCE-COMPUTER": EnvParagraphKeyword, "OBJECT-COMPUTER": EnvParagraphKeyword,
  "SPECIAL-NAMES": EnvParagraphKeyword, REPOSITORY: EnvParagraphKeyword,
  "FILE-CONTROL": EnvParagraphKeyword, "I-O-CONTROL": EnvParagraphKeyword,
  SELECT: Select, FD: FileDescriptor, SD: FileDescriptor, RD: FileDescriptor,
  FILLER: Filler, PIC: Pic, PICTURE: Pic, INDEXED: Indexed, BY: By,
  IF: If, THEN: Then, ELSE: Else, "END-IF": EndIf,
  EVALUATE: Evaluate, WHEN: When, "END-EVALUATE": EndEvaluate,
  PERFORM: Perform, "END-PERFORM": EndPerform,
  UNTIL: Until, VARYING: Varying, WITH: With, TIMES: Times, THRU: Thru, THROUGH: Thru,
  SEARCH: Search, "END-SEARCH": EndSearch, FUNCTION: Function,
};

// Words that join the word after them into one token, so that the
// grammar can tell `EXIT PERFORM` from `EXIT` followed by `PERFORM`, and
// `END PROGRAM` from the `END` in `AT END`.
const exitTargets = new Set("PERFORM PARAGRAPH SECTION PROGRAM FUNCTION METHOD".split(" "));
const endTargets = new Set("PROGRAM FUNCTION DECLARATIVES METHOD CLASS".split(" "));

function wordAt(input: InputStream, offset: number) {
  let end = offset;
  while (true) {
    let ch = input.peek(end);
    if (isAlnum(ch) || ch == underscore) end++;
    else if (ch == hyphen && (isAlnum(input.peek(end + 1)) || input.peek(end + 1) == hyphen)) end++;
    else break;
  }
  // A word never ends with a hyphen.
  while (end > offset && input.peek(end - 1) == hyphen) end--;
  let text = "";
  for (let i = offset; i < end; i++) text += globalThis.String.fromCharCode(upper(input.peek(i)));
  return { end, text };
}

function skipSpaces(input: InputStream, offset: number) {
  while (isSpace(input.peek(offset))) offset++;
  return offset;
}

// Reads a quoted literal that starts at `offset`. If the line ends before
// the closing quote, and the next line has a `-` in column 7, the literal
// continues after the first quote on that line.
function stringEnd(input: InputStream, offset: number) {
  let quote = input.peek(offset);
  let pos = offset + 1;
  for (;;) {
    let ch = input.peek(pos);
    if (ch == quote) {
      if (input.peek(pos + 1) == quote) { pos += 2; continue; }
      return pos + 1;
    }
    if (isEOL(ch)) {
      let next = pos;
      if (input.peek(next) == carriageReturn) next++;
      if (input.peek(next) != newline) return pos;
      next++;
      let len = 0;
      while (len < 7 && !isEOL(input.peek(next + len))) len++;
      if (len < 7 || input.peek(next + 6) != hyphen) return pos;
      let q = skipSpaces(input, next + 7);
      if (input.peek(q) != quote) return pos;
      pos = q + 1;
      continue;
    }
    pos++;
  }
}

function pictureEnd(input: InputStream) {
  let pos = 0;
  for (;;) {
    let ch = input.peek(pos);
    if (isEOL(ch) || isSpace(ch)) break;
    if (ch == dot || ch == comma || ch == semicolon) {
      let after = input.peek(pos + 1);
      if (isEOL(after) || isSpace(after)) break;
    }
    pos++;
  }
  return pos;
}

// A comment entry is the free text after `AUTHOR.` and similar paragraph
// names in the IDENTIFICATION DIVISION. A line that starts a new
// paragraph or division ends it.
function commentEntryEnd(input: InputStream) {
  // On the line of `AUTHOR.` itself, the rest of the line is the entry.
  let back = -1;
  while (back > -20 && isSpace(input.peek(back))) back--;
  let sameLine = input.peek(back) == dot;
  let { end, text } = wordAt(input, 0);
  if (end > 0 && !sameLine) {
    let after = skipSpaces(input, end);
    if (input.peek(after) == dot) return 0;
    let { text: next } = wordAt(input, after);
    if (next == "DIVISION" || next == "SECTION") return 0;
    if (text in specific && specific[text] == CommentParagraphKeyword) return 0;
  }
  let pos = 0;
  while (!isEOL(input.peek(pos))) pos++;
  return pos;
}

// Lezer only runs this after the name of a function.
export const functionEnd = new ExternalTokenizer((input) => {
  let ch = input.next;
  if (ch >= 0 && isEOL(ch) || isSpace(ch) || ch == comma || ch == semicolon) return;
  // A comment or a directive can come before the arguments.
  if ((ch == star || ch == greater) && input.peek(1) == greater) return;
  if (ch != openParen) input.acceptToken(noArguments);
});

export const words = new ExternalTokenizer(
  (input: InputStream, stack: Stack) => {
    let ch = input.next;
    // GnuCOBOL accepts a missing period at the end of the file, so the
    // grammar can end a sentence with this empty token.
    if (ch < 0) {
      if (stack.canShift(endOfFile)) input.acceptToken(endOfFile);
      return;
    }
    if (isEOL(ch) || isSpace(ch)) return;

    if (stack.canShift(CommentEntry)) {
      let end = commentEntryEnd(input);
      if (end > 0) {
        input.acceptToken(CommentEntry, end);
        return;
      }
    }

    if (stack.canShift(PictureString) && ch != doubleQuote && ch != singleQuote) {
      let { end, text } = wordAt(input, 0);
      if (!(text == "IS" && isSpace(input.peek(end)))) {
        let pend = pictureEnd(input);
        if (pend > 0) {
          input.acceptToken(PictureString, pend);
          return;
        }
      }
    }

    if (ch == doubleQuote || ch == singleQuote) {
      input.acceptToken(String, stringEnd(input, 0));
      return;
    }

    if (!isAlnum(ch)) return;

    // Hexadecimal, national and boolean literals, such as X"0A".
    let u = upper(ch);
    let next = input.peek(1);
    if ((u == 88 || u == 90 || u == 78 || u == 66 || u == 72) && (next == doubleQuote || next == singleQuote)) {
      input.acceptToken(String, stringEnd(input, 1));
      return;
    }

    let { end, text } = wordAt(input, 0);
    if (end == 0) return;

    if (/^[0-9]+$/.test(text)) {
      if (input.peek(end) == dot && isDigit(input.peek(end + 1))) {
        end += 2;
        while (isDigit(input.peek(end))) end++;
      }
      input.acceptToken(Number, end);
      return;
    }

    let after = skipSpaces(input, end);
    let { end: nextEnd, text: nextWord } = wordAt(input, after);

    if (text == "EXIT" && exitTargets.has(nextWord)) {
      input.acceptToken(Verb, nextEnd);
      return;
    }
    if (text == "NEXT" && nextWord == "SENTENCE") {
      input.acceptToken(Verb, nextEnd);
      return;
    }
    if (text == "END" && endTargets.has(nextWord)) {
      input.acceptToken(EndProgram, nextEnd);
      return;
    }
    if (nextWord == "SECTION") {
      input.acceptToken(keywords.has(text) ? SectionKeyword : SectionName, end);
      return;
    }

    let token = Identifier;
    if (text in specific) token = specific[text];
    else if (verbs.has(text)) token = Verb;
    else if (scopeTerminators.has(text)) token = ScopeTerminator;
    else if (figuratives.has(text)) token = Figurative;
    else if (keywords.has(text)) token = Keyword;
    input.acceptToken(token, end);
  },
  { contextual: true }
);
