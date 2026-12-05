export const FONT_CATEGORIES = {
  'Sans Serif': ['Inter', 'Roboto', 'Poppins', 'Montserrat', 'Lato', 'Outfit', 'Plus Jakarta Sans', 'Work Sans', 'DM Sans', 'Syne'],
  Serif: ['Playfair Display', 'Merriweather', 'Lora', 'PT Serif', 'Cinzel', 'EB Garamond', 'Cormorant Garamond', 'Libre Baskerville'],
  Display: ['Bebas Neue', 'Righteous', 'Abril Fatface', 'Anton', 'Josefin Sans', 'Comfortaa', 'Space Grotesk', 'Oswald'],
  'Tech/Mono': ['Space Mono', 'Roboto Mono', 'Fira Code', 'JetBrains Mono', 'Share Tech Mono', 'VT323'],
  Elegant: ['Cinzel Decorative', 'Italiana', 'Tenor Sans', 'Forum', 'Marcellus', 'Prata'],
} as const;

export const COLOR_TONES = ['All', 'Dark', 'Light', 'Vibrant', 'Pastel', 'Monochrome'] as const;
export const FONT_WEIGHTS = [300, 400, 500, 600, 700] as const;
export const BATCH_SIZE = 100;
const multiWeightFonts = new Set([
  'Inter', 'Roboto', 'Poppins', 'Montserrat', 'Outfit', 'Plus Jakarta Sans',
  'Work Sans', 'DM Sans',
  'Space Grotesk', 'Roboto Mono', 'Fira Code', 'JetBrains Mono',
]);

export function availableFontWeights(family: string): readonly number[] {
  return multiWeightFonts.has(family) ? FONT_WEIGHTS : [400];
}

export type FontCategory = keyof typeof FONT_CATEGORIES;
export type ColorTone = (typeof COLOR_TONES)[number];

export interface GenerationControls {
  fontCategory: 'All' | FontCategory;
  colorTone: ColorTone;
  allowTransforms: boolean;
}

export const DEFAULT_CONTROLS: Readonly<GenerationControls> = {
  fontCategory: 'All',
  colorTone: 'All',
  allowTransforms: false,
};

export interface Variant {
  id: string;
  fontFamily: string;
  fontCategory: FontCategory;
  fontWeight: number;
  bgHex: string;
  textHex: string;
  contrastScore: number;
  styles: {
    textTransform?: 'uppercase' | 'lowercase';
    letterSpacing?: string;
  };
}

export interface Project {
  id: string;
  name: string;
  brandName: string;
  createdAt: string;
  updatedAt: string;
  controls: GenerationControls;
  variants: Variant[];
  savedVariantIds: string[];
}

const categories = Object.keys(FONT_CATEGORIES) as FontCategory[];
const toneRanges: Record<ColorTone, readonly [number, number, number, number]> = {
  All: [0, 100, 0, 100],
  Dark: [20, 50, 10, 20],
  Light: [10, 30, 80, 15],
  Vibrant: [70, 30, 40, 20],
  Pastel: [40, 40, 75, 15],
  Monochrome: [0, 0, 0, 100],
};

export function createId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function randomInt(range: number) {
  return Math.floor(Math.random() * range);
}

function pick<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

function toHex(hue: number, saturation: number, lightness: number) {
  const light = lightness / 100;
  const amplitude = (saturation / 100) * Math.min(light, 1 - light);
  const channel = (offset: number) => {
    const position = (offset + hue / 30) % 12;
    const value = light - amplitude * Math.max(-1, Math.min(position - 3, 9 - position, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function luminance(hex: string) {
  if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) {
    throw new TypeError('A hex color must contain three or six hexadecimal digits.');
  }
  const digits = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
  const channels = [0, 2, 4].map((start) => {
    const value = Number.parseInt(digits.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(firstHex: string, secondHex: string) {
  const first = luminance(firstHex);
  const second = luminance(secondHex);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function generatePalette(colorTone: ColorTone) {
  const [minimumSaturation, saturationRange, minimumLightness, lightnessRange] = toneRanges[colorTone];
  const bgHex = toHex(randomInt(360), minimumSaturation + randomInt(saturationRange), minimumLightness + randomInt(lightnessRange));
  const darkContrast = contrastRatio(bgHex, '#000000');
  const lightContrast = contrastRatio(bgHex, '#ffffff');

  return darkContrast >= lightContrast
    ? { bgHex, textHex: '#000000', contrastScore: darkContrast }
    : { bgHex, textHex: '#ffffff', contrastScore: lightContrast };
}

export function generateTypography(controls: GenerationControls) {
  const fontCategory = controls.fontCategory === 'All' ? pick(categories) : controls.fontCategory;
  const fontFamily = pick<string>(FONT_CATEGORIES[fontCategory]);
  const styles: Variant['styles'] = {};
  if (controls.allowTransforms) {
    const transform = Math.random();
    if (transform > 0.8) styles.textTransform = 'uppercase';
    else if (transform > 0.6) styles.textTransform = 'lowercase';
    if (Math.random() > 0.7) styles.letterSpacing = `${(Math.random() * 0.2).toFixed(2)}em`;
  }

  return {
    fontCategory,
    fontFamily,
    fontWeight: pick(availableFontWeights(fontFamily)),
    styles,
  };
}

export function generateVariants(controls: GenerationControls = DEFAULT_CONTROLS, count = BATCH_SIZE): Variant[] {
  return Array.from({ length: count }, () => ({
    id: createId(),
    ...generateTypography(controls),
    ...generatePalette(controls.colorTone),
  }));
}

export function createProject(name: string, brandName = name): Project {
  const trimmedName = name.trim();
  const trimmedBrandName = brandName.trim();
  if (!trimmedName) throw new TypeError('Enter a project name.');
  if (!trimmedBrandName) throw new TypeError('Enter a brand name.');
  const now = new Date().toISOString();
  return {
    id: createId(),
    name: trimmedName,
    brandName: trimmedBrandName,
    createdAt: now,
    updatedAt: now,
    controls: { ...DEFAULT_CONTROLS },
    variants: [],
    savedVariantIds: [],
  };
}

export function regenerateProject(project: Project, controls: GenerationControls = project.controls): Project {
  const saved = new Set(project.savedVariantIds);
  return {
    ...project,
    controls: { ...controls },
    updatedAt: new Date().toISOString(),
    variants: [...generateVariants(controls), ...project.variants.filter((variant) => saved.has(variant.id))],
  };
}
