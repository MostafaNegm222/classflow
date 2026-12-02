const jwt = require("jsonwebtoken");
const User = require("../models/User");

// protect: requires a valid "Authorization: Bearer <token>" header.
async function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: "Not logged in" });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ message: "User no longer exists" });
    // Tokens issued before the last password reset carry an older version.
    if ((payload.tv || 0) !== (user.tokenVersion || 0)) {
      return res.status(401).json({ message: "Session expired, please log in again" });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

// requireRole("instructor"): only let the listed roles through.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission" });
    }
    next();
  };
}

module.exports = { protect, requireRole };
