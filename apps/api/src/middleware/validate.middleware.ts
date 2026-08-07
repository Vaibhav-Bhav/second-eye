import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { ApiError } from './error.middleware';

// Wraps a Zod schema (from @secondeye/validation) as request-body validation.
export function validateBody(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new ApiError(422, 'VALIDATION_ERROR', result.error.errors.map(e => e.message).join(', ')));
    }
    req.body = result.data;
    next();
  };
}
