'use client';

import { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { HistoryAttempt, AttemptReviewItem } from '@/types/quiz';
import { getAttemptReviewDetails } from '@/actions/history.actions';

interface AttemptReviewModalProps {
  attempt: HistoryAttempt;
  onClose: () => void;
}

export default function AttemptReviewModal({
  attempt,
  onClose,
}: AttemptReviewModalProps) {
  const [items, setItems] = useState<AttemptReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadReview() {
      setLoading(true);
      setError(null);

      const res = await getAttemptReviewDetails(attempt.id);
      if (!isMounted) return;

      if (!res.success || !res.items) {
        setError(res.error || 'Unable to load review details.');
      } else {
        setItems(res.items);
      }
      setLoading(false);
    }

    loadReview();
    return () => {
      isMounted = false;
    };
  }, [attempt.id]);

  const optionLabels = ['A', 'B', 'C', 'D'];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-4 bg-zinc-950/60">
          <div>
            <h2 className="text-base font-bold text-white">
              {attempt.quiz_title} — Attempt Review
            </h2>
            <p className="text-xs text-zinc-400">
              Score: {attempt.correct_count}/{attempt.total_questions} •{' '}
              {attempt.status === 'won'
                ? `Winner (Rank #${attempt.rank ?? 1})`
                : 'Completed'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <p className="text-xs">Loading attempted questions &amp; explanations...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
              {error}
            </div>
          ) : items.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10">
              No answered questions recorded for this attempt.
            </p>
          ) : (
            items.map((item) => {
              const wasAnswered = item.selected_option_index !== null;
              const isCorrect = item.is_correct === true;

              return (
                <div
                  key={item.step_number}
                  className="bg-zinc-950 border border-zinc-800/90 rounded-2xl p-4 space-y-3"
                >
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-zinc-100 leading-snug">
                      <span className="text-indigo-400 mr-1.5">
                        Q{item.step_number}.
                      </span>
                      {item.question_text}
                    </p>

                    {!wasAnswered ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 shrink-0">
                        <HelpCircle className="w-3 h-3" />
                        Unanswered
                      </span>
                    ) : isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 shrink-0">
                        <XCircle className="w-3 h-3" />
                        Wrong
                      </span>
                    )}
                  </div>

                  {/* Options List */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {item.options.map((opt, idx) => {
                      const isCorrectOpt = idx === item.correct_option_index;
                      const isSelectedOpt = idx === item.selected_option_index;

                      let styleClass =
                        'bg-zinc-900/70 border-zinc-800 text-zinc-400';

                      if (isCorrectOpt) {
                        styleClass =
                          'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-medium';
                      } else if (isSelectedOpt && !isCorrectOpt) {
                        styleClass =
                          'bg-red-500/10 border-red-500/40 text-red-300';
                      }

                      return (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${styleClass}`}
                        >
                          <span>
                            <strong className="mr-1.5">
                              {optionLabels[idx]}.
                            </strong>
                            {opt}
                          </span>
                          {isCorrectOpt && (
                            <span className="text-[10px] uppercase font-bold text-emerald-400 shrink-0">
                              Answer
                            </span>
                          )}
                          {isSelectedOpt && !isCorrectOpt && (
                            <span className="text-[10px] uppercase font-bold text-red-400 shrink-0">
                              Yours
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Explanation Box */}
                  {item.explanation && (
                    <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-3 text-xs text-zinc-300 flex items-start gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-indigo-300 block mb-0.5">
                          Explanation:
                        </span>
                        <p className="text-zinc-400 leading-relaxed">
                          {item.explanation}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800 bg-zinc-950/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}