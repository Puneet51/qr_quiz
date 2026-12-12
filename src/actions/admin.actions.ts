'use server';

import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/server';
import { verifyAdminSession } from '@/lib/auth/session';
import {
  Quiz,
  DifficultyLevel,
  QuestionPoolStats,
  WinnerRecord,
} from '@/types/quiz';

async function requireAdmin() {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    throw new Error('Unauthorized admin access.');
  }
}

// ============================================================================
// CACHED DATA FETCHERS (15s TTL + Instant Invalidation on Mutations)
// ============================================================================

const fetchCachedQuizzes = unstable_cache(
  async (): Promise<Quiz[]> => {
    const { data, error } = await supabaseAdmin
      .from('quizzes')
      .select(
        'id, title, description, price_inr, prize_amount, duration_seconds, total_questions, is_active, created_at'
      )
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data as Quiz[];
  },
  ['admin-quizzes'],
  { revalidate: 15, tags: ['admin-quizzes'] }
);

const fetchCachedQuestionPoolStats = unstable_cache(
  async (): Promise<QuestionPoolStats> => {
    // Run all 4 pool queries in parallel instead of sequentially
    const [easyTotalRes, easyUsedRes, hardTotalRes, hardUsedRes] =
      await Promise.all([
        supabaseAdmin
          .from('questions_bank')
          .select('id', { count: 'exact', head: true })
          .eq('difficulty', 'easy'),
        supabaseAdmin
          .from('attempt_answers')
          .select('question_id, questions_bank!inner(difficulty)')
          .eq('questions_bank.difficulty', 'easy')
          .limit(500),
        supabaseAdmin
          .from('questions_bank')
          .select('id', { count: 'exact', head: true })
          .eq('difficulty', 'hard'),
        supabaseAdmin
          .from('questions_bank')
          .select('id', { count: 'exact', head: true })
          .eq('difficulty', 'hard')
          .eq('is_used', true),
      ]);

    const eTotal = easyTotalRes.count || 0;
    const uniqueEasyUsed = new Set(
      (easyUsedRes.data || []).map((r) => r.question_id)
    ).size;
    const hTotal = hardTotalRes.count || 0;
    const hUsed = hardUsedRes.count || 0;

    return {
      easy_total: eTotal,
      easy_used: uniqueEasyUsed,
      easy_available: eTotal,
      hard_total: hTotal,
      hard_used: hUsed,
      hard_available: Math.max(0, hTotal - hUsed),
    };
  },
  ['admin-pool-stats'],
  { revalidate: 15, tags: ['admin-pool-stats'] }
);

const fetchCachedWinners = unstable_cache(
  async (): Promise<WinnerRecord[]> => {
    const { data, error } = await supabaseAdmin
      .from('quiz_attempts')
      .select(
        `
        id,
        player_name,
        phone_number,
        rank,
        prize_amount,
        started_at,
        completed_at,
        quizzes (
          title
        )
      `
      )
      .eq('status', 'won')
      .order('completed_at', { ascending: false })
      .limit(100);

    if (error || !data) return [];

    return data.map((row) => {
      const quizRel = Array.isArray(row.quizzes)
        ? row.quizzes[0]
        : row.quizzes;
      const startMs = new Date(row.started_at).getTime();
      const endMs = row.completed_at
        ? new Date(row.completed_at).getTime()
        : startMs;
      const timeTakenSeconds = Math.max(
        1,
        Math.round((endMs - startMs) / 1000)
      );

      return {
        id: row.id,
        player_name: row.player_name,
        phone_number: row.phone_number,
        quiz_title: quizRel?.title || 'Quiz',
        rank: row.rank,
        prize_amount: row.prize_amount,
        completed_at: row.completed_at || row.started_at,
        time_taken_seconds: timeTakenSeconds,
      };
    });
  },
  ['admin-winners'],
  { revalidate: 15, tags: ['admin-winners'] }
);

const fetchCachedTodayPlayedCount = unstable_cache(
  async (): Promise<number> => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { count } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .gte('started_at', startOfDay.toISOString());

    return count || 0;
  },
  ['admin-today-count'],
  { revalidate: 15, tags: ['admin-today-count'] }
);

// ============================================================================
// 1. QUIZ MANAGEMENT (CREATE, READ, UPDATE, DELETE)
// ============================================================================

export async function getAdminQuizzes(): Promise<Quiz[]> {
  await requireAdmin();
  return fetchCachedQuizzes();
}

export async function createQuiz(input: {
  title: string;
  description: string;
  price_inr: number;
  duration_seconds: number;
  total_questions: number;
  prize_amount: number;
}): Promise<{ success: boolean; error?: string; quiz?: Quiz }> {
  try {
    await requireAdmin();

    if (!input.title.trim()) {
      return { success: false, error: 'Quiz title is required.' };
    }
    if (input.total_questions < 2 || input.total_questions % 2 !== 0) {
      return {
        success: false,
        error:
          'Total questions must be an even number (e.g., 10 = 5 Easy + 5 Hard).',
      };
    }

    const { data, error } = await supabaseAdmin
      .from('quizzes')
      .insert({
        title: input.title.trim(),
        description: input.description.trim() || null,
        price_inr: Number(input.price_inr),
        duration_seconds: Number(input.duration_seconds),
        total_questions: Number(input.total_questions),
        prize_amount: Number(input.prize_amount || 0),
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { success: false, error: 'Failed to create quiz.' };
    }

    revalidateTag('admin-quizzes', 'max');
    revalidatePath('/admin/quizzes');
    revalidatePath('/admin');
    return { success: true, quiz: data as Quiz };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function updateQuiz(
  quizId: string,
  input: {
    title: string;
    description: string;
    price_inr: number;
    duration_seconds: number;
    total_questions: number;
    prize_amount: number;
    is_active: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();

    if (input.total_questions < 2 || input.total_questions % 2 !== 0) {
      return {
        success: false,
        error:
          'Total questions must be an even number (e.g., 10 = 5 Easy + 5 Hard).',
      };
    }

    const { error } = await supabaseAdmin
      .from('quizzes')
      .update({
        title: input.title.trim(),
        description: input.description.trim() || null,
        price_inr: Number(input.price_inr),
        duration_seconds: Number(input.duration_seconds),
        total_questions: Number(input.total_questions),
        prize_amount: Number(input.prize_amount || 0),
        is_active: input.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quizId);

    if (error) {
      return { success: false, error: 'Failed to update quiz.' };
    }

    revalidateTag('admin-quizzes', 'max');
    revalidatePath('/admin/quizzes');
    revalidatePath('/admin');
    revalidatePath(`/quiz/${quizId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function deleteQuiz(
  quizId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();

    const { error } = await supabaseAdmin
      .from('quizzes')
      .delete()
      .eq('id', quizId);

    if (error) {
      return { success: false, error: 'Failed to delete quiz.' };
    }

    revalidateTag('admin-quizzes', 'max');
    revalidatePath('/admin/quizzes');
    revalidatePath('/admin');
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ============================================================================
// 2. UNIVERSAL MCQ UPLOAD & POOL STATS (EASY vs UNIQUE HARD)
// ============================================================================

export interface RawMcqItem {
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation?: string;
}

export async function bulkUploadQuestions(
  difficulty: DifficultyLevel,
  items: RawMcqItem[]
): Promise<{ success: boolean; error?: string; insertedCount?: number }> {
  try {
    await requireAdmin();

    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'No valid questions found in upload.' };
    }

    const sanitizedRows = items.map((item, idx) => {
      if (
        !item.question_text?.trim() ||
        !Array.isArray(item.options) ||
        item.options.length !== 4 ||
        typeof item.correct_option_index !== 'number' ||
        item.correct_option_index < 0 ||
        item.correct_option_index > 3
      ) {
        throw new Error(
          `Invalid format at question #${idx + 1}. Ensure 4 options and correct_option_index (0-3).`
        );
      }

      return {
        question_text: item.question_text.trim(),
        options: item.options.map((opt) => String(opt).trim()),
        correct_option_index: item.correct_option_index,
        explanation: item.explanation?.trim() || null,
        difficulty,
        is_used: false,
      };
    });

    const { error } = await supabaseAdmin
      .from('questions_bank')
      .insert(sanitizedRows);

    if (error) {
      return { success: false, error: 'Database error saving questions.' };
    }

    revalidateTag('admin-pool-stats', 'max');
    revalidatePath('/admin/questions');
    revalidatePath('/admin');
    return { success: true, insertedCount: sanitizedRows.length };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function getQuestionPoolStats(): Promise<QuestionPoolStats> {
  await requireAdmin();
  return fetchCachedQuestionPoolStats();
}

// ============================================================================
// 3. WINNERS TAB & LIVE DAILY PLAYER COUNTER
// ============================================================================

export async function getAllWinners(): Promise<WinnerRecord[]> {
  await requireAdmin();
  return fetchCachedWinners();
}

export async function getTodayPlayedCount(): Promise<number> {
  await requireAdmin();
  return fetchCachedTodayPlayedCount();
}
