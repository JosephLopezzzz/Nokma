import { createEmptyNutritionData } from './nutritionScanner';

export interface LabelLine { text: string; x: number; y: number; height: number }
export type LabelBasis = 'serving' | '100g';
export const labelFields = [
  { key: 'calories', label: 'Calories', unit: 'kcal', required: true, match: /\b(?:calories|energy|enerhiya)\b/i },
  { key: 'total_fat', label: 'Fat', unit: 'g', required: true, match: /^(?:total\s+)?(?:fat|taba)\b/i },
  { key: 'total_carbohydrates', label: 'Carbohydrates', unit: 'g', required: true, match: /^(?:total\s+)?(?:carbohydrates?|carbs?|karbohidrat)\b/i },
  { key: 'protein', label: 'Protein', unit: 'g', required: true, match: /^(?:protein|protina)\b/i },
  { key: 'saturated_fat', label: 'Saturated fat', unit: 'g', required: false, match: /^(?:of which )?saturated (?:fat|fatty acids)\b/i },
  { key: 'dietary_fiber', label: 'Fiber', unit: 'g', required: false, match: /^(?:dietary )?fib(?:er|re)\b/i },
  { key: 'total_sugars', label: 'Sugars', unit: 'g', required: false, match: /^(?:total |of which )?sugars?\b/i },
  { key: 'sodium', label: 'Sodium', unit: 'mg', required: false, match: /^sodium\b/i },
] as const;
type FieldKey = typeof labelFields[number]['key'];
export interface LabelDraft {
  basis: LabelBasis | null;
  grams: string;
  values: Record<FieldKey, string>;
  alternate?: Partial<Record<LabelBasis, Record<FieldKey, string>>>;
}

// OCR often returns the nutrient and its amount in separate blocks.
function visualRows(lines: LabelLine[]): string[] {
  const rows: LabelLine[][] = [];
  for (const line of [...lines].sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - line.y) < Math.min(row[0].height, line.height) * 0.52) {
      row.push(line);
    } else {
      rows.push([line]);
    }
  }
  return rows.map(row => row.sort((a, b) => a.x - b.x).map(line => line.text).join(' ').trim());
}

export function parseLabel(lines: LabelLine[]): LabelDraft {
  const rows = visualRows(lines);
  const text = rows.join('\n');
  const grams = text.match(/(?:serving\s+size|portion\s+size|laki\s+ng\s+serving)\s*[:\-]?[^\n]{0,55}?\b(\d+(?:[.,]\d+)?)\s*(?:g|grams?)\b/i);
  const draft: LabelDraft = { basis: null, grams: grams?.[1].replace(',', '.') ?? '', values: { calories: '', total_fat: '', total_carbohydrates: '', protein: '', saturated_fat: '', dietary_fiber: '', total_sugars: '', sodium: '' } };
  const firstNutrient = rows.findIndex(row => labelFields.some(f => f.match.test(row)));
  const head = rows.slice(0, firstNutrient < 0 ? rows.length : firstNutrient).join(' ').replace(/servings? per (?:container|pack(?:age)?|bottle)\b/gi, '');
  const headerColumns = Array.from(head.matchAll(/(?:per\s*100\s*g\b|\/\s*100\s*g\b|per\s+(?:serving|portion)\b)/gi), m =>
    /100/.test(m[0]) ? '100g' as const : 'serving' as const);
  const columns = [...new Set(headerColumns)];
  const unsupportedBasis = /\bper\s+(?:100\s*m[lL]|(?:pack|container|bottle|package))\b/i.test(head);
  if (!unsupportedBasis) draft.basis = columns.includes('serving') ? 'serving' : columns[0] ?? null;
  if (columns.length === 2) draft.alternate = { serving: { ...draft.values }, '100g': { ...draft.values } };
  for (const row of rows) {
    const field = labelFields.find(f => f.match.test(row));
    if (!field || unsupportedBasis || /calories\s+from|from\s+fat/i.test(row)) continue;
    const tail = row.replace(field.match, '');
    const clean = tail.replace(/\d+(?:[.,]\d+)?\s*%/g, '').replace(/\d+(?:[.,]\d+)?\s*kJ\b/gi, '');
    const amounts = [...clean.matchAll(/([<≤]?\s*\d+(?:[.,]\d+)?)\s*(kcal|mg|g|cal\b)?/gi)];
    // Never shift a single remaining value into another column when OCR missed its neighbour.
    if (amounts.length !== Math.max(columns.length, 1)) continue;
    for (const [index, match] of amounts.entries()) {
      const unit = match[2]?.toLowerCase();
      if (/[<≤]/.test(match[1]) || (unit && unit !== field.unit && !(field.key === 'calories' && unit === 'cal'))) continue;
      const printed = match[1].trim().replace(',', '.');
      if (columns.length < 2 || columns[index] === draft.basis) draft.values[field.key] = printed;
      const alternate = draft.alternate?.[columns[index]];
      if (alternate) alternate[field.key] = printed;
    }
  }
  if (!rows.some(row => labelFields.some(f => f.match.test(row))) && !/nutrition (?:facts|information)/i.test(text)) {
    throw new Error('no-food-found');
  }
  return draft;
}

export function confirmedLabel(draft: LabelDraft, productName: string) {
  const parse = (raw: string) => /^\d+(?:[.,]\d+)?$/.test(raw.trim()) ? Number(raw.trim().replace(',', '.')) : NaN;
  const grams = parse(draft.grams);
  if (!draft.basis || !Number.isFinite(grams) || grams <= 0) return null;
  const result = createEmptyNutritionData();
  result.product_name = productName.trim() || null;
  result.serving_size = { value: grams, unit: 'g', confidence: 1 };
  for (const field of labelFields) {
    if (!field.required && !draft.values[field.key].trim()) continue;
    const printed = parse(draft.values[field.key]);
    const value = draft.basis === '100g' ? printed * grams / 100 : printed;
    if (!Number.isFinite(value)) return null;
    result.nutrition[field.key] = { value, unit: field.unit, confidence: 1 };
  }
  return result;
}
