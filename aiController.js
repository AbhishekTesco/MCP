// aiController.js
const express = require("express");
const router = express.Router();
const { spawn } = require("child_process");
const path = require("path");
const axios = require("axios");
const fs = require("fs");

// ===============================
// MCP CALL FUNCTION
// ===============================
function callMCP(tool, args) {
  return new Promise((resolve, reject) => {
    const pythonPath = "C:\\Users\\INE12378941\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe";
    const pyFile = path.join(__dirname, "main.py");

    const py = spawn(pythonPath, [pyFile, tool, JSON.stringify(args)]);
    let data = "";

    py.stdout.on("data", chunk => data += chunk.toString());
    py.stderr.on("data", err => console.error("MCP ERROR:", err.toString()));
    py.on("close", code => {
      if (code !== 0) return reject(`Python exited with code ${code}`);
      resolve(data.trim());
    });
  });
}

// ===============================
// TOOL & ARG NORMALIZATION
// ===============================
function normalizeTool(tool) {
  const map = {
    // leave operations
    get_leave_balance:        "get_leave",
    create_leave_request:     "create_leave",
    update_leave_hours:       "update_leave",
    cancel_leave:             "delete_leave",
    // BDD aliases
    generate_bdd:             "generate_bdd_tests",
    generate_cucumber:        "generate_bdd_tests",
    generate_bdd_test:        "generate_bdd_tests",
    generate_bdd_test_cases:  "generate_bdd_tests",
    generate_test_cases:      "generate_bdd_tests",
    generate_tests:           "generate_bdd_tests",
    // Playwright aliases
    generate_playwright:      "generate_playwright_tests",
    generate_playwright_test: "generate_playwright_tests",
    write_playwright_tests:   "generate_playwright_tests",
    playwright_tests:         "generate_playwright_tests",
  };
  return map[tool] || tool;
}

function normalizeArgs(tool, args = {}) {
  if (tool === "create_leave") {
    return {
      employeeId: args.employeeId || "EMP001",
      leaveType: args.leaveType || "SICK",
      hours: args.hours || 1
    };
  }
  if (tool === "get_leave") {
    return { employeeId: args.employeeId || "EMP001" };
  }
  if (tool === "update_leave") {
    if (!args.leaveId && !args.id) throw new Error("leaveId is required for update_leave");
    return { leaveId: args.leaveId || args.id, hours: args.hours || args.newHours || 1 };
  }
  if (tool === "delete_leave") {
    if (!args.leaveId && !args.id) throw new Error("leaveId is required for delete_leave");
    return { leaveId: args.leaveId || args.id };
  }
  if (tool === "generate_bdd_tests" || tool === "generate_playwright_tests") {
    return { api: args.api || "all" };
  }
  return args;
}

// ===============================
// JSON EXTRACTOR
// ===============================
function extractJSON(text) {
  text = text.replace(/```json|```/g, "").trim();
  try { return JSON.parse(text); } catch {}
  const match = text.match(/\{[\s\S]*?\}/);
  if (match) { try { return JSON.parse(match[0]); } catch {} }
  throw new Error("Could not parse JSON from model output: " + text);
}

// ===============================
// SHARED API DOCS
// ===============================
const API_DOCS = {
  get_leave:      { method: "GET",    endpoint: "/api/leaves/:employeeId", description: "Fetch leave balance for an employee",    params: { employeeId: "string" } },
  create_leave:   { method: "POST",   endpoint: "/api/leaves",             description: "Create a new leave request",             body:   { employeeId: "string", leaveType: "SICK|ANNUAL|UNPAID", hours: "number" } },
  update_leave:   { method: "PUT",    endpoint: "/api/leaves/:leaveId",    description: "Update existing leave request",          body:   { leaveId: "string", hours: "number" } },
  delete_leave:   { method: "DELETE", endpoint: "/api/leaves/:leaveId",    description: "Delete a leave request",                 params: { leaveId: "string" } }
};

// ===============================
// BDD GENERATOR → tests/bdd/
// ===============================
async function generateBDDTests(api) {
  const selectedApis = api === "all" ? Object.entries(API_DOCS) : [[api, API_DOCS[api]]];

  const testDir = path.join(__dirname, "tests", "bdd");
  if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });

  const savedFiles = [];

  for (const [apiName, apiInfo] of selectedApis) {
    const prompt = `Generate BDD Cucumber-style .feature file test cases for this REST API.
Generate at least 3 Scenarios: happy path, validation error, not found/edge case.
Use Given/When/Then format strictly.
Output ONLY the raw .feature file content. No explanation. No markdown.

API:
${JSON.stringify({ [apiName]: apiInfo }, null, 2)}`;

    const response = await axios.post("http://localhost:11434/api/chat", {
      model: "mistral:7b",
      messages: [
        { role: "system", content: "You are a QA engineer. Output only Cucumber BDD .feature file content. No markdown, no explanation." },
        { role: "user", content: prompt }
      ],
      stream: false
    });

    const content = response.data.message?.content || "";
    const filePath = path.join(testDir, `${apiName}.feature`);
    fs.writeFileSync(filePath, content, "utf8");
    savedFiles.push(`tests/bdd/${apiName}.feature`);
  }

  return `✅ BDD feature files saved:\n${savedFiles.join("\n")}`;
}

// ===============================
// PLAYWRIGHT GENERATOR → tests/playwright/
// ===============================
async function generatePlaywrightTests(api) {
  const selectedApis = api === "all" ? Object.entries(API_DOCS) : [[api, API_DOCS[api]]];

  const testDir = path.join(__dirname, "tests", "playwright");
  if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });

  const savedFiles = [];

  for (const [apiName, apiInfo] of selectedApis) {
    const prompt = `Generate Playwright API test cases using @playwright/test for this REST API endpoint.
Use test.describe and test blocks.
Include: happy path, missing fields, invalid data, not found (404) scenarios.
Use request fixture for HTTP calls (request.get, request.post, request.put, request.delete).
BASE_URL = 'http://localhost:3000/api/leaves'
Output ONLY raw JavaScript code. No explanation. No markdown.

API:
${JSON.stringify({ [apiName]: apiInfo }, null, 2)}`;

    const response = await axios.post("http://localhost:11434/api/chat", {
      model: "mistral:7b",
      messages: [
        { role: "system", content: "You are a QA engineer. Output only raw Playwright JavaScript test code using @playwright/test. No markdown, no explanation." },
        { role: "user", content: prompt }
      ],
      stream: false
    });

    const content = response.data.message?.content || "";
    const filePath = path.join(testDir, `${apiName}.spec.js`);
    fs.writeFileSync(filePath, content, "utf8");
    savedFiles.push(`tests/playwright/${apiName}.spec.js`);
  }

  return `✅ Playwright test files saved:\n${savedFiles.join("\n")}`;
}

// ===============================
// AI ROUTE
// ===============================
router.post("/", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.json({ reply: "No message provided" });

    // Step 1: Ask Mistral to identify the tool
    const response = await axios.post("http://localhost:11434/api/chat", {
      model: "mistral:7b",
      messages: [
        {
          role: "system",
          content: `You are a leave management assistant. Respond ONLY with a valid JSON object. No explanation, no markdown, no extra text.

Available tools and required arguments:
- get_leave: { "employeeId": string }
- create_leave: { "employeeId": string, "leaveType": "SICK"|"ANNUAL"|"UNPAID", "hours": number }
- update_leave: { "leaveId": string, "hours": number }
- delete_leave: { "leaveId": string }
- generate_bdd_tests: { "api": "get_leave"|"create_leave"|"update_leave"|"delete_leave"|"all" }
- generate_playwright_tests: { "api": "get_leave"|"create_leave"|"update_leave"|"delete_leave"|"all" }

Examples:
User: "How many leaves does E001 have?"
Response: {"tool":"get_leave","arguments":{"employeeId":"E001"}}

User: "Book 8 hours of sick leave for E002"
Response: {"tool":"create_leave","arguments":{"employeeId":"E002","leaveType":"SICK","hours":8}}

User: "Update LV1001 to 20 hours"
Response: {"tool":"update_leave","arguments":{"leaveId":"LV1001","hours":20}}

User: "Delete leave LV1002"
Response: {"tool":"delete_leave","arguments":{"leaveId":"LV1002"}}

User: "Generate BDD test cases for create_leave"
Response: {"tool":"generate_bdd_tests","arguments":{"api":"create_leave"}}

User: "Generate cucumber tests for all APIs"
Response: {"tool":"generate_bdd_tests","arguments":{"api":"all"}}

User: "Write Playwright tests for delete_leave"
Response: {"tool":"generate_playwright_tests","arguments":{"api":"delete_leave"}}

User: "Generate Playwright test cases for all APIs"
Response: {"tool":"generate_playwright_tests","arguments":{"api":"all"}}

User: "Write test cases for create_leave"
Response: {"tool":"generate_playwright_tests","arguments":{"api":"create_leave"}}

ONLY output raw JSON. No markdown. No explanation.`
        },
        { role: "user", content: message }
      ],
      stream: false
    });

    let output = response.data.message?.content || response.data.message;
    if (!output) return res.json({ reply: "No AI output received" });

    // Step 2: Parse tool + args
    const parsed = extractJSON(output);
    parsed.tool = normalizeTool(parsed.tool);
    const args = normalizeArgs(parsed.tool, parsed.arguments);

    // Step 3: BDD generation
    if (parsed.tool === "generate_bdd_tests") {
      const result = await generateBDDTests(args.api);
      return res.json({ reply: result });
    }

    // Step 4: Playwright generation
    if (parsed.tool === "generate_playwright_tests") {
      const result = await generatePlaywrightTests(args.api);
      return res.json({ reply: result });
    }

    // Step 5: Leave operations via MCP
    const result = await callMCP(parsed.tool, args);
    res.json({ reply: result });

  } catch (err) {
    console.error("AI ERROR:", err.message);
    res.status(500).json({ error: "AI failed", details: err.message });
  }
});

module.exports = router;