import type { NextFunction, Request, Response } from 'express';
import type { Auth } from 'firebase-admin/auth';
import type { AuthUser } from '../types/domain.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function createAuthMiddleware(firebaseAuth: Auth | null) {
  return async function resolveOptionalUser(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (firebaseAuth) {
      const authHeader = req.header('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        try {
          const decoded = await firebaseAuth.verifyIdToken(token);
          req.user = {
            uid: decoded.uid,
            name: decoded.name || decoded.email || 'Verified User',
            email: decoded.email || `${decoded.uid}@firebase.local`,
            authMode: 'firebase',
          };
        } catch {
          // Invalid token leaves req.user undefined
        }
      }
      // Never accept x-demo-user-id spoofing when Firebase Auth is active
      next();
      return;
    }

    // Offline/judge demo switcher only allowed when Firebase Auth is unconfigured
    const demoId = req.header('x-demo-user-id')?.trim();
    if (demoId && /^[a-zA-Z0-9_-]{2,64}$/.test(demoId)) {
      req.user = {
        uid: demoId,
        name: req.header('x-demo-user-name')?.trim().slice(0, 80) || 'Demo User',
        email: req.header('x-demo-user-email')?.trim().slice(0, 120) || `${demoId}@demo.local`,
        authMode: 'demo',
      };
    }

    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Authentication required. Sign in with Google or select a Demo Judge profile.',
    });
    return;
  }
  next();
}
