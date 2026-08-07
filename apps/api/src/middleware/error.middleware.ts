import { NextFunction, Request, Response } from 'express';

export class ApiError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

// Central error handler — every route should throw ApiError (or let
// unexpected errors bubble here) so the response shape stays consistent
// with API_Design.docx §8.
export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: { code: err.code },
    });
  }

  console.error(err);
  return res.status(500).json({
    success: false,
    message: 'Internal server error.',
    error: { code: 'INTERNAL_ERROR' },
  });
}

export function notFoundMiddleware(_req: Request, res: Response) {
  res.status(404).json({
    success: false,
    message: 'Route not found.',
    error: { code: 'NOT_FOUND' },
  });
}
