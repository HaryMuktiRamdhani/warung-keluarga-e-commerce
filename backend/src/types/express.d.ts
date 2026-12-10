export interface AuthContext {
  id: string;
  email: string | undefined;
  role: 'customer' | 'admin';
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
