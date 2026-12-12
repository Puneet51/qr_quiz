'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Trophy,
  XCircle,
  Clock,
  History,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Lock,
  BookOpen,
} from 'lucide-react';
import {
  AttemptReviewSummary,
  AttemptStatus,
  ClientQuestion,
} from '@/types/quiz';
import {
  evaluateStepAnswer,
  finalizeQuizAttempt,
  getAttemptReview,
} from '@/actions/quiz.actions';
import TickTimer from './TickTimer';

interface QuizArenaProps {
  attemptId: string;
  quizTitle: string;
  initialQuestion: ClientQuestion;
  allQuestions?: ClientQuestion[];
  fallbackEasyQuestions?: ClientQuestion[];
}

export default function QuizArena({
  attemptId,
  quizTitle,
  initialQuestion,
  allQuestions,
  fallbackEasyQuestions = [],
}: QuizArenaProps) {
  const primaryList = useMemo(
    () =>
      allQuestions && allQuestions.length > 0
        ? allQuestions
        : [initialQuestion],
    [allQuestions, initialQuestion]
  );

  const easyCount = Math.floor(primaryList.length / 2);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [hasWrongAnswer, setHasWrongAnswer] = useState(false);
  const [customOverrides, setCustomOverrides] = useState<
    Record<number, ClientQuestion>
  >({});
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, number>
  >({});
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isSubmittingFinal, setIsSubmittingFinal] = useState(false);
  const [finalStatus, setFinalStatus] = useState<AttemptStatus | null>(null);
  const [review, setReview] = useState<AttemptReviewSummary | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const finishedRef = useRef(false);
  const attemptedListRef = useRef<
    Array<{ questionId: string; selectedOptionIndex: number; stepNumber: number }>
  >([]);
  const hasWrongRef = useRef(false);

  const activeQuestionList = useMemo(() => {
    return primaryList.map((q, idx) => {
      if (customOverrides[idx]) return customOverrides[idx];
      if (!hasWrongAnswer || fallbackEasyQuestions.length === 0) return q;
      if (idx <= currentIndex || idx < easyCount) return q;
      const fallbackIdx = idx - easyCount;
      return fallbackEasyQuestions[fallbackIdx] || q;
    });
  }, [
    primaryList,
    customOverrides,
    hasWrongAnswer,
    fallbackEasyQuestions,
    currentIndex,
    easyCount,
  ]);

  const currentQuestion = activeQuestionList[currentIndex] || initialQuestion;
  const selectedOption = selectedAnswers[currentQuestion.question_id] ?? null;
  const isLastQuestion = currentIndex >= activeQuestionList.length - 1;

  function handleOptionSelect(optionIndex: number) {
    if (isAdvancing || isSubmittingFinal || finalStatus) return;
    setErrorMsg(null);
    const qId = currentQuestion.question_id;
    setSelectedAnswers((prev) => ({ ...prev, [qId]: optionIndex }));
  }

  async function handleNextOrSubmit() {
    if (
      selectedOption === null ||
      isAdvancing ||
      isSubmittingFinal ||
      finalStatus
    ) {
      return;
    }

    const qId = currentQuestion.question_id;
    const chosenIdx = selectedOption;
    const stepNum = currentIndex + 1;

    const existingIdx = attemptedListRef.current.findIndex(
      (item) => item.questionId === qId
    );
    if (existingIdx >= 0) {
      attemptedListRef.current[existingIdx].selectedOptionIndex = chosenIdx;
    } else {
      attemptedListRef.current.push({
        questionId: qId,
        selectedOptionIndex: chosenIdx,
        stepNumber: stepNum,
      });
    }

    if (isLastQuestion) {
      await handleCompleteQuiz(false);
      return;
    }

    setIsAdvancing(true);
    setErrorMsg(null);

    const nextIdx = currentIndex + 1;
    const tentativeNextQ = activeQuestionList[nextIdx];

    const [evalRes] = await Promise.all([
      evaluateStepAnswer({
        attemptId,
        questionId: qId,
        selectedOptionIndex: chosenIdx,
        nextQuestionId: !hasWrongRef.current
          ? tentativeNextQ?.question_id
          : undefined,
      }),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]);

    if (finishedRef.current) return;

    if (evalRes.success && evalRes.isCorrect === false) {
      hasWrongRef.current = true;
      setHasWrongAnswer(true);
    } else if (evalRes.replacementEasyQuestion) {
      setCustomOverrides((prev) => ({
        ...prev,
        [nextIdx]: evalRes.replacementEasyQuestion!,
      }));
    }

    setCurrentIndex(nextIdx);
    setIsAdvancing(false);
  }

  async function handleCompleteQuiz(isTimeout: boolean) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsSubmittingFinal(true);
    setErrorMsg(null);

    try {
      const currentQId = currentQuestion.question_id;
      const currentChoice = selectedAnswers[currentQId];
      if (
        typeof currentChoice === 'number' &&
        !attemptedListRef.current.some((a) => a.questionId === currentQId)
      ) {
        attemptedListRef.current.push({
          questionId: currentQId,
          selectedOptionIndex: currentChoice,
          stepNumber: currentIndex + 1,
        });
      }

      const res = await finalizeQuizAttempt({
        attemptId,
        attemptedAnswers: attemptedListRef.current,
        isTimeout,
      });

      const statusToUse: AttemptStatus =
        res.finalStatus || (isTimeout ? 'timeout' : 'completed_with_errors');

      setFinalStatus(statusToUse);
      setIsSubmittingFinal(false);

      setLoadingReview(true);
      const reviewRes = await getAttemptReview(attemptId);
      if (reviewRes.success && reviewRes.review) {
        setReview(reviewRes.review);
      }
      setLoadingReview(false);
    } catch {
      setErrorMsg('Network error submitting quiz.');
      setIsSubmittingFinal(false);
      finishedRef.current = false;
    }
  }

  function handleTimerExpire() {
    if (!finishedRef.current) {
      void handleCompleteQuiz(true);
    }
  }

  if (finalStatus) {
    const isWinner = finalStatus === 'won';
    const isTimeout = finalStatus === 'timeout';
    const attemptedCount = review?.questions.length ?? 0;

    return (
      <div className="space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5">
          <div
            className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border ${
              isWinner
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                : isTimeout
                ? 'bg-red-500/15 border-red-500/30 text-red-400'
                : 'bg-zinc-800 border-zinc-700 text-zinc-300'
            }`}
          >
            {isWinner ? (
              <Trophy className="w-8 h-8" />
            ) : isTimeout ? (
              <Clock className="w-8 h-8" />
            ) : (
              <XCircle className="w-8 h-8" />
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">
              {isWinner
                ? `Congratulations! Winner Rank #${review?.rank ?? 1}`
                : isTimeout
                ? 'Time Expired!'
                : 'Quiz Completed'}
            </h2>
            {review && (
              <p className="text-sm text-zinc-300">
                Score:{' '}
                <span className="font-bold text-white">
                  {review.correct_count} / {review.total_questions}
                </span>
                {' • '}
                Attempted:{' '}
                <span className="font-semibold text-indigo-300">
                  {attemptedCount}
                </span>
                {review.time_taken_seconds
                  ? ` • Time: ${review.time_taken_seconds}s`
                  : ''}
              </p>
            )}
            <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
              {isWinner
                ? `You answered every single question in ${quizTitle} accurately within time. Your rank and reward are recorded in your History.`
                : isTimeout
                ? `Time expired after ${attemptedCount} attempted question${
                    attemptedCount === 1 ? '' : 's'
                  }. Only the questions you attempted are shown below.`
                : 'You finished all questions, but 100% accuracy is required to claim the winner spot. Review your attempted questions and explanations below.'}
            </p>
          </div>

          <Link
            href="/history"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 px-6 rounded-2xl text-sm shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2"
          >
            <History className="w-4 h-4" />
            View All History
          </Link>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-400" />
              Your Attempted Questions &amp; Explanations
            </h3>
            <span className="text-[11px] text-zinc-400">
              {attemptedCount} Attempted
            </span>
          </div>

          {loadingReview ? (
            <div className="py-8 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              Unlocking explanations for your attempted questions...
            </div>
          ) : !review || review.questions.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">
              You did not submit any questions before time expired.
            </p>
          ) : (
            <div className="space-y-4">
              {review.questions.map((item) => (
                <div
                  key={item.question_id}
                  className="rounded-2xl bg-zinc-950 border border-zinc-800/90 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-zinc-100 leading-snug">
                      <span className="text-indigo-400 mr-1.5">
                        Q{item.step_number}.
                      </span>
                      {item.question_text}
                    </p>
                    {item.is_correct ? (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Correct
                      </span>
                    ) : (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                        <XCircle className="w-3 h-3" />
                        Wrong
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 text-xs">
                    {item.options.map((opt, idx) => {
                      const isCorrectOpt = idx === item.correct_option_index;
                      const isUserOpt = idx === item.selected_option_index;

                      let rowStyle =
                        'bg-zinc-900/70 border-zinc-800 text-zinc-400';
                      if (isCorrectOpt) {
                        rowStyle =
                          'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-medium';
                      } else if (isUserOpt && !isCorrectOpt) {
                        rowStyle =
                          'bg-rose-500/10 border-rose-500/40 text-rose-300';
                      }

                      return (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${rowStyle}`}
                        >
                          <span>
                            <strong className="mr-2">
                              {String.fromCharCode(65 + idx)}.
                            </strong>
                            {opt}
                          </span>
                          {isCorrectOpt && (
                            <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold shrink-0">
                              Correct
                            </span>
                          )}
                          {isUserOpt && !isCorrectOpt && (
                            <span className="text-[10px] uppercase tracking-wider text-rose-400 font-bold shrink-0">
                              Your Choice
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-xl bg-indigo-500/5 border border-indigo-500/20 p-3 text-xs text-zinc-300 leading-relaxed">
                    <span className="font-semibold text-indigo-300 block mb-0.5">
                      Explanation:
                    </span>
                    {item.explanation ||
                      'No explanation provided for this question.'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const progressPercent = Math.round(
    ((currentIndex + 1) / activeQuestionList.length) * 100
  );
  const optionLabels = ['A', 'B', 'C', 'D'];

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-zinc-400 truncate max-w-[170px]">
            {quizTitle}
          </p>
          <p className="text-sm font-bold text-white">
            Question{' '}
            <span className="text-indigo-400">{currentIndex + 1}</span> of{' '}
            {activeQuestionList.length}
          </p>
        </div>

        <TickTimer
          expiresAt={currentQuestion.expires_at}
          isActive={!finalStatus}
          onExpire={handleTimerExpire}
        />
      </div>

      <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-500 transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-4 sm:p-5 space-y-2">
        <p className="text-base sm:text-lg font-semibold text-zinc-100 leading-snug">
          {currentQuestion.question_text}
        </p>
        <p className="text-[11px] text-zinc-500 inline-flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-zinc-500" />
          Explanations are locked until the quiz finishes
        </p>
      </div>

      <div className="space-y-2.5">
        {currentQuestion.options.map((optionText, idx) => {
          const isSelected = selectedOption === idx;

          return (
            <button
              key={idx}
              type="button"
              disabled={isAdvancing || isSubmittingFinal}
              onClick={() => handleOptionSelect(idx)}
              className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600/20 border-indigo-500 text-white'
                  : 'bg-zinc-950 hover:bg-zinc-800/80 border-zinc-800 text-zinc-200'
              } disabled:opacity-70`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-indigo-500 text-white'
                      : 'bg-zinc-900 border border-zinc-700 text-zinc-400'
                  }`}
                >
                  {optionLabels[idx]}
                </span>
                <span className="text-sm font-medium">{optionText}</span>
              </div>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={selectedOption === null || isAdvancing || isSubmittingFinal}
        onClick={handleNextOrSubmit}
        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold py-3.5 px-6 rounded-2xl text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
      >
        {isSubmittingFinal ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Finishing Quiz...
          </>
        ) : isAdvancing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading Next Question...
          </>
        ) : isLastQuestion ? (
          <>
            <CheckCircle2 className="w-4 h-4" />
            Finish Quiz &amp; View Explanations
          </>
        ) : (
          <>
            Next Question
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      {errorMsg && (
        <p className="text-xs text-red-400 text-center bg-red-500/10 border border-red-500/20 py-2 px-3 rounded-xl">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
