import express from "express";
import jwt from "jsonwebtoken";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const SECRET = "dev-secret-change-me";
const employees = {
  mohammed: { days: 22, salary: 9000,  manager: "karim" },
  youssef:  { days: 18, salary: 9500,  manager: "karim" },
  karim:    { days: 25, salary: 20000, manager: null },
};
const requests = [];

// --- RBAC: the rules live HERE, in the system that owns the data ---
function canAccess(user, target) {
  if (user.role === "hr") return true;                       // HR sees everyone
  if (user.sub === target) return true;                      // you see yourself
  if (user.role === "manager" && employees[target]?.manager === user.sub) return true; // your team
  return false;
}
const text = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
const denied = (user, action) => {
  console.error(`⛔ DENIED: ${user.sub} (${user.role}) -> ${action}`);
  return text({ error: "Forbidden: you are not allowed to do this." });
};

// A fresh MCP server per request, bound to the VERIFIED user
function buildServer(user) {
  const server = new McpServer({ name: "hr", version: "2.0.0" });

  server.registerTool("get_leave_balance", {
    description: "Get remaining paid leave days for an employee.",
    inputSchema: { employee: z.string() },
  }, async ({ employee }) =>
    canAccess(user, employee)
      ? text({ employee, days: employees[employee]?.days ?? 0 })
      : denied(user, `balance of ${employee}`));

  server.registerTool("create_leave_request", {
    description: "Submit a leave request. Dates in YYYY-MM-DD.",
    inputSchema: { employee: z.string(), start: z.string(), end: z.string() },
  }, async ({ employee, start, end }) => {
    if (!canAccess(user, employee)) return denied(user, `leave for ${employee}`);
    const r = { id: requests.length + 1, employee, start, end, status: "pending", createdBy: user.sub };
    requests.push(r);
    console.error("✅ HR log:", r);
    return text(r);
  });

  server.registerTool("get_salary", {
    description: "Get an employee's monthly salary in MAD.",
    inputSchema: { employee: z.string() },
  }, async ({ employee }) =>
    user.role === "hr" || user.sub === employee
      ? text({ employee, salary: employees[employee]?.salary })
      : denied(user, `salary of ${employee}`));

  return server;
}

// --- The door: no valid badge, no entry ---
const app = express();
app.use(express.json());

app.post("/mcp", async (req, res) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  let user;
  try { user = jwt.verify(token, SECRET); }
  catch { return res.status(401).json({ error: "Invalid or missing token" }); }

  const server = buildServer(user);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.get("/mcp", (req, res) => res.status(405).end()); // no streaming channel in stateless mode

app.listen(3001, () => console.log("HR MCP server on http://localhost:3001/mcp"));