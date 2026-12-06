/** Нормализует агрегированные totals, полученные из tx_catalog_counts. */
export function normalizeCatalogTotals(rows) {
  const row = Array.isArray(rows) ? rows[0] : rows;
  return {
    communities: Number(row?.communities ?? 0),
    bots: Number(row?.bots ?? 0),
  };
}
