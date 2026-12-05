/** Split long Telegram admin reports below Telegram's 4096-character limit. */
export function splitTelegramAdminReport(message) {
  let remaining = String(message ?? "");
  if (!remaining) return [];

  const chunks = [];
  while (remaining.length > 3900) {
    let splitAt = remaining.lastIndexOf("\n", 3900);
    if (splitAt < 1000) splitAt = 3900;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).replace(/^\n+/, "");
  }
  if (remaining) chunks.push(remaining);

  if (chunks.length === 1) return chunks;
  return chunks.map((chunk, index) => `[Часть ${index + 1}/${chunks.length}]\n${chunk}`);
}
