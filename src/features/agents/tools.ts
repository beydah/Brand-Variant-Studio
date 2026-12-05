import {
  COLOR_TONES, FONT_CATEGORIES, FONT_WEIGHTS, contrastRatio, generateVariants,
  type GenerationControls, type Project, type Variant,
} from '../studio/model.ts';

type ActiveProject = Pick<Project, 'variants' | 'brandName' | 'savedVariantIds'>;
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
    untrustedContentHint?: boolean;
  };
  execute(input: unknown): object | Promise<object>;
};

export class ToolInputError extends Error {}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fields(input: unknown, allowed: readonly string[]) {
  if (!isRecord(input) || Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new ToolInputError('Provide an object containing only the documented fields.');
  }
  return input;
}

const fontCategories = ['All', ...Object.keys(FONT_CATEGORIES)];
const hexPattern = '^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$';
const validHex = new RegExp(hexPattern);
const hexSchema = { type: 'string', pattern: hexPattern };
const idSchema = { type: 'string', minLength: 1, maxLength: 200 };
const limitSchema = { type: 'integer', minimum: 1, maximum: 100, default: 12 };

function objectSchema(properties: Record<string, object>, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

const controlsSchema = {
  fontCategory: { type: 'string', enum: fontCategories, default: 'All' },
  colorTone: { type: 'string', enum: COLOR_TONES, default: 'All' },
  allowTransforms: { type: 'boolean', default: false },
};

const variantSchema = objectSchema({
  id: idSchema,
  fontFamily: { type: 'string', minLength: 1, maxLength: 100 },
  fontCategory: { type: 'string', enum: Object.keys(FONT_CATEGORIES) },
  fontWeight: { type: 'integer', enum: FONT_WEIGHTS },
  bgHex: hexSchema,
  textHex: hexSchema,
  contrastScore: { type: 'number', description: 'Optional; the contrast is calculated from the provided colors.' },
  styles: objectSchema({
    textTransform: { type: 'string', enum: ['uppercase', 'lowercase'] },
    letterSpacing: { type: 'string', pattern: '^0\\.(?:[01]\\d|20)em$' },
  }),
}, ['id', 'fontFamily', 'fontCategory', 'fontWeight', 'bgHex', 'textHex']);

function controls(input: Record<string, unknown>): GenerationControls {
  const { fontCategory = 'All', colorTone = 'All', allowTransforms = false } = input;
  if (!fontCategories.some((category) => category === fontCategory)
    || !COLOR_TONES.some((tone) => tone === colorTone) || typeof allowTransforms !== 'boolean') {
    throw new ToolInputError('Choose a listed font category and color tone, and a boolean for allowTransforms.');
  }
  return {
    fontCategory: fontCategory as GenerationControls['fontCategory'],
    colorTone: colorTone as GenerationControls['colorTone'],
    allowTransforms,
  };
}

function readLimit(value: unknown) {
  if (value === undefined) return 12;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100) {
    throw new ToolInputError('Limit must be an integer from 1 to 100.');
  }
  return value;
}

function readText(value: unknown, label: string, maxLength: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new ToolInputError(`${label} must be non-empty and at most ${maxLength} characters.`);
  }
  return value;
}

function readVariant(value: unknown): Variant {
  const { id, fontFamily, fontCategory, fontWeight, bgHex, textHex, contrastScore, styles = {} } =
    fields(value, Object.keys(variantSchema.properties));
  if (typeof fontCategory !== 'string' || !Object.hasOwn(FONT_CATEGORIES, fontCategory)
    || typeof fontFamily !== 'string'
    || !(FONT_CATEGORIES[fontCategory as Variant['fontCategory']] as readonly string[]).includes(fontFamily)
    || typeof fontWeight !== 'number' || !FONT_WEIGHTS.some((weight) => weight === fontWeight)
    || typeof bgHex !== 'string' || !validHex.test(bgHex)
    || typeof textHex !== 'string' || !validHex.test(textHex)
    || (contrastScore !== undefined && (typeof contrastScore !== 'number' || !Number.isFinite(contrastScore)))) {
    throw new ToolInputError('Provide a studio variant with supported typography and hexadecimal colors.');
  }
  const { textTransform, letterSpacing } = fields(styles, ['textTransform', 'letterSpacing']);
  if ((textTransform !== undefined && textTransform !== 'uppercase' && textTransform !== 'lowercase')
    || (letterSpacing !== undefined && (typeof letterSpacing !== 'string' || !/^0\.(?:[01]\d|20)em$/.test(letterSpacing)))) {
    throw new ToolInputError('Provide supported studio text styles.');
  }
  return {
    id: readText(id, 'Variant ID', 200),
    fontFamily,
    fontCategory: fontCategory as Variant['fontCategory'],
    fontWeight,
    bgHex,
    textHex,
    contrastScore: contrastRatio(bgHex, textHex),
    styles: {
      ...(textTransform === undefined ? {} : { textTransform }),
      ...(letterSpacing === undefined ? {} : { letterSpacing }),
    },
  };
}

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function resolveVariants(
  input: Record<string, unknown>, project: ActiveProject | undefined, minimum: number, maximum: number,
): Variant[] {
  const { variants, variantIds } = input;
  if (variants !== undefined && variantIds !== undefined) {
    throw new ToolInputError('Provide either variants or active-project variant IDs.');
  }
  const selected = variants === undefined ? variantIds : variants;
  if (!Array.isArray(selected) || selected.length < minimum || selected.length > maximum) {
    throw new ToolInputError(`Provide ${minimum === maximum ? minimum : `${minimum} to ${maximum}`} variants.`);
  }
  const resolved = selected.map((value) => {
    if (variants !== undefined) return readVariant(value);
    const id = readText(value, 'Variant ID', 200);
    const variant = project?.variants.find((candidate) => candidate.id === id);
    if (!variant) throw new ToolInputError('A variant ID does not exist in the active project.');
    return variant;
  });
  if (new Set(resolved.map(({ id }) => id)).size !== resolved.length) {
    throw new ToolInputError('Select distinct variants.');
  }
  return resolved;
}

export function createStudioTools(getActiveProject?: () => ActiveProject | undefined): Tool[] {
  const selection = (minimum: number, maximum: number) => ({
    variants: { type: 'array', items: variantSchema, minItems: minimum, maxItems: maximum },
    ...(getActiveProject ? {
      variantIds: { type: 'array', items: idSchema, minItems: minimum, maxItems: maximum, uniqueItems: true },
    } : {}),
  });
  const compareSelection = selection(2, 2);
  const previewSelection = selection(1, 12);
  return [
    {
      name: 'list_filters',
      title: 'List filters',
      description: 'List the studio’s font categories, font families, and generation color tones.',
      inputSchema: objectSchema({}),
      annotations: readOnly,
      execute(input) {
        fields(input, []);
        return { fontCategories: [...fontCategories], fontsByCategory: structuredClone(FONT_CATEGORIES), colorTones: [...COLOR_TONES] };
      },
    },
    {
      name: 'search_variants',
      title: 'Search variants',
      description: getActiveProject
        ? 'Find variants in the active browser project, optionally filtering by font category or favorites.'
        : 'Search variants in a supplied collection, including variants returned from a preview.',
      inputSchema: objectSchema({
        fontCategory: controlsSchema.fontCategory,
        query: { type: 'string', minLength: 1, maxLength: 100, description: 'Match part of a font family name.' },
        limit: limitSchema,
        ...(getActiveProject ? { favoritesOnly: { type: 'boolean', default: false } } : {
          variants: { type: 'array', items: variantSchema, maxItems: 100 },
        }),
      }),
      annotations: { ...readOnly, untrustedContentHint: true },
      execute(input) {
        const args = fields(input, getActiveProject
          ? ['fontCategory', 'query', 'limit', 'favoritesOnly']
          : ['fontCategory', 'query', 'limit', 'variants']);
        const filters = controls(args);
        const limit = readLimit(args.limit);
        const query = args.query === undefined ? '' : readText(args.query, 'Font query', 100).trim().toLowerCase();
        const project = getActiveProject?.();
        if (args.favoritesOnly !== undefined && typeof args.favoritesOnly !== 'boolean') {
          throw new ToolInputError('Favorites only must be a boolean.');
        }
        if (getActiveProject && !project) throw new ToolInputError('Open a project to search its variants.');
        const candidates = project?.variants ?? (args.variants === undefined ? [] : resolveVariants(args, undefined, 0, 100));
        const favorites = args.favoritesOnly ? new Set(project?.savedVariantIds) : undefined;
        const variants = candidates.filter((variant) =>
          (filters.fontCategory === 'All' || variant.fontCategory === filters.fontCategory)
          && variant.fontFamily.toLowerCase().includes(query)
          && (!favorites || favorites.has(variant.id)));
        return { source: project ? 'active_project' : 'supplied', total: variants.length, variants: variants.slice(0, limit) };
      },
    },
    {
      name: 'compare_variants',
      title: 'Compare variants',
      description: 'Compare two variants by typography, palette, and calculated text contrast.'
        + (getActiveProject ? ' Supply two active-project IDs or two complete variants.' : ' Supply two complete variants.'),
      inputSchema: objectSchema(compareSelection, getActiveProject ? [] : ['variants']),
      annotations: { ...readOnly, untrustedContentHint: true },
      execute(input) {
        const args = fields(input, Object.keys(compareSelection));
        const variants = resolveVariants(args, getActiveProject?.(), 2, 2);
        return { variants, contrastDifference: Math.abs(variants[0].contrastScore - variants[1].contrastScore) };
      },
    },
    {
      name: 'preview_variants',
      title: 'Preview variants',
      description: 'Generate new variants and return preview text and styling using optional studio filters.'
        + (getActiveProject ? ' Use the active brand name or supply preview text. Optionally preview existing variants by ID.' : ' Supply preview text. Optionally preview complete variants from an earlier result.'),
      inputSchema: objectSchema({
        ...previewSelection,
        ...controlsSchema,
        limit: { type: 'integer', minimum: 1, maximum: 12, default: 6 },
        text: { type: 'string', minLength: 1, maxLength: 200 },
      }, getActiveProject ? [] : ['text']),
      annotations: { ...readOnly, idempotentHint: false, untrustedContentHint: true },
      execute(input) {
        const args = fields(input, [...Object.keys(previewSelection), ...Object.keys(controlsSchema), 'limit', 'text']);
        const project = getActiveProject?.();
        const text = args.text === undefined && project ? project.brandName : readText(args.text, 'Preview text', 200);
        const filters = controls(args);
        const limit = args.limit === undefined ? 6 : readLimit(args.limit);
        if (limit > 12) throw new ToolInputError('Preview limit must be from 1 to 12.');
        const variants = args.variants === undefined && args.variantIds === undefined
          ? generateVariants(filters, limit)
          : resolveVariants(args, project, 1, 12).slice(0, args.limit === undefined ? undefined : limit);
        return {
          variants,
          previews: variants.map(({ id, fontFamily, fontWeight, bgHex, textHex, styles }) => ({
            id, text, fontFamily, fontWeight, bgHex, textHex, ...styles,
          })),
        };
      },
    },
  ];
}

export function createFavoriteTool(saveFavorite: (variantId: string) => Promise<void>): Tool {
  return {
    name: 'add_favorite',
    title: 'Add favorite',
    description: 'Save an existing variant to the current browser project’s favorites.',
    inputSchema: objectSchema({ variantId: idSchema }, ['variantId']),
    annotations: { ...readOnly, readOnlyHint: false },
    async execute(input) {
      const variantId = readText(fields(input, ['variantId']).variantId, 'Variant ID', 200);
      await saveFavorite(variantId);
      return { variantId, saved: true };
    },
  };
}
