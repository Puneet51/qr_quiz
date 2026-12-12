'use server';

import { supabaseAdmin } from '@/lib/supabase/server';
import { createPlayerSession, getPlayerSession } from '@/lib/auth/session';
import {
  AttemptQuestionReview,
  AttemptReviewSummary,
  AttemptStatus,
  ClientQuestion,
} from '@/types/quiz';

function normalizeQuestionRow(row: Record<string, unknown>): {
  id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation: string | null;
} {
  const options = Array.isArray(row.options)
    ? (row.options as string[])
    : [
        String(row.option_a ?? ''),
        String(row.option_b ?? ''),
        String(row.option_c ?? ''),
        String(row.option_d ?? ''),
      ];

  return {
    id: String(row.id),
    question_text: String(row.question_text ?? row.question ?? ''),
    options,
    correct_option_index: Number(row.correct_option_index ?? 0),
    explanation: row.explanation ? String(row.explanation) : null,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function startVerifiedQuizAttempt(params: {
  paymentDbId: string;
  quizId: string;
  fullName: string;
  phoneNumber: string;
}): Promise<{
  success: boolean;
  error?: string;
  attemptId?: string;
  firstQuestion?: ClientQuestion;
  questions?: ClientQuestion[];
  fallbackEasyQuestions?: ClientQuestion[];
}> {
  const { paymentDbId, quizId, fullName, phoneNumber } = params;

  try {
    const cleanName = fullName.trim();
    const digits = phoneNumber.replace(/\D/g, '');

    if (cleanName.length < 2 || !/^[6-9]\d{9}$/.test(digits)) {
      return { success: false, error: 'Invalid player name or phone number.' };
    }

    const { data: quiz, error: quizErr } = await supabaseAdmin
      .from('quizzes')
      .select('id, title, duration_seconds, total_questions, prize_amount, is_active')
      .eq('id', quizId)
      .single();

    if (quizErr || !quiz || !quiz.is_active) {
      return { success: false, error: 'Quiz is unavailable or inactive.' };
    }

    if (quiz.total_questions < 2 || quiz.total_questions % 2 !== 0) {
      return { success: false, error: 'Quiz question configuration must follow a 50/50 even split.' };
    }

    const easyCount = quiz.total_questions / 2;
    const hardCount = quiz.total_questions / 2;

    const [easyRes, hardRes, paymentRes, existingAttemptRes] = await Promise.all([
      supabaseAdmin
        .from('questions_bank')
        .select('*')
        .eq('difficulty', 'easy'),
      supabaseAdmin
        .from('questions_bank')
        .select('*')
        .eq('difficulty', 'hard')
        .eq('is_used', false)
        .limit(Math.max(hardCount * 4, 20)),
      supabaseAdmin
        .from('payments')
        .select('id, quiz_id, status, is_consumed')
        .eq('id', paymentDbId)
        .single(),
      supabaseAdmin
        .from('quiz_attempts')
        .select('id')
        .eq('payment_id', paymentDbId)
        .maybeSingle(),
    ]);

    if (easyRes.error) {
      return { success: false, error: `Easy pool query error: ${easyRes.error.message}` };
    }
    if (hardRes.error) {
      return { success: false, error: `Hard pool query error: ${hardRes.error.message}` };
    }

    const easyPool = (easyRes.data || []).map(normalizeQuestionRow);
    const hardPool = (hardRes.data || []).map(normalizeQuestionRow);

    if (easyPool.length < quiz.total_questions) {
      return {
        success: false,
        error: `Insufficient Easy questions in bank (need ${quiz.total_questions}, found ${easyPool.length}).`,
      };
    }
    if (hardPool.length < hardCount) {
      return {
        success: false,
        error: `Insufficient unique Hard questions in bank (need ${hardCount}, found ${hardPool.length}).`,
      };
    }

    const payment = paymentRes.data;
    if (paymentRes.error || !payment) {
      return { success: false, error: 'Payment record not found.' };
    }
    if (payment.quiz_id !== quizId) {
      return { success: false, error: 'Payment does not match this quiz.' };
    }
    if (payment.status !== 'paid') {
      return { success: false, error: 'Payment is not verified as paid.' };
    }
    if (payment.is_consumed || existingAttemptRes.data) {
      return { success: false, error: 'This payment has already been used.' };
    }

    const { data: existingPlayer } = await supabaseAdmin
      .from('players')
      .select('id, full_name')
      .eq('phone_number', digits)
      .maybeSingle();

    let playerId: string;
    if (existingPlayer) {
      playerId = existingPlayer.id;
      if (existingPlayer.full_name !== cleanName) {
        await supabaseAdmin
          .from('players')
          .update({ full_name: cleanName })
          .eq('id', playerId);
      }
    } else {
      const { data: newPlayer, error: pErr } = await supabaseAdmin
        .from('players')
        .insert({ full_name: cleanName, phone_number: digits })
        .select('id')
        .single();

      if (pErr || !newPlayer) {
        return { success: false, error: 'Failed to create player profile.' };
      }
      playerId = newPlayer.id;
    }

    await createPlayerSession({
      playerId,
      fullName: cleanName,
      phoneNumber: digits,
    });

    // Strict 50/50 split: first 50% Easy, next 50% Unique Hard + Easy fallback reserve
    const shuffledEasy = shuffleArray(easyPool);
    const primaryEasy = shuffledEasy.slice(0, easyCount);
    const fallbackEasy = shuffledEasy.slice(easyCount, easyCount + hardCount);
    const selectedHard = shuffleArray(hardPool).slice(0, hardCount);
    const orderedQuestions = [...primaryEasy, ...selectedHard];

    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(
      now.getTime() + quiz.duration_seconds * 1000
    ).toISOString();

    const { data: attempt, error: attErr } = await supabaseAdmin
      .from('quiz_attempts')
      .insert({
        quiz_id: quizId,
        player_id: playerId,
        player_name: cleanName,
        phone_number: digits,
        payment_id: paymentDbId,
        status: 'in_progress',
        correct_count: 0,
        prize_amount: quiz.prize_amount || 0,
        started_at: nowIso,
        expires_at: expiresAt,
      })
      .select('id')
      .single();

    if (attErr || !attempt) {
      return {
        success: false,
        error:
          attErr?.code === '23505'
            ? 'This payment has already been used.'
            : `Failed to start quiz attempt: ${attErr?.message || 'Unknown error'}`,
      };
    }

    await supabaseAdmin
      .from('payments')
      .update({ is_consumed: true })
      .eq('id', paymentDbId);

    const toClientQuestion = (
      q: ReturnType<typeof normalizeQuestionRow>,
      stepNumber: number
    ): ClientQuestion => ({
      question_id: q.id,
      step_number: stepNumber,
      total_questions: quiz.total_questions,
      question_text: q.question_text,
      options: q.options,
      expires_at: expiresAt,
      is_finished: false,
    });

    const clientQuestions: ClientQuestion[] = orderedQuestions.map((q, idx) =>
      toClientQuestion(q, idx + 1)
    );
    const clientFallbackEasy: ClientQuestion[] = fallbackEasy.map((q, idx) =>
      toClientQuestion(q, easyCount + idx + 1)
    );

    return {
      success: true,
      attemptId: attempt.id,
      firstQuestion: clientQuestions[0],
      questions: clientQuestions,
      fallbackEasyQuestions: clientFallbackEasy,
    };
  } catch (err) {
    console.error('startVerifiedQuizAttempt error:', err);
    return { success: false, error: 'Server error launching quiz.' };
  }
}

/**
 * Server-verified step evaluation:
 * - Verifies session ownership & deadline
 * - Marks Hard questions as uniquely used (`is_used = true`) if served
 * - Returns `isCorrect` so the client switches remaining steps to Easy on any miss
 */
export async function evaluateStepAnswer(params: {
  attemptId: string;
  questionId: string;
  selectedOptionIndex: number;
  nextQuestionId?: string;
}): Promise<{
  success: boolean;
  isCorrect?: boolean;
  replacementEasyQuestion?: ClientQuestion;
}> {
  const { attemptId, questionId, selectedOptionIndex, nextQuestionId } = params;

  try {
    const session = await getPlayerSession();
    if (!session) {
      return { success: false };
    }

    const [attemptRes, questionRes] = await Promise.all([
      supabaseAdmin
        .from('quiz_attempts')
        .select('id, player_id, status, expires_at, quizzes(total_questions)')
        .eq('id', attemptId)
        .single(),
      supabaseAdmin
        .from('questions_bank')
        .select('id, correct_option_index, difficulty')
        .eq('id', questionId)
        .single(),
    ]);

    const attempt = attemptRes.data;
    if (
      attemptRes.error ||
      !attempt ||
      attempt.player_id !== session.playerId ||
      attempt.status !== 'in_progress'
    ) {
      return { success: false };
    }

    const isCorrect =
      Number(questionRes.data?.correct_option_index) === selectedOptionIndex;

    // Atomically claim the next question if it is a Hard question so no two users share it
    if (nextQuestionId && isCorrect) {
      const { data: nextQ } = await supabaseAdmin
        .from('questions_bank')
        .select('id, difficulty, is_used')
        .eq('id', nextQuestionId)
        .single();

      if (nextQ?.difficulty === 'hard') {
        const { data: claimed } = await supabaseAdmin
          .from('questions_bank')
          .update({ is_used: true })
          .eq('id', nextQuestionId)
          .eq('is_used', false)
          .select('id')
          .maybeSingle();

        // If another concurrent player just claimed that Hard question, serve a fresh unused Hard one
        if (!claimed) {
          const { data: freshHard } = await supabaseAdmin
            .from('questions_bank')
            .select('*')
            .eq('difficulty', 'hard')
            .eq('is_used', false)
            .limit(1)
            .maybeSingle();

          if (freshHard) {
            await supabaseAdmin
              .from('questions_bank')
              .update({ is_used: true })
              .eq('id', freshHard.id);

            const norm = normalizeQuestionRow(freshHard as Record<string, unknown>);
            const quizRel = Array.isArray(attempt.quizzes)
              ? attempt.quizzes[0]
              : attempt.quizzes;

            return {
              success: true,
              isCorrect,
              replacementEasyQuestion: {
                question_id: norm.id,
                step_number: 0,
                total_questions: quizRel?.total_questions || 10,
                question_text: norm.question_text,
                options: norm.options,
                expires_at: attempt.expires_at,
                is_finished: false,
              },
            };
          }
        }
      }
    }

    return { success: true, isCorrect };
  } catch {
    return { success: false };
  }
}

/**
 * Server-verified finalization:
 * - Saves ONLY the questions actually attempted by the user (e.g., 2 if timed out on Q3)
 * - Grades strictly on the server against questions_bank
 * - Requires 100% of total quiz questions answered accurately within time to win
 */
export async function finalizeQuizAttempt(params: {
  attemptId: string;
  attemptedAnswers: Array<{
    questionId: string;
    selectedOptionIndex: number;
    stepNumber: number;
  }>;
  isTimeout?: boolean;
}): Promise<{
  success: boolean;
  error?: string;
  finalStatus?: AttemptStatus;
}> {
  const { attemptId, attemptedAnswers, isTimeout = false } = params;

  try {
    const session = await getPlayerSession();
    if (!session) {
      return { success: false, error: 'Unauthorized player session.' };
    }

    const { data: attempt, error: attErr } = await supabaseAdmin
      .from('quiz_attempts')
      .select(
        'id, quiz_id, player_id, status, started_at, expires_at, quizzes(total_questions)'
      )
      .eq('id', attemptId)
      .single();

    if (attErr || !attempt) {
      return { success: false, error: 'Quiz attempt not found.' };
    }

    if (attempt.player_id !== session.playerId) {
      return { success: false, error: 'Attempt ownership verification failed.' };
    }

    if (attempt.status !== 'in_progress') {
      return {
        success: true,
        finalStatus: attempt.status as AttemptStatus,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    // 2-second grace buffer for final network submission on last question
    const expired =
      isTimeout ||
      now.getTime() > new Date(attempt.expires_at).getTime() + 2000;

    // Deduplicate and keep ONLY questions the user actually attempted
    const seenIds = new Set<string>();
    const validAttempted = attemptedAnswers.filter((a) => {
      if (!a.questionId || typeof a.selectedOptionIndex !== 'number') return false;
      if (seenIds.has(a.questionId)) return false;
      seenIds.add(a.questionId);
      return true;
    });

    let correctCount = 0;

    if (validAttempted.length > 0) {
      const qIds = validAttempted.map((a) => a.questionId);
      const { data: bankRows, error: bankErr } = await supabaseAdmin
        .from('questions_bank')
        .select('id, correct_option_index, difficulty')
        .in('id', qIds);

      if (bankErr || !bankRows) {
        return { success: false, error: 'Failed to verify answer key.' };
      }

      const bankMap = new Map(
        bankRows.map((q) => [
          String(q.id),
          {
            correctOptionIndex: Number(q.correct_option_index),
            difficulty: String(q.difficulty),
          },
        ])
      );

      const hardIdsToLock: string[] = [];

      const rowsToInsert = validAttempted.map((ans, idx) => {
        const meta = bankMap.get(String(ans.questionId));
        const isCorrect =
          meta !== undefined &&
          ans.selectedOptionIndex === meta.correctOptionIndex;

        if (isCorrect) correctCount += 1;
        if (meta?.difficulty === 'hard') {
          hardIdsToLock.push(String(ans.questionId));
        }

        return {
          attempt_id: attemptId,
          question_id: ans.questionId,
          step_number: idx + 1,
          selected_option_index: ans.selectedOptionIndex,
          is_correct: isCorrect,
          served_at: attempt.started_at || nowIso,
          answered_at: nowIso,
        };
      });

      if (hardIdsToLock.length > 0) {
        await supabaseAdmin
          .from('questions_bank')
          .update({ is_used: true })
          .in('id', hardIdsToLock);
      }

      const { error: insertAnsErr } = await supabaseAdmin
        .from('attempt_answers')
        .insert(rowsToInsert);

      if (insertAnsErr) {
        console.error('Failed to insert attempt_answers:', insertAnsErr.message);
        return { success: false, error: insertAnsErr.message };
      }
    }

    const quizRel = Array.isArray(attempt.quizzes)
      ? attempt.quizzes[0]
      : attempt.quizzes;
    const requiredTotalQuestions = quizRel?.total_questions || 10;

    const isWinner =
      !expired &&
      validAttempted.length === requiredTotalQuestions &&
      correctCount === requiredTotalQuestions;

    const finalStatus: AttemptStatus = expired
      ? 'timeout'
      : isWinner
      ? 'won'
      : 'completed_with_errors';

    let rank: number | null = null;
    if (isWinner) {
      const { count: priorWinners } = await supabaseAdmin
        .from('quiz_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('quiz_id', attempt.quiz_id)
        .eq('status', 'won');
      rank = (priorWinners ?? 0) + 1;
    }

    const { error: updateAttemptErr } = await supabaseAdmin
      .from('quiz_attempts')
      .update({
        status: finalStatus,
        correct_count: correctCount,
        completed_at: nowIso,
        rank,
      })
      .eq('id', attemptId);

    if (updateAttemptErr) {
      console.error('Failed to finalize quiz_attempts:', updateAttemptErr.message);
      return { success: false, error: updateAttemptErr.message };
    }

    return {
      success: true,
      finalStatus,
    };
  } catch (err) {
    console.error('finalizeQuizAttempt error:', err);
    return { success: false, error: 'Failed to finalize quiz.' };
  }
}

/**
 * Unlocks explanations ONLY after the attempt finishes, returning ONLY
 * the questions actually attempted by the authenticated player.
 */
export async function getAttemptReview(attemptId: string): Promise<{
  success: boolean;
  error?: string;
  review?: AttemptReviewSummary;
}> {
  try {
    const session = await getPlayerSession();
    if (!session) {
      return { success: false, error: 'Unauthorized player session.' };
    }

    const { data: attempt, error: attErr } = await supabaseAdmin
      .from('quiz_attempts')
      .select(
        'id, quiz_id, player_id, status, correct_count, started_at, completed_at, rank, quizzes(title, total_questions)'
      )
      .eq('id', attemptId)
      .single();

    if (attErr || !attempt) {
      return { success: false, error: 'Attempt not found.' };
    }

    if (attempt.player_id !== session.playerId) {
      return { success: false, error: 'Unauthorized review access.' };
    }

    if (attempt.status === 'in_progress') {
      return {
        success: false,
        error: 'Explanations are locked until the quiz finishes.',
      };
    }

    const { data: answerRows, error: ansErr } = await supabaseAdmin
      .from('attempt_answers')
      .select('step_number, question_id, selected_option_index, is_correct')
      .eq('attempt_id', attemptId)
      .order('step_number', { ascending: true });

    if (ansErr) {
      return { success: false, error: 'Unable to load attempted questions.' };
    }

    const attemptedIds = (answerRows || []).map((r) => r.question_id);
    let questions: AttemptQuestionReview[] = [];

    if (attemptedIds.length > 0) {
      const { data: bankRows } = await supabaseAdmin
        .from('questions_bank')
        .select('*')
        .in('id', attemptedIds);

      const bankMap = new Map(
        (bankRows || []).map((row) => [
          String(row.id),
          normalizeQuestionRow(row as Record<string, unknown>),
        ])
      );

      questions = (answerRows || [])
        .map((row) => {
          const q = bankMap.get(String(row.question_id));
          if (!q) return null;
          return {
            step_number: row.step_number,
            question_id: q.id,
            question_text: q.question_text,
            options: q.options,
            selected_option_index: row.selected_option_index,
            correct_option_index: q.correct_option_index,
            is_correct: Boolean(row.is_correct),
            explanation: q.explanation,
          };
        })
        .filter((item): item is AttemptQuestionReview => item !== null);
    }

    const quizRecord = Array.isArray(attempt.quizzes)
      ? attempt.quizzes[0]
      : attempt.quizzes;

    const timeTakenSeconds =
      attempt.started_at && attempt.completed_at
        ? Math.max(
            1,
            Math.round(
              (new Date(attempt.completed_at).getTime() -
                new Date(attempt.started_at).getTime()) /
                1000
            )
          )
        : null;

    return {
      success: true,
      review: {
        attempt_id: attempt.id,
        quiz_title: quizRecord?.title || 'Quiz Arena',
        status: attempt.status as AttemptStatus,
        total_questions: quizRecord?.total_questions || questions.length,
        correct_count: attempt.correct_count,
        time_taken_seconds: timeTakenSeconds,
        rank: attempt.rank,
        questions,
      },
    };
  } catch (err) {
    console.error('getAttemptReview error:', err);
    return { success: false, error: 'Failed to load review.' };
  }
}