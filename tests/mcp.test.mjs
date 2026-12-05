import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, POST } from '../src/app/api/mcp/route.ts';
import { registerStudioTools } from '../src/features/agents/webmcp.ts';

const endpoint = 'http://localhost:3000/api/mcp';

function request(method, params, options = {}) {
  const { headers = {}, notification = false } = options;
  return POST(new Request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', ...(notification ? {} : { id: 1 }), method, params }),
  }));
}

test('remote MCP initializes and lists only stateless tools', async () => {
  const initialize = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'tests', version: '1' } });
  assert.equal(initialize.headers.get('mcp-session-id'), null);
  assert.deepEqual((await initialize.json()).result.capabilities, { tools: {} });
  assert.equal((await request('notifications/initialized', undefined, { notification: true })).status, 202);
  const response = await request('tools/list', {}, { headers: { 'Mcp-Protocol-Version': '2025-11-25' } });
  assert.deepEqual((await response.json()).result.tools.map(({ name }) => name), [
    'list_filters', 'search_variants', 'compare_variants', 'preview_variants',
  ]);
  assert.equal((await request('tools/call', { name: 'add_favorite', arguments: { variantId: 'local-id' } }).then((response) => response.json())).error.code, -32602);
  assert.equal(GET(new Request(endpoint)).status, 405);
  assert.equal((await request('tools/list', {}, { headers: { Origin: 'https://example.test' } })).status, 403);
});

test('modern MCP discovers capabilities and validates routing headers', async () => {
  const version = '2026-07-28';
  const headers = { 'Mcp-Protocol-Version': version, 'Mcp-Method': 'server/discover' };
  const params = { _meta: {
    'io.modelcontextprotocol/protocolVersion': version,
    'io.modelcontextprotocol/clientInfo': { name: 'tests', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  } };
  const discovery = await request('server/discover', params, { headers });
  const { result } = await discovery.json();
  assert.equal(result.resultType, 'complete');
  assert.ok(result.supportedVersions.includes(version));
  const mismatch = await request('tools/list', params, { headers });
  assert.equal(mismatch.status, 400);
  assert.equal((await mismatch.json()).error.code, -32020);
});

test('remote samples can be compared and previewed using only supplied inputs', async () => {
  async function call(name, args) {
    return (await (await request('tools/call', { name, arguments: args })).json()).result;
  }
  const { structuredContent: { variants } } = await call('preview_variants', { text: 'Brand test', limit: 2, fontCategory: 'Serif', colorTone: 'Monochrome' });
  assert.equal(variants.length, 2);
  assert.ok(variants.every(({ fontCategory }) => fontCategory === 'Serif'));
  assert.deepEqual((await call('search_variants', { variants, fontCategory: 'Serif', limit: 1 })).structuredContent.variants, variants.slice(0, 1));
  const { structuredContent: comparison } = await call('compare_variants', { variants });
  assert.equal(comparison.contrastDifference, Math.abs(variants[0].contrastScore - variants[1].contrastScore));
  const { structuredContent: { previews } } = await call('preview_variants', { variants, text: 'Brand test' });
  assert.ok(previews.every(({ text }) => text === 'Brand test'));
  assert.equal((await call('preview_variants', { variants, text: 'Brand test', limit: 1 })).structuredContent.previews.length, 1);
  assert.equal((await call('search_variants', { limit: 101 })).isError, true);
  assert.equal((await call('preview_variants', { variantIds: [variants[0].id], text: 'Brand test' })).isError, true);
});

test('WebMCP registers the browser-only favorite tool and observes project changes', async (t) => {
  const registered = new Map();
  const signals = [];
  globalThis.document = {
    modelContext: { registerTool(tool, { signal }) { registered.set(tool.name, tool); signals.push(signal); } },
  };
  t.after(() => { delete globalThis.document; });
  const variant = {
    id: 'local-id', fontFamily: 'Inter', fontCategory: 'Sans Serif', fontWeight: 400,
    bgHex: '#ffffff', textHex: '#000000', contrastScore: 21, styles: {},
  };
  let project = { variants: [variant], brandName: 'Local Brand', savedVariantIds: [] };
  const cleanup = registerStudioTools({
    getActiveProject: () => project,
    async saveFavorite(id) {
      assert.equal(id, 'local-id');
      project = { ...project, savedVariantIds: [id] };
    },
  });
  assert.equal(registered.size, 5);
  const search = registered.get('search_variants');
  assert.equal((await search.execute({ favoritesOnly: true })).total, 0);
  assert.deepEqual(await registered.get('add_favorite').execute({ variantId: variant.id }), { variantId: variant.id, saved: true });
  assert.equal((await search.execute({ favoritesOnly: true })).total, 1);
  assert.equal((await registered.get('preview_variants').execute({ variantIds: [variant.id] })).previews[0].text, 'Local Brand');
  cleanup();
  assert.ok(signals.every((signal) => signal.aborted));
  assert.deepEqual(await registered.get('add_favorite').execute({ variantId: variant.id }), {
    error: 'This studio tool is no longer available.',
  });
});
