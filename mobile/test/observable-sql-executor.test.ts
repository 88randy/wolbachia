import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { ObservableSqlExecutor } from "../src/db/observable-sql-executor.ts";
import type { SqlExecutor } from "../src/db/sql.ts";

const TABLES = [
  "outbox_event",
  "ovitrap_draft",
  "ovitrap_capture",
  "lifecycle_draft",
  "lifecycle_capture",
  "release_draft",
];
const DML =
  /\b(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM|REPLACE\s+INTO)\s+(\w+)/gi;
const executor: SqlExecutor = {
  query: () => Promise.resolve([]),
  runAtomically: () => Promise.resolve(),
};

function sourceSql(source: ts.SourceFile): string[] {
  const statements: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      statements.push(node.text);
    if (ts.isTemplateExpression(node))
      statements.push(
        node.head.text + node.templateSpans.map((span) => ` ? ${span.literal.text}`).join(""),
      );
    ts.forEachChild(node, visit);
  };
  visit(source);
  return statements;
}

async function assertObserved(
  db: ObservableSqlExecutor,
  candidate: { sql: string; path: string },
  count: () => number,
): Promise<string[]> {
  const tables = [...candidate.sql.matchAll(DML)]
    .map((match) => match[1] ?? "")
    .filter((table) => TABLES.includes(table));
  if (tables.length === 0) return [];
  const before = count();
  await db.query(candidate.sql);
  assert.equal(count(), before + 1, `${candidate.path}: ${candidate.sql}`);
  return tables;
}

void test("observer covers every DML statement on its six tables in mobile/src", async () => {
  const root = new URL("../src/", import.meta.url);
  const db = new ObservableSqlExecutor(executor);
  let notifications = 0;
  db.subscribeChanges(() => {
    notifications++;
  });
  const covered = new Set<string>();
  for (const path of readdirSync(root, { recursive: true, encoding: "utf8" }).filter((path) =>
    /\.tsx?$/.test(path),
  )) {
    const source = ts.createSourceFile(
      path,
      readFileSync(new URL(path.replaceAll("\\", "/"), root), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const sql of sourceSql(source)) {
      const tables = await assertObserved(db, { sql, path }, () => notifications);
      tables.forEach((table) => covered.add(table));
    }
  }
  assert.deepEqual([...covered].sort(), [...TABLES].sort());
});

void test("comments and CTEs cannot hide writes; quoted SQL text and commented writes remain reads", async () => {
  const db = new ObservableSqlExecutor(executor);
  let notifications = 0;
  db.subscribeChanges(() => {
    notifications++;
  });
  for (const prefix of ["-- receipt\n", "/* capture */ ", "WITH receipt AS (SELECT 1) "]) {
    await db.query(`${prefix} UPDATE outbox_event SET local_status='sending'`);
    await db.runAtomically([{ sql: `${prefix} DELETE FROM ovitrap_draft` }]);
  }
  assert.equal(notifications, 6);
  await db.query(
    "SELECT 'UPDATE outbox_event SET local_status=''sent''' /* DELETE FROM ovitrap_draft */",
  );
  assert.equal(notifications, 6);
});

void test("a burst of committed inserts publishes once per microtask", async () => {
  const db = new ObservableSqlExecutor(executor);
  let notifications = 0;
  db.subscribeChanges(() => {
    notifications++;
  });
  await Promise.all(
    Array.from({ length: 10 }, () => db.query("INSERT INTO outbox_event(id) VALUES(?)")),
  );
  assert.equal(notifications, 1);
  await db.query("UPDATE outbox_event SET local_status='sending'");
  assert.equal(notifications, 2);
});
