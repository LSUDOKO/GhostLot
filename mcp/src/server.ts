#!/usr/bin/env -S node --experimental-strip-types --no-warnings
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { API_URL, TOOLS } from "./tools.ts";

const server = new McpServer({ name: "ghostlot-mcp", version: "0.1.0" });

for (const t of TOOLS) {
  server.registerTool(
    t.name,
    { title: t.title, description: t.description, inputSchema: t.inputSchema },
    async (args: Record<string, unknown>) => {
      try {
        const result = await t.run(args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (e) {
        return {
          isError: true,
          content: [
            { type: "text" as const, text: e instanceof Error ? e.message : String(e) },
          ],
        };
      }
    },
  );
}

await server.connect(new StdioServerTransport());
// stdout is the MCP channel; log to stderr only.
console.error(`ghostlot-mcp ready (API ${API_URL})`);
