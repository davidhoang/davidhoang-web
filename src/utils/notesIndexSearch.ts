/** Client-side notes index search — matches title, description, and stage label. */
export function noteMatchesIndexSearch(
  rawQuery: string,
  fields: { title?: string; description?: string; stageLabel?: string },
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const title = fields.title ?? '';
  const description = fields.description ?? '';
  const stageLabel = fields.stageLabel ?? '';

  return (
    title.includes(query) ||
    description.includes(query) ||
    stageLabel.includes(query)
  );
}