import { createStudioTools, isRecord, ToolInputError } from '../../../features/agents/tools.ts';
import { site } from '../../site.ts';

const modernVersion = '2026-07-28';
const legacyVersions = ['2025-11-25', '2025-06-18', '2025-03-26'];
const supportedVersions = [modernVersion, ...legacyVersions];
const versionKey = 'io.modelcontextprotocol/protocolVersion';
const serverInfo = { name: 'brand-variant-studio', title: site.name, version: '0.1.0' };
const capabilities = { tools: {} };
const tools = createStudioTools();
const toolDefinitions = tools.map(({ name, title, description, inputSchema, annotations }) => ({
  name, title, description, inputSchema, annotations,
}));
const maxBodyBytes = 32 * 1024;
class BodyTooLargeError extends Error {}

type RpcId = string | number | null;
const headers = { 'Cache-Control': 'no-store' };

function respond(id: RpcId, payload: object, status = 200) {
  return Response.json({ jsonrpc: '2.0', id, ...payload }, { status, headers });
}

function fail(id: RpcId, code: number, message: string, status = 200, data?: object) {
  return respond(id, { error: { code, message, ...(data && { data }) } }, status);
}

function originAllowed(request: Request) {
  const origin = request.headers.get('origin');
  if (origin === null || origin === site.url) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  const target = new URL(request.url);
  return ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) && origin === target.origin;
}

export function GET(request: Request) {
  if (!originAllowed(request)) return fail(null, -32600, 'Invalid origin.', 403);
  return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '';
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLargeError();
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } finally {
    reader.releaseLock();
  }
}

function decodedName(value: string | null) {
  const encoded = value?.match(/^=\?base64\?([A-Za-z0-9+/]+={0,2})\?=$/);
  if (!encoded) return value;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(encoded[1], 'base64'));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!originAllowed(request)) return fail(null, -32600, 'Invalid origin.', 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return fail(null, -32600, 'Send an application/json request body.', 415);
  }

  let body: unknown;
  try {
    body = await readBody(request);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return fail(null, -32600, 'Request body is too large.', 413);
    return fail(null, -32700, 'Invalid JSON.', 400);
  }

  if (!isRecord(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string'
    || (body.id !== undefined && typeof body.id !== 'string'
      && (typeof body.id !== 'number' || !Number.isFinite(body.id)))) {
    return fail(null, -32600, 'Invalid JSON-RPC request.', 400);
  }
  const { id = null, method } = body as { id?: string | number; method: string };
  const params = body.params === undefined ? {} : body.params;
  if (!isRecord(params)) return fail(id, -32602, 'Parameters must be an object.');
  const version = request.headers.get('mcp-protocol-version');
  const metaVersion = isRecord(params._meta) ? params._meta[versionKey] : undefined;
  const modern = version === modernVersion || metaVersion === modernVersion;
  if (version !== null && !supportedVersions.includes(version)) {
    return fail(id, -32022, 'Unsupported protocol version.', 400, { supported: supportedVersions, requested: version });
  }
  if (modern && (version !== metaVersion
    || request.headers.get('mcp-method') !== method
    || (method === 'tools/call' && decodedName(request.headers.get('mcp-name')) !== params.name))) {
    return fail(id, -32020, 'MCP headers must match the request body.', 400);
  }

  if (id === null) {
    if (method.startsWith('notifications/')) return new Response(null, { status: 202, headers });
    return fail(null, -32600, 'A request ID is required.', 400);
  }

  const result = (value: object) => respond(id, { result: modern ? { resultType: 'complete', ...value } : value });
  switch (method) {
    case 'initialize': {
      if (modern) return fail(id, -32601, 'Method not found.', 404);
      const requested = params.protocolVersion;
      if (typeof requested !== 'string') return fail(id, -32602, 'Specify a protocol version.');
      return result({ protocolVersion: legacyVersions.includes(requested) ? requested : legacyVersions[0], capabilities, serverInfo });
    }
    case 'server/discover':
      if (!modern) return fail(id, -32601, 'Method not found.', 400);
      return result({ supportedVersions, capabilities, _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo } });
    case 'ping':
      return result({});
    case 'tools/list':
      if (params.cursor !== undefined) return fail(id, -32602, 'There are no additional tool pages.');
      return result({ tools: toolDefinitions });
    case 'tools/call': {
      if (typeof params.name !== 'string' || (params.arguments !== undefined && !isRecord(params.arguments))) {
        return fail(id, -32602, 'Provide a tool name and an optional arguments object.');
      }
      const tool = tools.find(({ name }) => name === params.name);
      if (!tool) return fail(id, -32602, 'Unknown tool.');
      try {
        const structuredContent = await tool.execute(params.arguments ?? {});
        return result({ structuredContent, content: [{ type: 'text', text: JSON.stringify(structuredContent) }] });
      } catch (error) {
        if (!(error instanceof ToolInputError)) return fail(id, -32603, 'Internal error.');
        return result({ isError: true, content: [{ type: 'text', text: error.message }] });
      }
    }
    default:
      return fail(id, -32601, 'Method not found.', modern ? 404 : 200);
  }
}
