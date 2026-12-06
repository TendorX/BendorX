/**
 * Проверяет, что выбранные категории относятся к тому же типу публикации.
 * Категории ботов имеют slug с префиксом "bot-"; остальные относятся к каналам/чатам.
 */
export function categoriesMatchKind(categoryRows, categoryIds, kind) {
  if (!Array.isArray(categoryRows) || !Array.isArray(categoryIds) ||
      categoryIds.length === 0 || categoryRows.length !== categoryIds.length) {
    return false;
  }

  const normalizedKind = String(kind || '');
  if (!['channel', 'group', 'supergroup', 'bot'].includes(normalizedKind)) return false;
  const expectedBot = normalizedKind === 'bot';
  const rowsById = new Map(categoryRows.map((category) => [Number(category.id), category]));

  return categoryIds.every((id) => {
    const category = rowsById.get(Number(id));
    if (!category) return false;
    return String(category.slug || '').startsWith('bot-') === expectedBot;
  });
}

/** Проверяет выбранные ID по активным категориям в БД. */
export async function validateCategoryKind(db, categoryIds, kind) {
  const { data, error } = await db
    .from('categories')
    .select('id,slug')
    .in('id', categoryIds)
    .eq('active', true);

  if (error) return { valid: false, error };
  return { valid: categoriesMatchKind(data, categoryIds, kind), error: null };
}
