export const SESSION_COOKIE_NAME = 'cabelleros_session';
export const SESSION_SECRET_FALLBACK = 'dev-secret-change-me';

export type SessionData = {
  userId: string;
  shopId: string;
  role: 'admin' | 'barber';
  name: string;
};
