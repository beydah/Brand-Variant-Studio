import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATCH_SIZE,
  COLOR_TONES,
  DEFAULT_CONTROLS,
  FONT_CATEGORIES,
  contrastRatio,
  createProject,
  generateVariants,
  regenerateProject,
} from '../src/features/studio/model.ts';
import { parseBackup, serializeBackup, importBackup, listProjects } from '../src/features/studio/storage.ts';

test('generation returns a complete batch respecting selected categories and color tones', () => {
  for (const tone of COLOR_TONES) {
    const controls = { fontCategory: 'Tech/Mono', colorTone: tone, allowTransforms: false };
    const variants = generateVariants(controls);
    assert.equal(variants.length, BATCH_SIZE);
    assert.equal(new Set(variants.map((variant) => variant.id)).size, BATCH_SIZE);
    for (const variant of variants) {
      assert.equal(variant.fontCategory, 'Tech/Mono');
      assert.ok(FONT_CATEGORIES['Tech/Mono'].includes(variant.fontFamily));
      assert.match(variant.bgHex, /^#[\da-f]{6}$/i);
      assert.ok(['#000000', '#ffffff'].includes(variant.textHex));
      assert.ok(variant.contrastScore >= 4.5);
      assert.ok(Math.abs(variant.contrastScore - contrastRatio(variant.bgHex, variant.textHex)) < 1e-10);
      if (tone === 'Monochrome') assert.equal(variant.bgHex.slice(1, 3), variant.bgHex.slice(3, 5));
      if (!controls.allowTransforms) assert.deepEqual(variant.styles, {});
    }
  }
});

test('regeneration replaces the batch and retains saved variants and their references', () => {
  const firstBatch = generateVariants(DEFAULT_CONTROLS);
  const saved = firstBatch[0];
  const unsaved = firstBatch[1];
  const project = {
    ...createProject('  Type study  ', '  Example Co  '),
    variants: firstBatch,
    savedVariantIds: [saved.id],
  };
  const next = regenerateProject(project, { fontCategory: 'Serif', colorTone: 'Pastel', allowTransforms: true });
  assert.equal(next.variants.length, BATCH_SIZE + 1);
  assert.deepEqual(next.variants.at(-1), saved);
  assert.ok(!next.variants.some((variant) => variant.id === unsaved.id));
  assert.deepEqual(next.savedVariantIds, [saved.id]);
  assert.equal(next.controls.fontCategory, 'Serif');
  assert.equal(next.variants.slice(0, BATCH_SIZE).every((variant) => variant.fontCategory === 'Serif'), true);
});

test('backup serialization carries the supported format and parsed projects are validated', () => {
  const project = {
    ...createProject('Type study', 'Example Co'),
    variants: generateVariants(DEFAULT_CONTROLS).slice(0, 2),
  };
  project.savedVariantIds = [project.variants[0].id];
  const serialized = serializeBackup([project]);
  const envelope = JSON.parse(serialized);
  assert.equal(envelope.format, 'brand-variant-studio');
  assert.equal(envelope.version, 1);
  const [parsed] = parseBackup(serialized);
  assert.equal(parsed.name, project.name);
  assert.equal(parsed.savedVariantIds[0], project.savedVariantIds[0]);
  assert.ok(Math.abs(parsed.variants[0].contrastScore - contrastRatio(parsed.variants[0].bgHex, parsed.variants[0].textHex)) < 1e-10);
  const [legacy] = parseBackup(serializeBackup([{ ...project, brandName: '   ' }]));
  assert.equal(legacy.brandName, project.name);

  for (const [source, message] of [
    ['not json', /could not be read as JSON/],
    [JSON.stringify({ format: 'other', version: 1, projects: [] }), /Choose a Brand Variant Studio/],
    [JSON.stringify({ format: 'brand-variant-studio', version: 99, projects: [] }), /unsupported version/],
    [JSON.stringify({ format: 'brand-variant-studio', version: 1, projects: [{ ...project, savedVariantIds: ['missing'] }] }), /invalid saved variant references/],
    [JSON.stringify({ format: 'brand-variant-studio', version: 1, projects: [{ ...project, variants: [{ ...project.variants[0], fontFamily: 'Not a font' }] }] }), /invalid typography or color data/],
  ]) assert.throws(() => parseBackup(source), message);
});

// A small in-memory IndexedDB surface is enough to exercise the storage transaction paths.
function installMemoryIndexedDB() {
  const databases = new Map();
  globalThis.indexedDB = {
    open(name) {
      const request = {};
      queueMicrotask(() => {
        let database = databases.get(name);
        const fresh = !database;
        if (!database) {
          database = { records: new Map() };
          databases.set(name, database);
        }
        request.result = {
          onversionchange: null,
          close() {},
          createObjectStore() {},
          transaction(_store, mode) {
            const transaction = { error: null, oncomplete: null, onabort: null };
            let aborted = false;
            const finish = () => {
              if (!aborted) queueMicrotask(() => transaction.oncomplete?.());
            };
            transaction.abort = () => {
              aborted = true;
              queueMicrotask(() => transaction.onabort?.());
            };
            transaction.objectStore = () => ({
              getAllKeys() {
                const req = {};
                queueMicrotask(() => { req.result = [...database.records.keys()]; req.onsuccess?.(); finish(); });
                return req;
              },
              getAll() {
                const req = {};
                queueMicrotask(() => { req.result = [...database.records.values()]; req.onsuccess?.(); finish(); });
                return req;
              },
              add(value) {
                if (mode !== 'readwrite') throw new Error('Readonly transaction');
                if (database.records.has(value.id)) throw new Error('ConstraintError');
                database.records.set(value.id, value);
                finish();
              },
              put(value) { database.records.set(value.id, value); finish(); },
              delete(id) { database.records.delete(id); finish(); },
            });
            return transaction;
          },
        };
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

test('backup import keeps existing records and remaps colliding project IDs', async () => {
  installMemoryIndexedDB();
  const existing = { ...createProject('Existing'), name: 'Existing' };
  const incoming = { ...createProject('Incoming'), id: existing.id, name: 'Incoming' };
  await importBackup(serializeBackup([existing]));
  const [imported] = await importBackup(serializeBackup([incoming]));
  assert.notEqual(imported.id, existing.id);
  const projects = await listProjects();
  assert.equal(projects.length, 2);
  assert.deepEqual(new Set(projects.map((project) => project.name)), new Set(['Existing', 'Incoming']));
  assert.ok(projects.some((project) => project.id === existing.id));
});

test('invalid backup is rejected before opening a write transaction', async () => {
  globalThis.indexedDB = { open() { throw new Error('database should not be opened for invalid input'); } };
  await assert.rejects(importBackup('{'), /could not be read as JSON/);
});
