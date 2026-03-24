#from mcp.server.fastmcp import FastMCP
from fastmcp import FastMCP
import httpx
import sys
import json
import os

# Create MCP server
mcp = FastMCP("API")

BASE_URL = "http://localhost:3000/api/leaves"


# ===============================
# Tool: Create a new leave request (POST)
# ===============================
@mcp.tool()
def create_leave(employeeId: str, leaveType: str, hours: int) -> str:
    """
    Create a new leave request for an employee.
    - employeeId: Employee ID (e.g., 'EMP001')
    - leaveType: Type of leave (e.g., 'SICK', 'ANNUAL', 'UNPAID')
    - hours: Number of leave hours (e.g., 120)
    """
    try:
        response = httpx.post(
            BASE_URL,
            json={"employeeId": employeeId, "leaveType": leaveType, "hours": hours},
            headers={"content-type": "application/json"},
            timeout=10,
        )
        if response.status_code in (200, 201):
            return f"Leave created successfully:\n{response.json()}"
        else:
            return f"Failed to create leave. Status: {response.status_code}\n{response.text}"
    except Exception as e:
        return f"Error creating leave: {str(e)}"


# ===============================
# Tool: Get leave details for an employee (GET)
# ===============================
@mcp.tool()
def get_leave(employeeId: str) -> str:
    """
    Fetch leave details for a specific employee.
    - employeeId: Employee ID (e.g., 'EMP001')
    """
    try:
        response = httpx.get(f"{BASE_URL}/{employeeId}", timeout=10)
        if response.status_code == 200:
            return f"Leave details for {employeeId}:\n{response.json()}"
        elif response.status_code == 404:
            return f"No leave records found for employee: {employeeId}"
        else:
            return f"Failed to fetch leave. Status: {response.status_code}\n{response.text}"
    except Exception as e:
        return f"Error fetching leave: {str(e)}"


# ===============================
# Tool: Update a leave request (PUT)
# ===============================
@mcp.tool()
def update_leave(leaveId: str, hours: int) -> str:
    """
    Update an existing leave request by leave ID.
    - leaveId: Leave record ID (e.g., 'LV1001')
    - hours: Updated number of leave hours (e.g., 110)
    """
    try:
        response = httpx.put(
            f"{BASE_URL}/{leaveId}",
            json={"hours": hours},
            headers={"content-type": "application/json"},
            timeout=10,
        )
        if response.status_code == 200:
            return f"Leave {leaveId} updated successfully:\n{response.json()}"
        elif response.status_code == 404:
            return f"Leave record not found: {leaveId}"
        else:
            return f"Failed to update leave. Status: {response.status_code}\n{response.text}"
    except Exception as e:
        return f"Error updating leave: {str(e)}"


# ===============================
# Tool: Delete a leave request (DELETE)
# ===============================
@mcp.tool()
def delete_leave(leaveId: str) -> str:
    """
    Delete a leave request by leave ID.
    - leaveId: Leave record ID (e.g., 'LV1001')
    """
    try:
        response = httpx.delete(f"{BASE_URL}/{leaveId}", timeout=10)
        if response.status_code in (200, 204):
            return f"Leave {leaveId} deleted successfully."
        elif response.status_code == 404:
            return f"Leave record not found: {leaveId}"
        else:
            return f"Failed to delete leave. Status: {response.status_code}\n{response.text}"
    except Exception as e:
        return f"Error deleting leave: {str(e)}"


# ===============================
# SHARED API METADATA
# ===============================

API_DOCS = {
    "create_leave": {
        "method": "POST",
        "endpoint": "/api/leaves",
        "description": "Create a new leave request for an employee",
        "body": {"employeeId": "string", "leaveType": "SICK|ANNUAL|UNPAID", "hours": "number"}
    },
    "get_leave": {
        "method": "GET",
        "endpoint": "/api/leaves/:employeeId",
        "description": "Fetch leave balance and requests for an employee",
        "params": {"employeeId": "string"}
    },
    "update_leave": {
        "method": "PUT",
        "endpoint": "/api/leaves/:leaveId",
        "description": "Update hours of an existing leave request",
        "body": {"leaveId": "string", "hours": "number"}
    },
    "delete_leave": {
        "method": "DELETE",
        "endpoint": "/api/leaves/:leaveId",
        "description": "Delete a leave request by leave ID",
        "params": {"leaveId": "string"}
    }
}


# ===============================
# BDD HELPERS
# ===============================

def build_bdd_feature(api_name: str, api_info: dict) -> str:
    """Build a BDD Cucumber .feature block for a given API."""
    scenarios = {
        "create_leave": """
  Scenario: Successfully create a sick leave request
    Given the employee "E001" exists in the system
    When I send a POST request to "/api/leaves" with body:
      | employeeId | E001 |
      | leaveType  | SICK |
      | hours      | 8    |
    Then the response status should be 200
    And the response should contain a "leaveId"
    And the remaining balance should decrease by 8

  Scenario: Fail to create leave with missing employeeId
    When I send a POST request to "/api/leaves" with body:
      | leaveType | SICK |
      | hours     | 8    |
    Then the response status should be 400
    And the response should contain "employeeId is required"

  Scenario: Fail to create leave with invalid leaveType
    Given the employee "E001" exists in the system
    When I send a POST request to "/api/leaves" with body:
      | employeeId | E001    |
      | leaveType  | INVALID |
      | hours      | 8       |
    Then the response status should be 400
    And the response should contain "Invalid leaveType"

  Scenario: Fail to create leave exceeding available balance
    Given employee "E001" has only 5 hours remaining
    When I send a POST request to "/api/leaves" with hours 10
    Then the response status should be 422
    And the response should contain "Insufficient leave balance"
""",
        "get_leave": """
  Scenario: Successfully fetch leave balance for an employee
    Given the employee "E001" exists in the system
    When I send a GET request to "/api/leaves/E001"
    Then the response status should be 200
    And the response should contain "remainingLeaveHours"
    And the response should contain "leaveRequests"

  Scenario: Fetch leave for a non-existent employee
    When I send a GET request to "/api/leaves/E999"
    Then the response status should be 404
    And the response should contain "No leave records found"

  Scenario: Fetch leave with missing employeeId
    When I send a GET request to "/api/leaves/"
    Then the response status should be 400
    And the response should contain "employeeId is required"
""",
        "update_leave": """
  Scenario: Successfully update leave hours
    Given leave "LV1001" exists with 10 hours
    When I send a PUT request to "/api/leaves/LV1001" with body:
      | hours | 20 |
    Then the response status should be 200
    And the response should contain "Updated"
    And the remaining balance should reflect the change

  Scenario: Fail to update a non-existent leave record
    When I send a PUT request to "/api/leaves/LV9999" with body:
      | hours | 20 |
    Then the response status should be 404
    And the response should contain "Leave record not found"

  Scenario: Fail to update leave with invalid hours value
    Given leave "LV1001" exists
    When I send a PUT request to "/api/leaves/LV1001" with body:
      | hours | -5 |
    Then the response status should be 400
    And the response should contain "Invalid hours value"
""",
        "delete_leave": """
  Scenario: Successfully delete an existing leave request
    Given leave "LV1001" exists in the system
    When I send a DELETE request to "/api/leaves/LV1001"
    Then the response status should be 200
    And the response should contain "deleted successfully"
    And the employee balance should be restored

  Scenario: Fail to delete a non-existent leave record
    When I send a DELETE request to "/api/leaves/LV9999"
    Then the response status should be 404
    And the response should contain "Leave record not found"

  Scenario: Fail to delete leave with missing leaveId
    When I send a DELETE request to "/api/leaves/"
    Then the response status should be 400
    And the response should contain "leaveId is required"
"""
    }

    return f"""Feature: {api_name.replace("_", " ").title()} - {api_info['method']} {api_info['endpoint']}
  As an HR system user
  I want to {api_info['description'].lower()}
  So that employee leave records are managed accurately
{scenarios.get(api_name, "  # No scenarios defined for this API")}"""


# ===============================
# PLAYWRIGHT HELPERS
# ===============================

def build_playwright_test(api_name: str, api_info: dict) -> str:
    """Build a Playwright API test file for a given API."""
    tests = {
        "create_leave": """const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000/api/leaves';

test.describe('POST /api/leaves - Create Leave', () => {

  test('should create a sick leave request successfully', async ({ request }) => {
    const response = await request.post(BASE_URL, {
      data: { employeeId: 'E001', leaveType: 'SICK', hours: 8 }
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('leaveId');
    expect(body).toHaveProperty('remainingBalance');
  });

  test('should fail when employeeId is missing', async ({ request }) => {
    const response = await request.post(BASE_URL, {
      data: { leaveType: 'SICK', hours: 8 }
    });
    expect(response.status()).toBe(400);
  });

  test('should fail with invalid leaveType', async ({ request }) => {
    const response = await request.post(BASE_URL, {
      data: { employeeId: 'E001', leaveType: 'INVALID', hours: 8 }
    });
    expect(response.status()).toBe(400);
  });

  test('should fail when hours exceed remaining balance', async ({ request }) => {
    const response = await request.post(BASE_URL, {
      data: { employeeId: 'E001', leaveType: 'SICK', hours: 99999 }
    });
    expect([400, 422]).toContain(response.status());
  });

});
""",
        "get_leave": """const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000/api/leaves';

test.describe('GET /api/leaves/:employeeId - Get Leave', () => {

  test('should fetch leave balance for a valid employee', async ({ request }) => {
    const response = await request.get(`${BASE_URL}/E001`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('remainingLeaveHours');
    expect(body).toHaveProperty('leaveRequests');
  });

  test('should return 404 for non-existent employee', async ({ request }) => {
    const response = await request.get(`${BASE_URL}/E999`);
    expect(response.status()).toBe(404);
  });

  test('should return error for missing employeeId', async ({ request }) => {
    const response = await request.get(`${BASE_URL}/`);
    expect([400, 404]).toContain(response.status());
  });

});
""",
        "update_leave": """const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000/api/leaves';

test.describe('PUT /api/leaves/:leaveId - Update Leave', () => {

  test('should update leave hours successfully', async ({ request }) => {
    const create = await request.post(BASE_URL, {
      data: { employeeId: 'E001', leaveType: 'SICK', hours: 10 }
    });
    const { leaveId } = await create.json();

    const response = await request.put(`${BASE_URL}/${leaveId}`, {
      data: { hours: 20 }
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(JSON.stringify(body)).toContain('Updated');
  });

  test('should return 404 for non-existent leaveId', async ({ request }) => {
    const response = await request.put(`${BASE_URL}/LV9999`, {
      data: { hours: 20 }
    });
    expect(response.status()).toBe(404);
  });

  test('should fail with invalid hours value', async ({ request }) => {
    const response = await request.put(`${BASE_URL}/LV1001`, {
      data: { hours: -5 }
    });
    expect([400, 422]).toContain(response.status());
  });

});
""",
        "delete_leave": """const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000/api/leaves';

test.describe('DELETE /api/leaves/:leaveId - Delete Leave', () => {

  test('should delete an existing leave request', async ({ request }) => {
    const create = await request.post(BASE_URL, {
      data: { employeeId: 'E001', leaveType: 'SICK', hours: 10 }
    });
    const { leaveId } = await create.json();

    const response = await request.delete(`${BASE_URL}/${leaveId}`);
    expect([200, 204]).toContain(response.status());
  });

  test('should return 404 for non-existent leaveId', async ({ request }) => {
    const response = await request.delete(`${BASE_URL}/LV9999`);
    expect(response.status()).toBe(404);
  });

  test('should fail when leaveId is missing', async ({ request }) => {
    const response = await request.delete(`${BASE_URL}/`);
    expect([400, 404]).toContain(response.status());
  });

});
"""
    }

    return tests.get(api_name, f"// No Playwright tests defined for: {api_name}\n")


# ===============================
# Tool: Generate BDD Cucumber tests → saves to tests/bdd/
# ===============================
@mcp.tool()
def generate_bdd_tests(api: str = "all") -> str:
    """
    Generate BDD Cucumber-style .feature test cases and save to tests/bdd/ folder.
    - api: 'create_leave', 'get_leave', 'update_leave', 'delete_leave', or 'all'
    """
    try:
        if api == "all":
            selected = list(API_DOCS.items())
        elif api in API_DOCS:
            selected = [(api, API_DOCS[api])]
        else:
            return f"Unknown API: '{api}'. Valid options: {', '.join(API_DOCS.keys())}, all"

        test_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tests", "bdd")
        os.makedirs(test_dir, exist_ok=True)

        saved_files = []
        for api_name, api_info in selected:
            content = build_bdd_feature(api_name, api_info)
            file_path = os.path.join(test_dir, f"{api_name}.feature")
            with open(file_path, "w") as f:
                f.write(content)
            saved_files.append(f"tests/bdd/{api_name}.feature")

        return "✅ BDD feature files saved:\n" + "\n".join(saved_files)

    except Exception as e:
        return f"Error generating BDD tests: {str(e)}"


# ===============================
# Tool: Generate Playwright tests → saves to tests/playwright/
# ===============================
@mcp.tool()
def generate_playwright_tests(api: str = "all") -> str:
    """
    Generate Playwright API test files and save to tests/playwright/ folder.
    - api: 'create_leave', 'get_leave', 'update_leave', 'delete_leave', or 'all'
    """
    try:
        if api == "all":
            selected = list(API_DOCS.items())
        elif api in API_DOCS:
            selected = [(api, API_DOCS[api])]
        else:
            return f"Unknown API: '{api}'. Valid options: {', '.join(API_DOCS.keys())}, all"

        test_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tests", "playwright")
        os.makedirs(test_dir, exist_ok=True)

        saved_files = []
        for api_name, api_info in selected:
            content = build_playwright_test(api_name, api_info)
            file_path = os.path.join(test_dir, f"{api_name}.spec.js")
            with open(file_path, "w") as f:
                f.write(content)
            saved_files.append(f"tests/playwright/{api_name}.spec.js")

        return "✅ Playwright test files saved:\n" + "\n".join(saved_files)

    except Exception as e:
        return f"Error generating Playwright tests: {str(e)}"


# ===============================
# CLI Entry Point
# ===============================
if __name__ == "__main__":
    if len(sys.argv) > 1:
        tool_name = sys.argv[1]
        args = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}

        if tool_name == "create_leave":
            print(create_leave(**args))
        elif tool_name == "get_leave":
            print(get_leave(**args))
        elif tool_name == "update_leave":
            print(update_leave(**args))
        elif tool_name == "delete_leave":
            print(delete_leave(**args))
        elif tool_name == "generate_bdd_tests":
            print(generate_bdd_tests(**args))
        elif tool_name == "generate_playwright_tests":
            print(generate_playwright_tests(**args))
        else:
            print(json.dumps({"error": f"Unknown tool: {tool_name}"}))
    else:
        mcp.run()