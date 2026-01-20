import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from './auth';
import type { JWTPayload } from './types';

export interface AuthRequest extends Request {
	user?: JWTPayload;
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
	const token = req.cookies.auth_token;

	if (!token) {
		return res.status(401).json({ error: 'Authentication required' });
	}

	const payload = verifyToken(token);
	if (!payload) {
		return res.status(401).json({ error: 'Invalid or expired token' });
	}

	req.user = payload;
	next();
}
