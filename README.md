# COBOL language support for CodeMirror

![NPM Version](https://img.shields.io/npm/v/@exercism/codemirror-lang-cobol)

This repo contains a Lezer grammar for COBOL, with highlighting, indentation, folding and autocompletion for CodeMirror 6.

The grammar reads fixed-format source, which is what the COBOL track's solutions use and what GnuCOBOL expects by default:

- Columns 1 to 6 hold an optional sequence number.
- A `*` or `/` in column 7 makes the line a comment. A `-` there continues a literal from the line before.
- Code can run past column 72. The editor keeps it as code, because students' solutions often do this.

Keywords are case-insensitive, and `*>` starts a comment anywhere on a line.

## Usage

```js
import { cobol } from "@exercism/codemirror-lang-cobol";

new EditorView({ extensions: [basicSetup, cobol()] });
```

The completion offers:

- the verbs, the other reserved words, the figurative constants (such as `SPACES`) and the intrinsic functions, in the case the student is typing in.
- snippets for the four divisions, data items, tables, `PERFORM VARYING`, `PERFORM UNTIL`, `PERFORM ... TIMES`, `IF`, `EVALUATE` and `STRING`.
- the names declared in the current program: data items, condition names, indexes, files, paragraphs and sections.

It offers nothing inside strings, pictures or comments.

⚠️ To ensure that the package can be integrated on the Exercism website, don't change the packages' versions:

```json
"@codemirror/language": "^6.10.1",
"@lezer/highlight": "^1.2.0",
"@lezer/lr": "^1.4.0"
```

## Install

- NPM: `npm install @exercism/codemirror-lang-cobol`
- Yarn: `yarn add @exercism/codemirror-lang-cobol`
- Bun: `bun add @exercism/codemirror-lang-cobol`

## Prerequisites

- [Bun](https://bun.sh/)

## Resources

- [CodeMirror](https://codemirror.net/docs/)
- [Lezer](https://lezer.codemirror.net/docs/guide/)
  - [Writing a Grammar](https://lezer.codemirror.net/docs/guide/#writing-a-grammar)
  - [Examples](https://lezer.codemirror.net/examples/)
  - [Existing grammar files](https://github.com/search?q=org%3Alezer-parser+path%3A%2F.grammar%24%2F&type=code)

## Structure

The repo's source files are defined in [TypeScript](https://www.typescriptlang.org/).

The repo is structured as follows:

```text
.
├── src
│   ├── index.ts (the main plugin, with highlighting, indentation and folding)
│   ├── complete.ts (the completion sources)
│   ├── tokens.ts (the tokenizers for words, literals, pictures and fixed-format columns)
│   ├── syntax.grammar (the Lezer grammar)
│   ├── syntax.grammar.d.ts (the grammar typings)
│   └── syntax.grammar.terms.d.ts (the term typings, written by scripts/terms-dts.mjs)
├── scripts
│   └── terms-dts.mjs (writes the term typings before each build)
├── test
│   ├── cases (grammar test cases)
│   │   └ *.txt (test case)
│   ├── grammar.test.ts (runs the grammar test cases)
│   ├── complete.test.ts (tests the completion)
│   └── language.test.ts (tests folding and indentation)
├── index.html (dev server file)
├── rollup.config.js (bundling config)
├── tsconfig.json (typescript confif)
└── vite.config.js (vite dev server config)
```

## Setup

Run `bun install` to install all dependencies.

## Developing

To help with development, run `bun run dev`.
This will start a [Vite](https://vite.dev/) dev server (usually at http://localhost:5173/) that renders the `index.html` file.
The `#editor` element gets populated with some sample source code of your choosing and then it will get transformed by the grammar defined in `src/syntax.grammar`.
Any changes to the grammar will auto-refresh the dev server's rendered contents.

## Testing

The `test/cases` directory contains the grammar test cases, in Lezer's test format.
Run `bun run test` to build the package and run all the tests.

The test runner reads the cases itself, because Lezer's `fileTests` trims the leading spaces from each case, and in fixed format the first seven columns matter.

Note: test (case) files should be relatively small and focus on a single aspect of a grammar.

## Publishing

Run `bun publish` to publish the plugin to NPM.
