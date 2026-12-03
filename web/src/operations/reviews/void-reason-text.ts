/**
 * The void dialog stores its catalog code inside the free reason (`<code>: <note>`, B17 has no
 * code field). Shown to people it reads as the catalog label. Only a code at the start of a line
 * or a multi-part code (`data-entry-error`) is swapped, so a plain word the reviewer typed is
 * never rewritten.
 */
const CODE =
  /^([a-z][a-z0-9]*(?:[-_][a-z0-9]+)*):(?=\s|$)|(?<![\w-])[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+(?![\w-])/gm;

export function voidReasonText(reason: string, labelOf: (code: string) => string): string {
  return reason.replace(CODE, (match, lead: string | undefined) => {
    const code = lead ?? match;
    const label = labelOf(code);
    if (label === code) return match;
    return lead ? `${label}:` : label;
  });
}
