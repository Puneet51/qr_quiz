'use server';

import { supabaseAdmin } from '@/lib/supabase/server';
import { getPlayerSession } from '@/lib/auth/session';
import { HistoryAttempt, AttemptReviewItem, AttemptStatus } from '@/types/quiz';

/**
 * Multi-tenant history query: returns ONLY attempts belonging to the currently
 * authenticated player session.
 */
export async function getPlayerHistory(): Promise<{
  success: boolean;
  error?: string;
  attempts?: HistoryAttempt[];
}> {
  try {
    const session = await getPlayerSession();
    if (!session) {
      return { success: false, error: 'Please sign in with your phone number to view history.' };
    }

    const { data, error } = await supabaseAdmin
      .from('quiz_attempts')
      .select(`
        id,
        quiz_id,
        player_name,
        phone_number,
        correct_count,
        status,
        rank,
        prize_amount,
        started_at,
        completed_at,
        quizzes (
          title,
          total_questions
        )
      `)
      .eq('player_id', session.playerId)
      .order('started_at', { ascending: false });

    if (error) {
      return { success: false, error: 'Failed to load quiz history.' };
    }

    const formatted: HistoryAttempt[] = (data || []).map((row) => {
      const quizRel = Array.isArray(row.quizzes) ? row.quizzes[0] : row.quizzes;
      return {
        id: row.id,
        quiz_id: row.quiz_id,
        quiz_title: quizRel?.title || 'Quiz',
        player_name: row.player_name,
        phone_number: row.phone_number,
        correct_count: row.correct_count,
        total_questions: quizRel?.total_questions || 10,
        status: row.status as AttemptStatus,
        rank: row.rank,
        prize_amount: row.prize_amount,
        started_at: row.started_at,
        completed_at: row.completed_at,
      };
    });

    return { success: true, attempts: formatted };
  } catch {
    return { success: false, error: 'Unexpected error fetching history.' };
  }
}

/**
 * Returns attempted questions, user's selected option, correct option, and explanations.
 * Security Gate: Only executes if the attempt belongs to the logged-in player AND
 * the quiz is no longer 'in_progress'.
 */
export async function getAttemptReviewDetails(attemptId: string): Promise<{
  success: boolean;
  error?: string;
  items?: AttemptReviewItem[];
}> {
  if (!attemptId) {
    return { success: false, error: 'Invalid attempt ID.' };
  }

  try {
    const session = await getPlayerSession();
    if (!session) {
      return { success: false, error: 'Unauthorized access.' };
    }

    // 1. Verify ownership and ensure attempt is finished
    const { data: attempt, error: attemptErr } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id, player_id, status')
      .eq('id', attemptId)
      .single();

    if (attemptErr || !attempt) {
      return { success: false, error: 'Attempt not found.' };
    }

    if (attempt.player_id !== session.playerId) {
      return { success: false, error: 'You can only view your own quiz attempts.' };
    }

    if (attempt.status === 'in_progress') {
      return { success: false, error: 'Explanations are locked until the quiz finishes.' };
    }

    // 2. Fetch attempted questions and explanations
    const { data: answers, error: ansErr } = await supabaseAdmin
      .from('attempt_answers')
      .select(`
        step_number,
        selected_option_index,
        is_correct,
        questions_bank (
          question_text,
          options,
          correct_option_index,
          explanation
        )
      `)
      .eq('attempt_id', attemptId)
      .order('step_number', { ascending: true });

    if (ansErr) {
      return { success: false, error: 'Failed to load question explanations.' };
    }

    const reviewItems: AttemptReviewItem[] = (answers || []).map((row) => {
      const qRel = Array.isArray(row.questions_bank)
        ? row.questions_bank[0]
        : row.questions_bank;

      return {
        step_number: row.step_number,
        question_text: qRel?.question_text || '',
        options: (qRel?.options as string[]) || [],
        selected_option_index: row.selected_option_index,
        correct_option_index: qRel?.correct_option_index ?? 0,
        is_correct: row.is_correct,
        explanation: qRel?.explanation || null,
      };
    });

    return { success: true, items: reviewItems };
  } catch {
    return { success: false, error: 'Error loading attempt details.' };
  }
}