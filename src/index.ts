import { parser } from "./syntax.grammar";
import { LRLanguage, LanguageSupport } from "@codemirror/language";
import { styleTags, tags as t } from "@lezer/highlight";

export const cobolLanguage = LRLanguage.define({
  name: "cobol",
  parser: parser.configure({
    props: [
      styleTags({
        "LineComment FixedComment": t.lineComment,
        CommentEntry: t.comment,
        "SequenceArea Directive": t.meta,
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "*>" },
  },
});

export function cobol() {
  return new LanguageSupport(cobolLanguage);
}
