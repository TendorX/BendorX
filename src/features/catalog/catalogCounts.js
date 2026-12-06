/**
 * Считает уникальные загруженные записи каталога по типу публикации.
 * Не суммирует счётчики категорий: одно сообщество может состоять сразу в трёх.
 */
export function countCatalogKinds(items) {
  const totals = { communities: 0, bots: 0 };
  const seen = new Set();

  for (const item of Array.isArray(items) ? items : []) {
    if (item?.id == null) continue;
    const id = String(item.id);
    if (seen.has(id)) continue;
    seen.add(id);

    if (String(item.kind || '').toLowerCase() === 'bot') totals.bots += 1;
    else totals.communities += 1;
  }

  return totals;
}
