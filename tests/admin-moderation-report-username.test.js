import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("moderation report cards interpolate the community username", async () => {
  const component = await readFile(
    path.join(root, "src/features/admin/AdminModerationQueue.jsx"),
    "utf8",
  );

  assert.match(component, /item\.type === 'report' \? `@\$\{item\.username \|\| 'ссылка не указана'\}/);
  assert.doesNotMatch(component, /@{item\.username/);
});
