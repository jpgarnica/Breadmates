export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Wrap an async route so thrown errors reach the error handler.
export const route = (fn) => (req, res, next) => fn(req, res, next).catch(next)
