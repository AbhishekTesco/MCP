const express = require("express");
const axios = require("axios");
const { spawn, exec } = require("child_process");
const path = require("path");
const fs = require("fs");

const app = express();
app.use(express.json());

// ===============================
// In-memory DB
// ===============================
let balance = 100;
let leaves = [];
let leaveCounter = 1001;

// ===============================
// MCP CALL FUNCTION
// ===============================
function callMCP(tool, args) {
  return new Promise((resolve) => {
    const pythonPath = "C:\\Users\\INE12378941\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe";

    const py = spawn(pythonPath, [
      path.join(__dirname, "main.py"),
      tool,
      JSON.stringify(args)
    ]);

    let data = "";

    py.stdout.on("data", chunk => data += chunk.toString());

    py.stderr.on("data", err => {
      console.error("MCP Error:", err.toString());
    });

    py.on("close", () => resolve(data.trim()));
  });
}

// ===============================
// TOOL NORMALIZATION
// ===============================
function normalizeTool(tool) {
  const toolMap = {
    // GET
    get_leave_balance: "get_leave",
    check_balance: "get_leave",
    leave_balance: "get_leave",

    // CREATE
    create_leave_request: "create_leave",
    add_leave: "create_leave",

    // UPDATE
    update_leave_hours: "update_leave",
    modify_leave: "update_leave",

    // DELETE
    cancel_leave: "delete_leave",
    cancel_leaves: "delete_leave",
    remove_leave: "delete_leave",

    // TEST
    generate_test_cases: "generate_tests",
    create_tests: "generate_tests",
    run_test_cases: "run_tests",
    execute_tests: "run_tests"
  };

  return toolMap[tool] || tool;
}

// ===============================
// ARGUMENT NORMALIZATION
// ===============================
function normalizeArgs(tool, args = {}) {

  if (tool === "create_leave") {
    return {
      employeeId: args.employeeId || args.employee_id || "EMP001",
      leaveType: args.leaveType || args.leave_type || "SICK",
      hours: args.hours || args.totalHours || 1
    };
  }

  if (tool === "get_leave") {
    return {
      employeeId: args.employeeId || args.employee_id || "EMP001"
    };
  }

  if (tool === "update_leave") {
    return {
      leaveId: args.leaveId || args.id,
      hours: args.hours || args.newHours
    };
  }

  if (tool === "delete_leave") {
    return {
      leaveId: args.leaveId || args.id
    };
  }

  if (tool === "generate_tests") {
    return {
      api: args.api || "create_leave"
    };
  }

  return args;
}

// ===============================
// PLAYWRIGHT TEST GENERATOR
// ===============================
function generateTests(api) {

  const tests = {
    create_leave: `
const { test, expect } = require('@playwright/test');

test('✅ Create Leave - Positive', async ({ request }) => {
  const res = await request.post('http://localhost:3000/api/leaves', {
    data: { employeeId: 'EMP001', leaveType: 'SICK', hours: 5 }
  });
  expect(res.status()).toBe(200);
});

test('❌ Create Leave - Negative', async ({ request }) => {
  const res = await request.post('http://localhost:3000/api/leaves', {
    data: { employeeId: 'EMP001' }
  });
  expect(res.status()).not.toBe(200);
});
`,

    get_leave: `
const { test, expect } = require('@playwright/test');

test('✅ Get Leave - Positive', async ({ request }) => {
  const res = await request.get('http://localhost:3000/api/leaves/EMP001');
  expect(res.status()).toBe(200);
});
`,

    update_leave: `
const { test, expect } = require('@playwright/test');

test('✅ Update Leave - Positive', async ({ request }) => {
  const res = await request.put('http://localhost:3000/api/leaves/LV1001', {
    data: { hours: 10 }
  });
  expect(res.status()).toBe(200);
});
`,

    delete_leave: `
const { test, expect } = require('@playwright/test');

test('✅ Delete Leave - Positive', async ({ request }) => {
  const res = await request.delete('http://localhost:3000/api/leaves/LV1001');
  expect(res.status()).toBe(200);
});
`
  };

  return tests[api] || "// No tests generated";
}

// ===============================
// FORMAT MCP RESPONSE
// ===============================
function formatResponse(tool, raw) {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return raw;

    const data = JSON.parse(match[0].replace(/'/g, '"'));

    if (tool === "get_leave") {
      return `${data.employeeId} has ${data.remainingLeaveHours} leave hours remaining.`;
    }

    if (tool === "create_leave") {
      return `Leave created successfully. Remaining balance is ${data.remainingBalance} hours.`;
    }

    if (tool === "update_leave") {
      return `Leave updated successfully. Remaining balance is ${data.remainingBalance} hours.`;
    }

    if (tool === "delete_leave") {
      return `Leave deleted successfully. Remaining balance is ${data.remainingLeaveHours} hours.`;
    }

    return raw;

  } catch {
    return raw;
  }
}

// ===============================
// LEAVE APIs
// ===============================
app.post("/api/leaves", (req, res) => {
  const leave = { id: "LV" + leaveCounter++, ...req.body };

  balance -= leave.hours;
  leaves.push(leave);

  res.json({ leaveId: leave.id, remainingBalance: balance });
});

app.get("/api/leaves/:empId", (req, res) => {
  res.json({
    employeeId: req.params.empId,
    remainingLeaveHours: balance,
    leaveRequests: leaves
  });
});

app.put("/api/leaves/:leaveId", (req, res) => {
  const leave = leaves.find(l => l.id === req.params.leaveId);

  if (!leave) return res.status(404).json({ message: "Leave not found" });

  balance += leave.hours;
  leave.hours = req.body.hours;
  balance -= req.body.hours;

  res.json({ message: "Updated", remainingBalance: balance });
});

app.delete("/api/leaves/:id", (req, res) => {
  const index = leaves.findIndex(l => l.id === req.params.id);

  if (index === -1) return res.status(404).json({ message: "Leave not found" });

  balance += leaves[index].hours;
  leaves.splice(index, 1);

  res.json({ message: "Deleted", remainingLeaveHours: balance });
});

// ===============================
// JSON EXTRACTOR  ✅ ADD HERE
// ===============================
function extractJSON(text) {
  // Strip markdown code blocks
  text = text.replace(/```json|```/g, "").trim();

  // Try direct parse
  try {
    return JSON.parse(text);
  } catch {}

  // Fallback: extract first JSON object
  const match = text.match(/\{[\s\S]*?\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {}
  }

  throw new Error("Could not parse JSON from model output: " + text);
}

// ===============================
// AI ROUTE
// ===============================
app.post("/ai", async (req, res) => {
  try {
    const userMessage = req.body.message;
    console.log("User:", userMessage);

    const response = await axios.post("http://localhost:11434/api/chat", {
      model: "mistral:7b",
      messages: [
         {
           role: "system",
           content: `You are a leave management assistant. You MUST respond ONLY with a valid JSON object. No explanation, no markdown, no extra text whatsoever.

     Available tools and required arguments:
     - get_leave: { "employeeId": string }
     - create_leave: { "employeeId": string, "leaveType": "SICK"|"ANNUAL"|"UNPAID", "hours": number }
     - update_leave: { "leaveId": string, "hours": number }
     - delete_leave: { "leaveId": string }

     Examples:
     User: "How many leaves does E001 have?"
     Response: {"tool":"get_leave","arguments":{"employeeId":"E001"}}

     User: "Book 8 hours of sick leave for E002"
     Response: {"tool":"create_leave","arguments":{"employeeId":"E002","leaveType":"SICK","hours":8}}

     User: "Update LV1001 to 20 hours"
     Response: {"tool":"update_leave","arguments":{"leaveId":"LV1001","hours":20}}

     User: "Delete leave LV1002"
     Response: {"tool":"delete_leave","arguments":{"leaveId":"LV1002"}}

     ONLY output raw JSON. No markdown. No explanation.`
         },
         { role: "user", content: message }
       ],
       stream: false
     });

    let output = response.data.message.content;
    console.log("LLM RAW:", output);

  // new code ✅
  const parsed = extractJSON(output);

    parsed.tool = normalizeTool(parsed.tool);
    const args = normalizeArgs(parsed.tool, parsed.arguments);

    console.log("Final Tool:", parsed.tool, args);

    // ===============================
    // GENERATE TESTS
    // ===============================
    if (parsed.tool === "generate_tests") {
      const code = generateTests(args.api);
      const file = path.join(__dirname, `tests/${args.api}.spec.js`);

      fs.mkdirSync(path.join(__dirname, "tests"), { recursive: true });
      fs.writeFileSync(file, code);

      return res.json({ reply: `Test cases created for ${args.api}` });
    }

    // ===============================
    // RUN TESTS
    // ===============================
    if (parsed.tool === "run_tests") {
      exec("npx playwright test", () => {
        res.json({
          reply: "Tests executed. Open playwright-report/report.html"
        });
      });
      return;
    }

    // ===============================
    // MCP CALL
    // ===============================
    const result = await callMCP(parsed.tool, args);
    const formatted = formatResponse(parsed.tool, result);

    res.json({ reply: formatted });

  } catch (err) {
    console.error("AI ERROR:", err.message);
    res.status(500).json({ error: "AI failed" });
  }
});

// ===============================
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});

// ===============================
app.listen(3000, () => {
  console.log("✅ Server running on http://localhost:3000");
});