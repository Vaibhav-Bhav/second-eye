import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_key_12345';

export interface JwtUserPayload {
  id: string;
  email: string;
  role: string;
  branchId?: string | null;
}

export function generateToken(payload: JwtUserPayload, expiresIn: string | number = '7d'): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: expiresIn as any });
}

export function verifyToken(token: string): JwtUserPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtUserPayload;
    if (decoded && decoded.id) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}
