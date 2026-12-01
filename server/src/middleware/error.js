// Central error handler: controllers forward failures here with next(err).
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const body = { message: err.message || "Something went wrong" };
  if (err.code === "EMAIL_NOT_VERIFIED") body.code = err.code;
  res.status(statusCode).json(body);
}

module.exports = errorHandler;
