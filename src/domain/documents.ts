import { z } from 'zod';

export const SCHEMA_VERSION = 1 as const;
export const FORMATS = {
  feed: { width: 1080, height: 1440 },
  story: { width: 1080, height: 1920 },
} as const;
export const formatSchema = z.enum(['feed', 'story']);
export type Format = z.infer<typeof formatSchema>;
const id = z.string().trim().min(1).max(128);
const name = z.string().trim().min(1).max(200);
const color = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/);
const number = z.number().finite();
const positive = number.positive();
const timestamp = z.iso.datetime();
const metadata = {
  id, schemaVersion: z.literal(SCHEMA_VERSION), name,
  createdAt: timestamp, updatedAt: timestamp,
};

export const canvasSchema = z.strictObject({
  width: z.literal(1080),
  height: z.union([z.literal(1440), z.literal(1920)]),
  background: color,
});
export type Canvas = z.infer<typeof canvasSchema>;

const fieldBase = { id, key: z.string().regex(/^[a-z][a-z0-9_]*$/), name, required: z.boolean() };
export const dynamicFieldSchema = z.discriminatedUnion('dataType', [
  z.strictObject({ ...fieldBase, dataType: z.literal('text'), defaultValue: z.string() }),
  z.strictObject({ ...fieldBase, dataType: z.literal('image'), defaultValue: id.nullable() }),
]);
export type DynamicField = z.infer<typeof dynamicFieldSchema>;

const elementBase = {
  id, name, x: number, y: number, width: positive, height: positive,
  rotation: number, opacity: number.min(0).max(1),
  visible: z.boolean(), locked: z.boolean(),
};
const textBinding = z.strictObject({ fieldId: id, target: z.literal('content') });
const imageBinding = z.strictObject({ fieldId: id, target: z.literal('assetId') });
export const visualElementSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...elementBase, type: z.literal('text'), content: z.string(),
    fontFamily: name, fontSize: positive,
    fontWeight: z.union([z.enum(['normal', 'bold']), z.number().int().min(100).max(900).multipleOf(100)]),
    fontStyle: z.enum(['normal', 'italic']).optional(),
    color, align: z.enum(['left', 'center', 'right']), lineHeight: positive,
    overflow: z.enum(['wrap', 'shrink', 'error']), minFontSize: positive,
    binding: textBinding.optional(),
  }),
  z.strictObject({
    ...elementBase, type: z.literal('image'), assetId: id.nullable(),
    fit: z.enum(['contain', 'cover']),
    focalPoint: z.strictObject({ x: number.min(0).max(1), y: number.min(0).max(1) }),
    brandSlot: z.literal('logo').optional(), binding: imageBinding.optional(),
  }),
  z.strictObject({
    ...elementBase, type: z.literal('shape'), shape: z.enum(['rectangle', 'ellipse']),
    fill: color, stroke: color.nullable(), strokeWidth: number.nonnegative(),
  }),
]);
export type VisualElement = z.infer<typeof visualElementSchema>;

export const templateSchema = z.strictObject({
  ...metadata, revision: z.number().int().positive(), format: formatSchema,
  canvas: canvasSchema, elements: z.array(visualElementSchema),
  dynamicFields: z.array(dynamicFieldSchema),
}).superRefine((template, ctx) => {
  if (template.canvas.height !== FORMATS[template.format].height) {
    ctx.addIssue({ code: 'custom', path: ['canvas', 'height'], message: 'Dimensões incompatíveis com o formato.' });
  }
  for (const [collection, key] of [[template.elements, 'elements'], [template.dynamicFields, 'dynamicFields']] as const) {
    const seen = new Set<string>();
    collection.forEach((entry, index) => {
      if (seen.has(entry.id)) ctx.addIssue({ code: 'custom', path: [key, index, 'id'], message: 'Identificador duplicado.' });
      seen.add(entry.id);
    });
  }
  const keys = new Set<string>();
  template.dynamicFields.forEach((field, index) => {
    if (keys.has(field.key)) ctx.addIssue({ code: 'custom', path: ['dynamicFields', index, 'key'], message: 'Chave duplicada.' });
    keys.add(field.key);
  });
  template.elements.forEach((element, index) => {
    if (element.type === 'text' && element.minFontSize > element.fontSize) {
      ctx.addIssue({ code: 'custom', path: ['elements', index, 'minFontSize'], message: 'Tamanho mínimo maior que a fonte.' });
    }
    if (element.type === 'shape' || !element.binding) return;
    const field = template.dynamicFields.find((entry) => entry.id === element.binding?.fieldId);
    if (!field || field.dataType !== (element.type === 'text' ? 'text' : 'image')) {
      ctx.addIssue({ code: 'custom', path: ['elements', index, 'binding'], message: 'Campo ausente ou incompatível.' });
    }
  });
});
export type Template = z.infer<typeof templateSchema>;

export const brandSchema = z.strictObject({
  ...metadata,
  palette: z.record(name, color),
  fonts: z.array(z.strictObject({ id, family: name, assetId: id.nullable() })),
  logos: z.array(z.strictObject({ id, name, assetId: id })),
});
export type Brand = z.infer<typeof brandSchema>;
