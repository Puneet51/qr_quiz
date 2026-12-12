import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

const secretKey = process.env.JWT_SECRET_KEY!;
if (!secretKey) {
  throw new Error('JWT_SECRET_KEY is missing in .env.local');
}

const encodedKey = new TextEncoder().encode(secretKey);

const PLAYER_COOKIE_NAME = 'qr_quiz_player_session';
const ADMIN_COOKIE_NAME = 'qr_quiz_admin_session';

export interface PlayerSessionPayload {
  playerId: string;
  phoneNumber: string;
  fullName: string;
}

export async function createPlayerSession(payload: PlayerSessionPayload) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(encodedKey);

  const cookieStore = await cookies();
  cookieStore.set(PLAYER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function getPlayerSession(): Promise<PlayerSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PLAYER_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, encodedKey);
    return {
      playerId: payload.playerId as string,
      phoneNumber: payload.phoneNumber as string,
      fullName: payload.fullName as string,
    };
  } catch {
    return null;
  }
}

export async function clearPlayerSession() {
  const cookieStore = await cookies();
  cookieStore.delete(PLAYER_COOKIE_NAME);
}

export async function createAdminSession() {
  const token = await new SignJWT({ role: 'super_admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(encodedKey);

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 12, // 12 hours
  });
}

export async function verifyAdminSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;

  try {
    const { payload } = await jwtVerify(token, encodedKey);
    return payload.role === 'super_admin';
  } catch {
    return false;
  }
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
}