/** Writes the generated registry copies (`npm run generate`), then run Prettier on them. */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { registryFiles } from "./registries.ts";

const root = new URL("../../../", import.meta.url);
for (const [path, content] of Object.entries(registryFiles())) {
  const target = fileURLToPath(new URL(path, root));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}
