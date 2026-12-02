// Calls every ghostlot-mcp tool through a real MCP client against a running
// GhostLot API (GHOSTLOT_API_URL). Usage: npm run smoke
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [
    "--experimental-strip-types",
    "--no-warnings",
    fileURLToPath(new URL("./server.ts", import.meta.url)),
  ],
  env: { ...process.env } as Record<string, string>,
});
const client = new Client({ name: "ghostlot-smoke", version: "0.1.0" });
await client.connect(transport);

const calls: [string, Record<string, unknown>][] = [
  ["sheets_for", { lat: 39.96216079065, lon: -83.000704785988 }],
  ["history_at", { lat: 39.96216079065, lon: -83.000704785988, radius_m: 120 }],
  ["haunting_score", { address: "1 S High St, Columbus, OH 43215" }],
  ["sweep", { bbox: [-83.004, 39.959, -82.996, 39.965] }],
];
let failed = 0;
for (const [name, args] of calls) {
  const r = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { type: string; text: string }[];
  };
  const text = r.content.map((c) => c.text).join("");
  if (r.isError) failed++;
  console.log(`--- ${name} ${r.isError ? "ERROR" : "ok"}\n${text.slice(0, 600)}\n`);
}
await client.close();
process.exit(failed ? 1 : 0);
