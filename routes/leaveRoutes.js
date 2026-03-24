const express = require("express");
const router = express.Router();

// In-memory DB
let balance = 100;
let leaves = [];
let leaveCounter = 1001;

// POST /api/leaves
router.post("/", (req, res) => {
  const leave = { id: "LV" + leaveCounter++, ...req.body };
  balance -= leave.hours;
  leaves.push(leave);
  res.json({ leaveId: leave.id, remainingBalance: balance });
});

// GET /api/leaves/:empId
router.get("/:empId", (req, res) => {
  res.json({
    employeeId: req.params.empId,
    remainingLeaveHours: balance,
    leaveRequests: leaves
  });
});

// PUT /api/leaves/:leaveId
router.put("/:leaveId", (req, res) => {
  const leave = leaves.find(l => l.id === req.params.leaveId);
  if (!leave) return res.status(404).json({ message: "Leave not found" });

  balance += leave.hours;
  leave.hours = req.body.hours;
  balance -= req.body.hours;

  res.json({ message: "Updated", remainingBalance: balance });
});

// DELETE /api/leaves/:id
router.delete("/:id", (req, res) => {
  const index = leaves.findIndex(l => l.id === req.params.id);
  if (index === -1) return res.status(404).json({ message: "Leave not found" });

  balance += leaves[index].hours;
  leaves.splice(index, 1);

  res.json({ message: "Deleted", remainingLeaveHours: balance });
});



module.exports = router;