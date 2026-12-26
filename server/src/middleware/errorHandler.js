/**
 * Centralized error-handling middleware.
 * Must have 4 parameters so Express recognises it as an error handler.
 *
 * Handles:
 *  - SyntaxError thrown by express.json() for malformed JSON bodies
 *  - Mongoose ValidationError / CastError / MongoDB duplicate key (11000)
 *  - Generic errors forwarded via next(err)
 *
 * Never exposes a stack trace in production.
 */
const errorHandler = (err, req, res, next) => { // eslint-disable-line no-unused-vars
  const isDev = process.env.NODE_ENV === 'development';

  // express.json() throws SyntaxError on malformed JSON
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      status: 400,
      message: 'Malformed JSON — check your request body.',
    });
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed.';
    return res.status(400).json({
      success: false,
      status: 400,
      message: firstMsg,
    });
  }

  // Mongoose invalid ObjectId / type cast error
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      status: 400,
      message: `Invalid ${err.path || 'identifier'} format.`,
    });
  }

  // MongoDB unique index violation
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'resource';
    return res.status(409).json({
      success: false,
      status: 409,
      message: `A record with that ${field} already exists.`,
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal Server Error';

  return res.status(statusCode).json({
    success: false,
    status: statusCode,
    message,
    // Only expose the stack trace during local development
    ...(isDev && { stack: err.stack }),
  });
};

export default errorHandler;
