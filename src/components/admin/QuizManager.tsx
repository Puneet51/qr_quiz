'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Pencil,
  Trash2,
  QrCode,
  Clock,
  HelpCircle,
  IndianRupee,
  Trophy,
  Loader2,
  X,
} from 'lucide-react';
import { Quiz } from '@/types/quiz';
import { createQuiz, updateQuiz, deleteQuiz } from '@/actions/admin.actions';
import QuizQrModal from './QuizQrModal';

interface QuizManagerProps {
  initialQuizzes: Quiz[];
  appBaseUrl: string;
}

export default function QuizManager({
  initialQuizzes,
  appBaseUrl,
}: QuizManagerProps) {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>(initialQuizzes);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceInr, setPriceInr] = useState('99');
  const [durationSeconds, setDurationSeconds] = useState('30');
  const [totalQuestions, setTotalQuestions] = useState('10');
  const [prizeAmount, setPrizeAmount] = useState('500');
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [qrQuiz, setQrQuiz] = useState<Quiz | null>(null);

  function openCreateForm() {
    setEditingQuiz(null);
    setTitle('');
    setDescription('');
    setPriceInr('99');
    setDurationSeconds('30');
    setTotalQuestions('10');
    setPrizeAmount('500');
    setIsActive(true);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditForm(quiz: Quiz) {
    setEditingQuiz(quiz);
    setTitle(quiz.title);
    setDescription(quiz.description || '');
    setPriceInr(String(quiz.price_inr));
    setDurationSeconds(String(quiz.duration_seconds));
    setTotalQuestions(String(quiz.total_questions));
    setPrizeAmount(String(quiz.prize_amount));
    setIsActive(quiz.is_active);
    setFormError(null);
    setIsFormOpen(true);
  }

  async function handleSaveQuiz(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    const parsedTotal = Number(totalQuestions);
    if (parsedTotal < 2 || parsedTotal % 2 !== 0) {
      setFormError(
        'Total questions must be an even number (e.g. 10 = 5 Easy + 5 Hard).'
      );
      setSaving(false);
      return;
    }

    try {
      if (editingQuiz) {
        const res = await updateQuiz(editingQuiz.id, {
          title,
          description,
          price_inr: Number(priceInr),
          duration_seconds: Number(durationSeconds),
          total_questions: parsedTotal,
          prize_amount: Number(prizeAmount),
          is_active: isActive,
        });

        if (!res.success) {
          setFormError(res.error || 'Failed to update quiz.');
          setSaving(false);
          return;
        }

        setQuizzes((prev) =>
          prev.map((q) =>
            q.id === editingQuiz.id
              ? {
                  ...q,
                  title: title.trim(),
                  description: description.trim() || null,
                  price_inr: Number(priceInr),
                  duration_seconds: Number(durationSeconds),
                  total_questions: parsedTotal,
                  prize_amount: Number(prizeAmount),
                  is_active: isActive,
                }
              : q
          )
        );
      } else {
        const res = await createQuiz({
          title,
          description,
          price_inr: Number(priceInr),
          duration_seconds: Number(durationSeconds),
          total_questions: parsedTotal,
          prize_amount: Number(prizeAmount),
        });

        if (!res.success || !res.quiz) {
          setFormError(res.error || 'Failed to create quiz.');
          setSaving(false);
          return;
        }

        setQuizzes((prev) => [res.quiz!, ...prev]);
      }

      setIsFormOpen(false);
      setSaving(false);
      router.refresh();
    } catch {
      setFormError('Unexpected error saving quiz.');
      setSaving(false);
    }
  }

  async function handleDelete(quiz: Quiz) {
    const confirmed = window.confirm(
      `Delete "${quiz.title}" permanently? Its QR code link will stop working.`
    );
    if (!confirmed) return;

    setDeletingId(quiz.id);
    const res = await deleteQuiz(quiz.id);
    if (res.success) {
      setQuizzes((prev) => prev.filter((q) => q.id !== quiz.id));
      router.refresh();
    }
    setDeletingId(null);
  }

  const previewHalf = Math.max(1, Math.floor(Number(totalQuestions || 10) / 2));

  return (
    <div className="space-y-6">
      {/* Aligned Page Header + Action Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Quizzes &amp; QR Codes
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Create live quizzes (50% Easy + 50% Unique Hard questions) and
            download each quiz&apos;s dedicated QR code.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Quiz
        </button>
      </div>

      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingQuiz ? 'Edit Quiz' : 'Create Live Quiz'}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuiz} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Quiz Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Daily Mega Quiz"
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Answer all 10 questions within 30 seconds to win!"
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2 text-sm text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Entry Price (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Prize Reward (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={prizeAmount}
                    onChange={(e) => setPrizeAmount(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Total Time (Seconds)
                  </label>
                  <input
                    type="number"
                    min={5}
                    required
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Total Questions (Even)
                  </label>
                  <input
                    type="number"
                    min={2}
                    step={2}
                    required
                    value={totalQuestions}
                    onChange={(e) => setTotalQuestions(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
                  />
                </div>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-400">
                Question Split Preview:{' '}
                <strong className="text-emerald-400">
                  First {previewHalf} Easy
                </strong>{' '}
                →{' '}
                <strong className="text-amber-400">
                  Next {previewHalf} Unique Hard
                </strong>{' '}
                (switches to Easy if a mistake is made).
              </div>

              {editingQuiz && (
                <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-zinc-700 bg-zinc-950 text-indigo-600"
                  />
                  <span>Quiz is LIVE to users scanning its QR code</span>
                </label>
              )}

              {formError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300 hover:bg-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingQuiz ? 'Save Changes' : 'Create & Generate QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {quizzes.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-12 text-center space-y-2">
          <QrCode className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-300">
            No quizzes created yet
          </p>
          <p className="text-xs text-zinc-500">
            Click &ldquo;Create New Quiz&rdquo; to publish a quiz and generate
            its dedicated QR scanner code.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {quizzes.map((quiz) => {
            const half = quiz.total_questions / 2;
            return (
              <div
                key={quiz.id}
                className="bg-zinc-900/90 hover:bg-zinc-900 border border-zinc-800 rounded-2xl p-5 transition flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5"
              >
                {/* Left: Title, Status Badge & Description */}
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-base font-bold text-white truncate">
                      {quiz.title}
                    </h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        quiz.is_active
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {quiz.is_active ? 'LIVE' : 'INACTIVE'}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 line-clamp-1">
                    {quiz.description ||
                      `Answer all ${quiz.total_questions} questions within ${quiz.duration_seconds}s to win.`}
                  </p>
                </div>

                {/* Middle: Clean Inline Metrics Bar */}
                <div className="grid grid-cols-4 divide-x divide-zinc-800 bg-zinc-950 border border-zinc-800/90 rounded-xl py-2.5 px-1 shrink-0">
                  <div className="px-3.5 text-center">
                    <span className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
                      <IndianRupee className="w-3 h-3" /> Entry
                    </span>
                    <span className="text-xs font-bold text-white mt-0.5 block">
                      ₹{quiz.price_inr}
                    </span>
                  </div>

                  <div className="px-3.5 text-center">
                    <span className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
                      <Trophy className="w-3 h-3 text-amber-400" /> Prize
                    </span>
                    <span className="text-xs font-bold text-amber-400 mt-0.5 block">
                      ₹{quiz.prize_amount}
                    </span>
                  </div>

                  <div className="px-3.5 text-center">
                    <span className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
                      <Clock className="w-3 h-3 text-indigo-400" /> Time
                    </span>
                    <span className="text-xs font-bold text-white mt-0.5 block">
                      {quiz.duration_seconds}s
                    </span>
                  </div>

                  <div className="px-3.5 text-center">
                    <span className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
                      <HelpCircle className="w-3 h-3 text-emerald-400" /> Split
                    </span>
                    <span className="text-xs font-bold text-white mt-0.5 block">
                      {half}E / {half}H
                    </span>
                  </div>
                </div>

                {/* Right: QR & Edit/Delete Actions */}
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQrQuiz(quiz)}
                    className="inline-flex items-center gap-1.5 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold px-3.5 py-2 rounded-xl transition cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Show QR
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditForm(quiz)}
                    title="Edit Quiz"
                    className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === quiz.id}
                    onClick={() => handleDelete(quiz)}
                    title="Delete Quiz"
                    className="p-2 rounded-xl bg-zinc-950 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/30 text-zinc-400 hover:text-red-400 transition cursor-pointer"
                  >
                    {deletingId === quiz.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrQuiz && (
        <QuizQrModal
          quiz={qrQuiz}
          appBaseUrl={appBaseUrl}
          onClose={() => setQrQuiz(null)}
        />
      )}
    </div>
  );
}