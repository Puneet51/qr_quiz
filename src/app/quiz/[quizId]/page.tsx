import { notFound } from 'next/navigation';
import Link from 'next/link';
import { History } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/server';
import { getPlayerSession } from '@/lib/auth/session';
import { Quiz } from '@/types/quiz';
import QuizEntryFlow from '@/components/quiz/QuizEntryFlow';

interface QuizPageProps {
  params: Promise<{ quizId: string }>;
}

export default async function SingleQuizPage({ params }: QuizPageProps) {
  const { quizId } = await params;

  // Validate UUID format before querying
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(quizId)) {
    notFound();
  }

  // Fetch ONLY this specific active quiz
  const { data: quiz, error } = await supabaseAdmin
    .from('quizzes')
    .select(
      'id, title, description, price_inr, duration_seconds, total_questions, prize_amount, is_active, created_at'
    )
    .eq('id', quizId)
    .eq('is_active', true)
    .single();

  if (error || !quiz) {
    notFound();
  }

  // Pre-fill Name & Phone if player already logged in previously on this device
  const existingPlayer = await getPlayerSession();

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Bar with History Link */}
      <header className="w-full max-w-lg mx-auto px-4 pt-5 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Live QR Quiz
          </span>
        </div>

        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-3 py-1.5 rounded-full transition"
        >
          <History className="w-3.5 h-3.5 text-indigo-400" />
          My History
        </Link>
      </header>

      {/* Main Quiz Flow Container (Card -> Payment -> Player Info -> Arena) */}
      <div className="flex-1 w-full max-w-lg mx-auto px-4 py-4 flex flex-col justify-center">
        <QuizEntryFlow
          quiz={quiz as Quiz}
          initialPlayer={
            existingPlayer
              ? {
                  fullName: existingPlayer.fullName,
                  phoneNumber: existingPlayer.phoneNumber,
                }
              : null
          }
        />
      </div>
    </main>
  );
}