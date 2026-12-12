import Link from 'next/link';
import { PlusCircle, Upload, Trophy, QrCode } from 'lucide-react';
import {
  getTodayPlayedCount,
  getQuestionPoolStats,
  getAdminQuizzes,
  getAllWinners,
} from '@/actions/admin.actions';
import LiveStatsCard from '@/components/admin/LiveStatsCard';

export default async function AdminOverviewPage() {
  const [todayCount, poolStats, quizzes, winners] = await Promise.all([
    getTodayPlayedCount(),
    getQuestionPoolStats(),
    getAdminQuizzes(),
    getAllWinners(),
  ]);

  const activeQuizCount = quizzes.filter((q) => q.is_active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard Overview</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Live daily player activity, question bank inventory, and quiz status
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/quizzes"
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition"
          >
            <PlusCircle className="w-4 h-4" />
            Create Quiz
          </Link>
          <Link
            href="/admin/questions"
            className="inline-flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-semibold px-3.5 py-2 rounded-xl transition"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            Upload MCQs
          </Link>
        </div>
      </div>

      <LiveStatsCard
        initialTodayCount={todayCount}
        poolStats={poolStats}
        activeQuizCount={activeQuizCount}
        totalWinnersCount={winners.length}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <QrCode className="w-4 h-4 text-indigo-400" />
              Live Quizzes ({activeQuizCount})
            </h2>
            <Link
              href="/admin/quizzes"
              className="text-xs text-indigo-400 hover:underline"
            >
              Manage All
            </Link>
          </div>

          {quizzes.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">
              No quizzes created yet. Create your first quiz to generate its QR code.
            </p>
          ) : (
            <div className="space-y-2.5">
              {quizzes.slice(0, 5).map((quiz) => (
                <div
                  key={quiz.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-zinc-950 border border-zinc-800/80"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-100">{quiz.title}</p>
                    <p className="text-[11px] text-zinc-400">
                      ₹{quiz.price_inr} • {quiz.duration_seconds}s •{' '}
                      {quiz.total_questions} Qs ({quiz.total_questions / 2} Easy +{' '}
                      {quiz.total_questions / 2} Hard)
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                      quiz.is_active
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {quiz.is_active ? 'LIVE' : 'HIDDEN'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              Recent Winners
            </h2>
            <Link
              href="/admin/winners"
              className="text-xs text-indigo-400 hover:underline"
            >
              View All
            </Link>
          </div>

          {winners.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">
              No winners yet. Players who answer 100% of questions correctly appear here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {winners.slice(0, 5).map((winner) => (
                <div
                  key={winner.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-zinc-950 border border-zinc-800/80"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-100">
                      {winner.player_name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {winner.quiz_title} • {winner.time_taken_seconds}s
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-amber-400">
                      Rank #{winner.rank ?? 1}
                    </span>
                    <p className="text-[10px] text-zinc-500">
                      {new Date(winner.completed_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}