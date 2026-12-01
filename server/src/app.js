const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const instructorRoutes = require("./routes/instructorRoutes");
const quizRoutes = require("./routes/quizRoutes");
const adminRoutes = require("./routes/adminRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const assignmentRoutes = require("./routes/assignmentRoutes");
const errorHandler = require("./middleware/error");

// The "View" layer of this API: everything HTTP/JSON is assembled here.
const app = express();
app.use(cors());
// Profile pictures arrive as small resized data URLs, so allow a bit more than the 100kb default.
app.use(express.json({ limit: "300kb" }));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/instructors", instructorRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/assignments", assignmentRoutes);

app.use(errorHandler);

module.exports = app;
