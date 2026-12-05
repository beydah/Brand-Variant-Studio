# Agent tools

Brand Variant Studio provides WebMCP tools for the active browser project and an MCP endpoint for stateless typography and color exploration.

## Browser access with WebMCP

Open the studio in a browser that supports WebMCP and activate a project. The agent can discover the registered tools through the browser's model context. For example, ask it to find two serif variants, compare their text contrast, and save your chosen variant to the project.

| Tool | Browser input |
| --- | --- |
| `list_filters` | None |
| `search_variants` | Optional font category, font name query, result limit, and favorites filter |
| `compare_variants` | Two active-project variant IDs or two full variant records |
| `preview_variants` | Optional filters and preview text. Defaults to the active brand name. Can accept existing variant IDs or records. |
| `add_favorite` | One active-project variant ID. Saving an existing favorite is idempotent. |

## Remote MCP

Configure a Streamable HTTP client with the endpoint [brand.beydahsaglam.com/api/mcp](https://brand.beydahsaglam.com/api/mcp). To use a local development server, point the client at `http://localhost:3000/api/mcp`. Call `tools/list` for the current input schemas.

Remote clients can call `list_filters`, `search_variants`, `compare_variants`, and `preview_variants`. Start with `preview_variants` to generate complete variant records, then pass two records to `compare_variants` or a collection to `search_variants`. The endpoint accepts JSON via POST and returns a JSON response. The caller supplies the text and records. Browser projects, favorites, and backups are inaccessible through this endpoint.

Run this example from a shell with curl while the local development server is running.

```sh
curl -sS http://localhost:3000/api/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: preview_variants' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28"},"name":"preview_variants","arguments":{"text":"Northline","fontCategory":"Serif","colorTone":"Pastel","limit":2}}}'
```

The response contains two variants and their resolved preview text and styles in `result.structuredContent`. Preview generation varies between calls.
