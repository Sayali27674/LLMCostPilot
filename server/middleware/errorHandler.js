export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error);
  }

  const status = error.statusCode || error.status || 500;
  response.status(status).json({
    success: false,
    message: status === 413
      ? "Request body is too large."
      : status === 400
        ? "Invalid request body."
      : status >= 500
        ? "Internal server error"
        : "Request could not be processed.",
  });
}
