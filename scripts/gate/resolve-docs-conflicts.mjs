// Resolves merge conflicts in append-only documentation tables (issue 464), same rules as the
// orchestrator's former merge-develop.ps1:
// - docs/decisions.md: drop the markers, keep every `| N |` row of both sides, sorted by N, unique;
// - any other docs/*.md: keep both sides of each hunk (the incoming side first, then ours).
// Usage: node scripts/gate/resolve-docs-conflicts.mjs <file>... (paths relative to the cwd).
// Prints `UNION <file>` for each file it rewrote; the caller stages it.
import { readFileSync, writeFileSync } from "node:fs";

const HUNK = /<<<<<<< [^\n]*\n([\s\S]*?)=======\n([\s\S]*?)>>>>>>> [^\n]*\n/g;
const MARKER = /^(<<<<<<< |=======$|>>>>>>> )/;

function resolveRowTable(text) {
  const lines = text.split("\n").filter((line) => !MARKER.test(line));
  const rowIndexes = [];
  const rows = [];
  lines.forEach((line, index) => {
    const match = /^\| (\d+) \|/.exec(line);
    if (match) {
      rowIndexes.push(index);
      rows.push([Number(match[1]), line]);
    }
  });
  if (rows.length === 0) return lines.join("\n");
  const first = rowIndexes[0];
  const last = rowIndexes[rowIndexes.length - 1];
  const sorted = [...new Set(rows.sort((a, b) => a[0] - b[0]).map(([, line]) => line))];
  return [...lines.slice(0, first), ...sorted, ...lines.slice(last + 1)].join("\n");
}

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const resolved = file.endsWith("docs/decisions.md")
    ? resolveRowTable(text)
    : text.replace(HUNK, (_hunk, ours, theirs) => `${theirs}${ours}`);
  writeFileSync(file, resolved);
  console.log(`UNION ${file}`);
}
