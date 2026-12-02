import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Starts the real MCP server over stdio and lists its tools (MCP handshake).
// Tool calls need a running GhostLot API, so they are covered by `npm run mcp:e2e`.
test("ghostlot-mcp lists its tools over stdio", async () => {
  const server = spawn(
    process.execPath,
    [
      "--experimental-strip-types",
      "--no-warnings",
      fileURLToPath(new URL("./server.ts", import.meta.url)),
    ],
    {
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const send = (msg: object) => server.stdin.write(JSON.stringify(msg) + "\n");
  const replies: Record<number, unknown> = {};
  let buf = "";
  server.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.trim()) {
        const m = JSON.parse(line);
        if (m.id !== undefined) replies[m.id] = m;
      }
    }
  });
  const waitFor = async (id: number) => {
    for (let t = 0; t < 100 && !replies[id]; t++)
      await new Promise((r) => setTimeout(r, 50));
    return replies[id] as {
      result: { tools: { name: string; inputSchema: { properties: object } }[] };
    };
  };
  send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    },
  });
  await waitFor(1);
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const list = await waitFor(2);
  server.kill();
  const names = list.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["haunting_score", "history_at", "sheets_for", "sweep"]);
  const history = list.result.tools.find((t) => t.name === "history_at")!;
  assert.ok("radius_m" in history.inputSchema.properties);
});
