/**
 * Firestore rejects a document above 1 MiB (1,048,576 bytes) and the whole
 * batch fails. Keep a margin for Firestore field and document overhead.
 */
export const CLOUD_DOC_BUDGET_BYTES = 900_000;

type CloudDoc = Record<string, unknown>;

export function cloudDocBytes(doc: unknown): number {
  return new TextEncoder().encode(JSON.stringify(doc) ?? '').length;
}

function asRecord(value: unknown): CloudDoc | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as CloudDoc)
    : null;
}

/** Removes the largest string that matches, anywhere in the document. */
function removeLargestString(
  root: unknown,
  match: (key: string, value: string) => boolean
): boolean {
  const found: Array<{ parent: CloudDoc; key: string; length: number }> = [];

  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const record = asRecord(value);
    if (!record) return;
    for (const [key, child] of Object.entries(record)) {
      if (typeof child === 'string' && child.length > 0 && match(key, child)) {
        if (found.length === 0 || child.length > found[0].length) {
          found[0] = { parent: record, key, length: child.length };
        }
      } else {
        visit(child);
      }
    }
  };

  visit(root);
  if (found.length === 0) return false;
  delete found[0].parent[found[0].key];
  return true;
}

function removeLastGalleryImage(doc: CloudDoc): boolean {
  const landing = asRecord(doc.landingPage);
  const gallery = landing?.galleryImages;
  if (!Array.isArray(gallery) || gallery.length === 0) return false;
  gallery.pop();
  return true;
}

function removeStringField(doc: CloudDoc, key: string): boolean {
  if (typeof doc[key] !== 'string' || doc[key] === '') return false;
  delete doc[key];
  return true;
}

function removeHeroImage(doc: CloudDoc): boolean {
  const landing = asRecord(doc.landingPage);
  if (!landing || typeof landing.heroImage !== 'string' || landing.heroImage === '') return false;
  delete landing.heroImage;
  return true;
}

function popArrayField(doc: CloudDoc, key: string): boolean {
  const value = doc[key];
  if (!Array.isArray(value) || value.length === 0) return false;
  value.pop();
  return true;
}

/**
 * Shrinks optional content until one cloud document fits the budget.
 * Order: product photos, extra gallery, avatars, hero, detail, cover, then
 * any remaining large string, product rows and blocked slots.
 */
export function fitCloudDocument<T extends CloudDoc>(doc: T): T {
  if (cloudDocBytes(doc) <= CLOUD_DOC_BUDGET_BYTES) return doc;

  const next = structuredClone(doc);
  const reducers: Array<() => boolean> = [
    () => removeLargestString(next, (key) => key === 'image'),
    () => removeLastGalleryImage(next),
    () => removeLargestString(next, (key) => key === 'avatar'),
    () => removeHeroImage(next),
    () => removeStringField(next, 'detailImage'),
    () => removeStringField(next, 'coverImage'),
    () => removeLargestString(next, (_, value) => value.startsWith('data:image/')),
    () => removeLargestString(next, (_, value) => value.length > 50_000),
    () => popArrayField(next, 'products'),
    () => popArrayField(next, 'blockedSlots'),
  ];

  for (const reduce of reducers) {
    while (cloudDocBytes(next) > CLOUD_DOC_BUDGET_BYTES && reduce()) {
      // Keep removing this kind of content until the next reducer is needed.
    }
    if (cloudDocBytes(next) <= CLOUD_DOC_BUDGET_BYTES) break;
  }

  const finalBytes = cloudDocBytes(next);
  if (finalBytes > CLOUD_DOC_BUDGET_BYTES) {
    throw new Error(`CLOUD_DOC_TOO_LARGE:${finalBytes}`);
  }
  return next as T;
}
