export type DifficultyLevel = 'easy' | 'hard';

export type AttemptStatus =
  | 'in_progress'
  | 'won'
  | 'completed_with_errors'
  | 'timeout';

export interface Quiz {
  id: string;
  title: string;
  description: string | null;
  price_inr: number;
  prize_amount: number;
  duration_seconds: number;
  total_questions: number;
  is_active: boolean;
  created_at: string;
}

export interface QuestionPoolStats {
  easy_total: number;
  easy_used: number;
  easy_available: number;
  hard_total: number;
  hard_used: number;
  hard_available: number;
}

export interface WinnerRecord {
  id: string;
  player_name: string;
  phone_number: string;
  quiz_title: string;
  prize_amount: number;
  time_taken_seconds: number;
  rank: number | null;
  completed_at: string;
}

export interface HistoryAttempt {
  id: string;
  quiz_id: string;
  quiz_title: string;
  player_name: string;
  phone_number: string;
  prize_amount: number;
  status: AttemptStatus;
  total_questions: number;
  correct_count: number;
  time_taken_seconds?: number | null;
  rank: number | null;
  started_at: string;
  completed_at: string | null;
}

export interface AttemptReviewItem {
  step_number: number;
  question_id?: string;
  question_text: string;
  options: string[];
  selected_option_index: number | null;
  correct_option_index: number;
  is_correct: boolean;
  explanation: string | null;
}

export interface ClientQuestion {
  question_id: string;
  step_number: number;
  total_questions: number;
  question_text: string;
  options: string[];
  expires_at: string;
  is_finished: boolean;
}

export interface AttemptQuestionReview {
  step_number: number;
  question_id: string;
  question_text: string;
  options: string[];
  selected_option_index: number | null;
  correct_option_index: number;
  is_correct: boolean;
  explanation: string | null;
}

export interface AttemptReviewSummary {
  attempt_id: string;
  quiz_title: string;
  status: AttemptStatus;
  total_questions: number;
  correct_count: number;
  time_taken_seconds: number | null;
  rank: number | null;
  questions: AttemptQuestionReview[];
}