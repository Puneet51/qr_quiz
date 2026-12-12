-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- Players (Phone + Name login, future OTP-ready)
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number VARCHAR(15) UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Quizzes (Created by Admin; each gets its own QR URL /quiz/[id])
CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
  duration_seconds INTEGER NOT NULL DEFAULT 30 CHECK (duration_seconds > 0),
  total_questions INTEGER NOT NULL DEFAULT 10 CHECK (total_questions >= 2),
  prize_amount INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Universal Question Bank (Easy pool + Globally Unique Hard pool)
CREATE TABLE IF NOT EXISTS questions_bank (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_text TEXT NOT NULL,
  options JSONB NOT NULL, -- Array of 4 strings: ["A", "B", "C", "D"]
  correct_option_index INTEGER NOT NULL CHECK (correct_option_index BETWEEN 0 AND 3),
  explanation TEXT,
  difficulty VARCHAR(10) NOT NULL CHECK (difficulty IN ('easy', 'hard')),
  is_used BOOLEAN DEFAULT FALSE, -- Permanently TRUE once a Hard question is served
  used_by_attempt_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unused_hard_questions
  ON questions_bank (difficulty, is_used)
  WHERE difficulty = 'hard' AND is_used = FALSE;

CREATE INDEX IF NOT EXISTS idx_easy_questions
  ON questions_bank (difficulty)
  WHERE difficulty = 'easy';

-- Payments (Razorpay Order & Server Signature Verification)
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID REFERENCES players(id) ON DELETE SET NULL,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE NOT NULL,
  razorpay_order_id TEXT UNIQUE NOT NULL,
  razorpay_payment_id TEXT UNIQUE,
  amount_inr INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  is_consumed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Quiz Attempts (Server-enforced timer, mistake tracking, winner status)
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID REFERENCES players(id) ON DELETE CASCADE NOT NULL,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE NOT NULL,
  payment_id UUID REFERENCES payments(id) UNIQUE NOT NULL,
  player_name TEXT NOT NULL,
  phone_number VARCHAR(15) NOT NULL,
  current_step INTEGER NOT NULL DEFAULT 1,
  correct_count INTEGER NOT NULL DEFAULT 0,
  has_made_mistake BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(30) NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'won', 'completed_with_errors', 'timeout')),
  rank INTEGER,
  prize_amount INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_attempts_player ON quiz_attempts (player_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_winners ON quiz_attempts (status, completed_at DESC) WHERE status = 'won';
CREATE INDEX IF NOT EXISTS idx_attempts_today ON quiz_attempts (started_at);

-- Attempt Answers (Per-question audit log for History Eye-Icon Preview)
CREATE TABLE IF NOT EXISTS attempt_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID REFERENCES quiz_attempts(id) ON DELETE CASCADE NOT NULL,
  question_id UUID REFERENCES questions_bank(id) ON DELETE CASCADE NOT NULL,
  step_number INTEGER NOT NULL,
  selected_option_index INTEGER,
  is_correct BOOLEAN,
  served_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  UNIQUE (attempt_id, step_number)
);

-- ============================================================================
-- 2. ROW LEVEL SECURITY (LOCKDOWN)
-- ============================================================================
-- Enable RLS on all tables. Because Next.js Server Actions use the
-- SERVICE_ROLE_KEY, all public/anon browser queries are blocked by default.

ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_answers ENABLE ROW LEVEL SECURITY;

-- Allow public read ONLY on active quizzes (never exposes questions or answers)
CREATE POLICY "Public can view active quizzes"
  ON quizzes FOR SELECT
  USING (is_active = TRUE);

-- ============================================================================
-- 3. ATOMIC SERVER FUNCTIONS (RPCs)
-- ============================================================================

-- Function A: Fetch Next Question
-- Rule 1: First 50% of questions come from 'easy'.
-- Rule 2: After 50%, if 0 mistakes made, lock & consume 1 unique unused 'hard' question.
-- Rule 3: If any mistake was made, serve 'easy' questions for the rest of the quiz.
CREATE OR REPLACE FUNCTION fetch_next_quiz_question(p_attempt_id UUID)
RETURNS TABLE (
  question_id UUID,
  question_text TEXT,
  options JSONB,
  step_number INTEGER,
  total_questions INTEGER,
  expires_at TIMESTAMPTZ,
  is_finished BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_attempt quiz_attempts%ROWTYPE;
  v_quiz quizzes%ROWTYPE;
  v_existing_answer attempt_answers%ROWTYPE;
  v_halfway INTEGER;
  v_target_difficulty VARCHAR(10);
  v_selected_q questions_bank%ROWTYPE;
BEGIN
  SELECT * INTO v_attempt FROM quiz_attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  SELECT * INTO v_quiz FROM quizzes WHERE id = v_attempt.quiz_id;

  -- Check if already completed or timed out
  IF v_attempt.status != 'in_progress' THEN
    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::JSONB, v_attempt.current_step, v_quiz.total_questions, v_attempt.expires_at, TRUE;
    RETURN;
  END IF;

  IF NOW() > (v_attempt.expires_at + INTERVAL '2 seconds') THEN
    UPDATE quiz_attempts
    SET status = 'timeout', completed_at = NOW()
    WHERE id = p_attempt_id;

    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::JSONB, v_attempt.current_step, v_quiz.total_questions, v_attempt.expires_at, TRUE;
    RETURN;
  END IF;

  -- If a question was already served for current_step and not answered yet (e.g., page refresh), return it
  SELECT * INTO v_existing_answer
  FROM attempt_answers
  WHERE attempt_id = p_attempt_id AND step_number = v_attempt.current_step;

  IF FOUND AND v_existing_answer.selected_option_index IS NULL THEN
    SELECT * INTO v_selected_q FROM questions_bank WHERE id = v_existing_answer.question_id;
    RETURN QUERY SELECT v_selected_q.id, v_selected_q.question_text, v_selected_q.options, v_attempt.current_step, v_quiz.total_questions, v_attempt.expires_at, FALSE;
    RETURN;
  END IF;

  -- Determine difficulty
  v_halfway := CEIL(v_quiz.total_questions / 2.0);

  IF v_attempt.current_step <= v_halfway OR v_attempt.has_made_mistake = TRUE THEN
    v_target_difficulty := 'easy';
  ELSE
    v_target_difficulty := 'hard';
  END IF;

  -- Fetch & lock unique Hard question
  IF v_target_difficulty = 'hard' THEN
    SELECT * INTO v_selected_q
    FROM questions_bank
    WHERE difficulty = 'hard' AND is_used = FALSE
    ORDER BY RANDOM()
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_selected_q.id IS NOT NULL THEN
      UPDATE questions_bank
      SET is_used = TRUE, used_by_attempt_id = p_attempt_id
      WHERE id = v_selected_q.id;
    ELSE
      -- Fallback to easy if hard bank is exhausted
      v_target_difficulty := 'easy';
    END IF;
  END IF;

  -- Fetch Easy question (avoiding duplicates within the same attempt)
  IF v_target_difficulty = 'easy' THEN
    SELECT * INTO v_selected_q
    FROM questions_bank
    WHERE difficulty = 'easy'
      AND id NOT IN (SELECT aa.question_id FROM attempt_answers aa WHERE aa.attempt_id = p_attempt_id)
    ORDER BY RANDOM()
    LIMIT 1;
  END IF;

  IF v_selected_q.id IS NULL THEN
    RAISE EXCEPTION 'Insufficient questions in question bank';
  END IF;

  INSERT INTO attempt_answers (attempt_id, question_id, step_number)
  VALUES (p_attempt_id, v_selected_q.id, v_attempt.current_step);

  RETURN QUERY SELECT v_selected_q.id, v_selected_q.question_text, v_selected_q.options, v_attempt.current_step, v_quiz.total_questions, v_attempt.expires_at, FALSE;
END;
$$;

-- Function B: Submit Answer & Advance Step
-- Verifies server timer, checks answer without revealing correct index,
-- flags has_made_mistake on any wrong answer, and finalizes Win/Rank on last step.
CREATE OR REPLACE FUNCTION submit_quiz_answer(
  p_attempt_id UUID,
  p_question_id UUID,
  p_selected_option INTEGER
)
RETURNS TABLE (
  is_finished BOOLEAN,
  final_status VARCHAR(30),
  next_step INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_attempt quiz_attempts%ROWTYPE;
  v_quiz quizzes%ROWTYPE;
  v_question questions_bank%ROWTYPE;
  v_answer_row attempt_answers%ROWTYPE;
  v_is_correct BOOLEAN;
  v_new_mistake BOOLEAN;
  v_new_correct_count INTEGER;
  v_final_status VARCHAR(30);
  v_rank INTEGER;
BEGIN
  SELECT * INTO v_attempt FROM quiz_attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND OR v_attempt.status != 'in_progress' THEN
    RETURN QUERY SELECT TRUE, COALESCE(v_attempt.status, 'invalid')::VARCHAR(30), v_attempt.current_step;
    RETURN;
  END IF;

  SELECT * INTO v_quiz FROM quizzes WHERE id = v_attempt.quiz_id;

  -- Enforce server-side timer (2s grace for network latency)
  IF NOW() > (v_attempt.expires_at + INTERVAL '2 seconds') THEN
    UPDATE quiz_attempts
    SET status = 'timeout', completed_at = NOW()
    WHERE id = p_attempt_id;

    RETURN QUERY SELECT TRUE, 'timeout'::VARCHAR(30), v_attempt.current_step;
    RETURN;
  END IF;

  -- Verify the submitted question matches the active unanswered step
  SELECT * INTO v_answer_row
  FROM attempt_answers
  WHERE attempt_id = p_attempt_id
    AND question_id = p_question_id
    AND step_number = v_attempt.current_step
    AND selected_option_index IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or duplicate submission for this step';
  END IF;

  SELECT * INTO v_question FROM questions_bank WHERE id = p_question_id;

  v_is_correct := (p_selected_option = v_question.correct_option_index);
  v_new_mistake := v_attempt.has_made_mistake OR (NOT v_is_correct);
  v_new_correct_count := v_attempt.correct_count + (CASE WHEN v_is_correct THEN 1 ELSE 0 END);

  UPDATE attempt_answers
  SET selected_option_index = p_selected_option,
      is_correct = v_is_correct,
      answered_at = NOW()
  WHERE id = v_answer_row.id;

  -- Check if that was the final question
  IF v_attempt.current_step >= v_quiz.total_questions THEN
    IF v_new_mistake = FALSE AND v_new_correct_count = v_quiz.total_questions THEN
      v_final_status := 'won';

      -- Calculate winner rank based on total winners for this quiz
      SELECT COUNT(*) + 1 INTO v_rank
      FROM quiz_attempts
      WHERE quiz_id = v_attempt.quiz_id AND status = 'won';

      UPDATE quiz_attempts
      SET correct_count = v_new_correct_count,
          has_made_mistake = FALSE,
          status = 'won',
          rank = v_rank,
          prize_amount = v_quiz.prize_amount,
          completed_at = NOW()
      WHERE id = p_attempt_id;
    ELSE
      v_final_status := 'completed_with_errors';

      UPDATE quiz_attempts
      SET correct_count = v_new_correct_count,
          has_made_mistake = TRUE,
          status = 'completed_with_errors',
          completed_at = NOW()
      WHERE id = p_attempt_id;
    END IF;

    RETURN QUERY SELECT TRUE, v_final_status, v_attempt.current_step;
    RETURN;
  END IF;

  -- Advance to next step
  UPDATE quiz_attempts
  SET current_step = v_attempt.current_step + 1,
      correct_count = v_new_correct_count,
      has_made_mistake = v_new_mistake
  WHERE id = p_attempt_id;

  RETURN QUERY SELECT FALSE, 'in_progress'::VARCHAR(30), v_attempt.current_step + 1;
END;
$$;