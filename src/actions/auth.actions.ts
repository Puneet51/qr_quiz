'use server';

import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase/server';
import {
  createAdminSession,
  clearAdminSession,
  createPlayerSession,
  clearPlayerSession,
  PlayerSessionPayload,
} from '@/lib/auth/session';

function verifyPasswordHash(plainPassword: string, storedHash: string): boolean {
  const cleanStored = storedHash.trim();

  if (cleanStored.includes(':')) {
    const [salt, expectedHash] = cleanStored.split(':');
    const actualHash = crypto
      .createHash('sha256')
      .update(`${salt}:${plainPassword}`)
      .digest('hex');

    return (
      actualHash.length === expectedHash.length &&
      crypto.timingSafeEqual(Buffer.from(actualHash), Buffer.from(expectedHash))
    );
  }

  const actualHash = crypto
    .createHash('sha256')
    .update(plainPassword)
    .digest('hex');

  if (
    actualHash.length === cleanStored.length &&
    crypto.timingSafeEqual(Buffer.from(actualHash), Buffer.from(cleanStored))
  ) {
    return true;
  }

  return (
    plainPassword.length === cleanStored.length &&
    crypto.timingSafeEqual(Buffer.from(plainPassword), Buffer.from(cleanStored))
  );
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      return { success: false, error: 'Username and password are required.' };
    }

    // 1. Check optional .env.local credentials first
    const envUser = process.env.ADMIN_USERNAME?.trim();
    const envPass = process.env.ADMIN_PASSWORD;
    if (envUser && envPass && cleanUsername === envUser && password === envPass) {
      await createAdminSession();
      return { success: true };
    }

    // 2. Check Supabase admins table
    const { data: admin, error } = await supabaseAdmin
      .from('admins')
      .select('id, username, password_hash')
      .eq('username', cleanUsername)
      .maybeSingle();

    if (error) {
      console.error('Admin lookup error:', error.message);
      return { success: false, error: `Database error: ${error.message}` };
    }

    if (!admin) {
      return { success: false, error: 'Invalid admin username or password.' };
    }

    const isValid = verifyPasswordHash(password, admin.password_hash);
    if (!isValid) {
      return { success: false, error: 'Invalid admin username or password.' };
    }

    await createAdminSession();
    return { success: true };
  } catch (err) {
    console.error('loginAdmin exception:', err);
    return { success: false, error: 'Authentication failed on server.' };
  }
}

export async function logoutAdmin(): Promise<{ success: boolean }> {
  await clearAdminSession();
  return { success: true };
}

export async function registerOrLoginPlayer(
  fullName: string,
  phoneNumber: string
): Promise<{
  success: boolean;
  error?: string;
  player?: PlayerSessionPayload;
}> {
  try {
    const cleanName = fullName.trim();
    const digits = phoneNumber.replace(/\D/g, '');

    if (cleanName.length < 2) {
      return { success: false, error: 'Please enter a valid full name.' };
    }

    if (!/^[6-9]\d{9}$/.test(digits)) {
      return {
        success: false,
        error: 'Please enter a valid 10-digit mobile number.',
      };
    }

    const { data: existingPlayer } = await supabaseAdmin
      .from('players')
      .select('id, full_name, phone_number')
      .eq('phone_number', digits)
      .maybeSingle();

    let playerId: string;
    let savedName = cleanName;

    if (existingPlayer) {
      playerId = existingPlayer.id;
      if (existingPlayer.full_name !== cleanName) {
        await supabaseAdmin
          .from('players')
          .update({ full_name: cleanName })
          .eq('id', playerId);
      }
    } else {
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('players')
        .insert({
          full_name: cleanName,
          phone_number: digits,
        })
        .select('id, full_name, phone_number')
        .single();

      if (insertErr || !inserted) {
        return { success: false, error: 'Failed to register player profile.' };
      }
      playerId = inserted.id;
      savedName = inserted.full_name;
    }

    const payload: PlayerSessionPayload = {
      playerId,
      fullName: savedName,
      phoneNumber: digits,
    };

    await createPlayerSession(payload);
    return { success: true, player: payload };
  } catch {
    return { success: false, error: 'Unable to verify player details.' };
  }
}

export async function logoutPlayer(): Promise<{ success: boolean }> {
  await clearPlayerSession();
  return { success: true };
}