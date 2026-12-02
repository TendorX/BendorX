export function categoryLabel(id, categories) {
  return categories.find((item) => Number(item.id) === Number(id))?.title || 'Без категории';
}

export function categoryNames(item, categories) {
  const ids = Array.isArray(item?.category_ids) && item.category_ids.length
    ? item.category_ids : item?.category_id ? [item.category_id] : [];
  const names = [...new Set(ids.map((id) => categoryLabel(id, categories)))];
  return names.length ? names.join(' · ') : (item?.category || 'Без категории');
}

export function categoryCountLabel(count) {
  const n = Math.abs(Number(count)) % 100;
  const last = n % 10;
  if (n >= 11 && n <= 14) return 'категорий';
  if (last === 1) return 'категория';
  if (last >= 2 && last <= 4) return 'категории';
  return 'категорий';
}
