const express = require("express");
const path = require("path");

const leaveRoutes = require("./routes/leaveRoutes");
const aiController = require("./aiController"); // now in project root

const app = express();
app.use(express.json());

// API routes
app.use("/api/leaves", leaveRoutes);

// AI route
app.use("/ai", aiController);

// Serve index.html
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

app.listen(3000, () => console.log("✅ Server running on http://localhost:3000"));