// Central error handler: controllers forward failures here with next(err).
// Errors we raised on purpose carry a statusCode and a safe message. Anything
// else (database errors, bugs) is logged and answered with a generic message,
// so internals never reach the client.
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode;
  let message = err.message;
  // body-parser errors carry a status already, but their text can echo the input.
  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
  } else if (!statusCode) {
    if (err.name === "CastError") {
      statusCode = 400;
      message = "Invalid value in the request";
    } else if (err.name === "ValidationError") {
      statusCode = 400;
      message = Object.values(err.errors || {}).map((e) => e.message).join(", ") || "Invalid data";
    } else if (err.code === 11000) {
      statusCode = 409;
      message = "That value is already in use";
    } else {
      console.error("Unhandled error:", err);
      statusCode = 500;
      message = "Something went wrong";
    }
  }
  const body = { message };
  if (err.code === "EMAIL_NOT_VERIFIED") body.code = err.code;
  res.status(statusCode).json(body);
}

module.exports = errorHandler;
