import { NextFunction, Request, Response } from 'express';
export interface AuthedUser {
    id: string;
    role: 'Owner' | 'Branch Manager' | 'Customer';
    branchId: string | null;
}
declare global {
    namespace Express {
        interface Request {
            user?: AuthedUser;
        }
    }
}
export declare function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void>;
export declare function requireRole(...roles: AuthedUser['role'][]): (req: Request, _res: Response, next: NextFunction) => void;
export declare function requireOwnBranch(getBranchId: (req: Request) => string | undefined): (req: Request, _res: Response, next: NextFunction) => void;
