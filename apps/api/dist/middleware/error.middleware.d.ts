import { NextFunction, Request, Response } from 'express';
export declare class ApiError extends Error {
    statusCode: number;
    code: string;
    constructor(statusCode: number, code: string, message: string);
}
export declare function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction): Response<any, Record<string, any>>;
export declare function notFoundMiddleware(_req: Request, res: Response): void;
