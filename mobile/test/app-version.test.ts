import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const SRC = new URL("../src/", import.meta.url);

function sources(dir: URL): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const child = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
    return entry.isDirectory()
      ? sources(child)
      : /\.tsx?$/.test(entry.name)
        ? [fileURLToPath(child)]
        : [];
  });
}

void test("one app version: login, Settings and the server read app.json through APP_VERSION", () => {
  const files = sources(SRC);
  const offenders = files.filter((file) =>
    /from "[./]*package\.json"/.test(readFileSync(file, "utf8")),
  );
  assert.deepEqual(offenders, [], "package.json holds a placeholder version, never show it");
  const users = files.filter((file) => readFileSync(file, "utf8").includes("APP_VERSION"));
  for (const name of ["create-services.ts", "LoginContent.tsx", "app-version.ts"])
    assert.ok(
      users.some((file) => file.endsWith(name)),
      name,
    );
  const config = JSON.parse(readFileSync(fileURLToPath(new URL("../app.json", SRC)), "utf8")) as {
    expo: { version: string };
  };
  assert.notEqual(config.expo.version, "0.0.0");
});
