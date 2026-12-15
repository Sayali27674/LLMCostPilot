export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error);
  }

  const status = error.statusCode || 500;
  response.status(status).json({
    success: false,
    message: status === 500 ? "Internal server error" : error.message,
  });
}
