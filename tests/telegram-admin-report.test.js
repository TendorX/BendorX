import assert from "node:assert/strict";
import test from "node:test";

import { splitTelegramAdminReport } from "../supabase/functions/_shared/telegram-message.js";

test("short admin reports remain a single unprefixed Telegram message", () => {
  assert.deepEqual(splitTelegramAdminReport("Короткий отчёт"), ["Короткий отчёт"]);
});

test("long admin reports are split at line boundaries and numbered", () => {
  const message = Array.from({ length: 8 }, (_, index) => `Строка ${index + 1}: ${"текст ".repeat(120)}`).join("\n");
  const chunks = splitTelegramAdminReport(message);

  assert.ok(chunks.length > 1);
  assert.match(chunks[0], /^\[Часть 1\/\d+\]\n/);
  assert.match(chunks.at(-1), new RegExp(`^\\[Часть ${chunks.length}/${chunks.length}\\]\\n`));
  assert.ok(chunks.every((chunk) => chunk.length <= 4096));
});

test("very long single-line reports are split safely", () => {
  const chunks = splitTelegramAdminReport("x".repeat(9000));

  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks.map((chunk) => chunk.length), [3912, 3912, 1212]);
  assert.ok(chunks.every((chunk) => chunk.length <= 4096));
});

test("empty reports do not produce Telegram requests", () => {
  assert.deepEqual(splitTelegramAdminReport(""), []);
});
