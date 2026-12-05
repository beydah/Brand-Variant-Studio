import { COLOR_TONES, FONT_CATEGORIES, FONT_WEIGHTS, contrastRatio, createId } from './model.ts';
import type { FontCategory, GenerationControls, Project, Variant } from './model.ts';

const DATABASE = 'BrandVariantStudioProjects';
const STORE = 'projects';
const BACKUP_FORMAT = 'brand-variant-studio';
const BACKUP_VERSION = 1;
const STORAGE_ERROR = 'The studio could not access its local project storage. Check your browser’s storage settings and try again.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function isFontCategory(value: unknown): value is FontCategory {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(FONT_CATEGORIES, value);
}

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
}

function isControls(value: unknown): value is GenerationControls {
  return isRecord(value)
    && (value.fontCategory === 'All' || isFontCategory(value.fontCategory))
    && COLOR_TONES.some((tone) => tone === value.colorTone)
    && typeof value.allowTransforms === 'boolean';
}

function parseVariant(value: unknown, path: string): Variant {
  if (!isRecord(value)
    || !isNonEmptyString(value.id)
    || !isFontCategory(value.fontCategory)
    || typeof value.fontFamily !== 'string'
    || !FONT_CATEGORIES[value.fontCategory].some((font) => font === value.fontFamily)
    || typeof value.fontWeight !== 'number'
    || !FONT_WEIGHTS.some((weight) => weight === value.fontWeight)
    || !isHex(value.bgHex)
    || !isHex(value.textHex)
    || typeof value.contrastScore !== 'number'
    || !Number.isFinite(value.contrastScore)
    || !isRecord(value.styles)) {
    throw new Error(`${path} has invalid typography or color data.`);
  }

  const { textTransform, letterSpacing } = value.styles;
  if ((textTransform !== undefined && textTransform !== 'uppercase' && textTransform !== 'lowercase')
    || (letterSpacing !== undefined && (typeof letterSpacing !== 'string' || !/^0\.(?:[01]\d|20)em$/.test(letterSpacing)))) {
    throw new Error(`${path} has invalid text styles.`);
  }

  const styles: Variant['styles'] = {};
  if (textTransform !== undefined) styles.textTransform = textTransform;
  if (letterSpacing !== undefined) styles.letterSpacing = letterSpacing;

  return {
    id: value.id,
    fontFamily: value.fontFamily,
    fontCategory: value.fontCategory,
    fontWeight: value.fontWeight,
    bgHex: value.bgHex,
    textHex: value.textHex,
    contrastScore: contrastRatio(value.bgHex, value.textHex),
    styles,
  };
}

function parseProject(value: unknown, path: string): Project {
  if (!isRecord(value)
    || !isNonEmptyString(value.id)
    || !isNonEmptyString(value.name)
    || typeof value.brandName !== 'string'
    || !isTimestamp(value.createdAt)
    || !isTimestamp(value.updatedAt)
    || !isControls(value.controls)
    || !Array.isArray(value.variants)
    || !Array.isArray(value.savedVariantIds)) {
    throw new Error(`${path} has missing or invalid project data.`);
  }

  const variants = value.variants.map((variant, index) => parseVariant(variant, `${path}, variant ${index + 1}`));
  const variantIds = new Set(variants.map((variant) => variant.id));
  if (variantIds.size !== variants.length) throw new Error(`${path} contains duplicate variant IDs.`);

  const savedVariantIds = value.savedVariantIds;
  if (!savedVariantIds.every((id): id is string => typeof id === 'string' && variantIds.has(id))
    || new Set(savedVariantIds).size !== savedVariantIds.length) {
    throw new Error(`${path} contains invalid saved variant references.`);
  }

  return {
    id: value.id,
    name: value.name.trim(),
    brandName: value.brandName.trim() || value.name.trim(),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    controls: {
      fontCategory: value.controls.fontCategory,
      colorTone: value.controls.colorTone,
      allowTransforms: value.controls.allowTransforms,
    },
    variants,
    savedVariantIds,
  };
}

export function serializeBackup(projects: Project[]) {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, projects }, null, 2);
}

export function parseBackup(source: string): Project[] {
  let backup: unknown;
  try {
    backup = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file could not be read as JSON. Choose a Brand Variant Studio backup.');
  }

  if (!isRecord(backup) || backup.format !== BACKUP_FORMAT) {
    throw new Error('Choose a Brand Variant Studio project backup.');
  }
  if (backup.version !== BACKUP_VERSION) {
    throw new Error('This backup uses an unsupported version of the project format.');
  }
  if (!Array.isArray(backup.projects)) {
    throw new Error('The backup is missing its project list.');
  }

  return backup.projects.map((project, index) => parseProject(project, `Project ${index + 1}`));
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) request.transaction?.abort();
      else request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('The project database is blocked by another tab.'));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, setResult: (value: T) => void) => void) {
  let db: IDBDatabase | undefined;
  try {
    db = await openDatabase();
    const transaction = db.transaction(STORE, mode);
    return await new Promise<T>((resolve, reject) => {
      let result: T;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      try {
        work(transaction.objectStore(STORE), (value) => { result = value; });
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } catch (error) {
    throw new Error(STORAGE_ERROR, { cause: error });
  } finally {
    db?.close();
  }
}

export async function listProjects(): Promise<Project[]> {
  const projects = await transact<Project[]>('readonly', (store, setResult) => {
    const request = store.getAll();
    request.onsuccess = () => setResult(request.result);
  });
  return projects.map(withValidBrandName).sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
}

export function readProject(id: string) {
  return transact<Project | undefined>('readonly', (store, setResult) => {
    const request = store.get(id);
    request.onsuccess = () => setResult(request.result && withValidBrandName(request.result));
  });
}

function withValidBrandName(project: Project) {
  return project.brandName.trim() ? project : { ...project, brandName: project.name };
}

export function saveProject(project: Project) {
  return transact<void>('readwrite', (store) => { store.put(withValidBrandName(project)); });
}

export function deleteProject(id: string) {
  return transact<void>('readwrite', (store) => { store.delete(id); });
}

export async function importBackup(source: string): Promise<Project[]> {
  const projects = parseBackup(source);
  if (projects.length === 0) return [];

  return transact<Project[]>('readwrite', (store, setResult) => {
    const request = store.getAllKeys();
    request.onsuccess = () => {
      const occupied = new Set(request.result);
      const reserved = new Set(projects.map((project) => project.id));
      const imported = projects.map((project) => {
        let id = project.id;
        if (occupied.has(id)) {
          do { id = createId(); } while (occupied.has(id) || reserved.has(id));
        }
        occupied.add(id);
        const importedProject = id === project.id ? project : { ...project, id };
        store.add(importedProject);
        return importedProject;
      });
      setResult(imported);
    };
  });
}
