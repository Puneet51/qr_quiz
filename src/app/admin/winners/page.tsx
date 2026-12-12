import { Trophy, Clock, Phone, Calendar } from 'lucide-react';
import { getAllWinners } from '@/actions/admin.actions';

export default async function AdminWinnersPage() {
  const winners = await getAllWinners();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-400" />
            Verified Winners
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Players who completed 100% of questions correctly within the server timer across all quizzes
          </p>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold px-3.5 py-2 rounded-xl self-start">
          Total Winners: {winners.length}
        </div>
      </div>

      {winners.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-12 text-center">
          <Trophy className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <p className="text-sm font-medium text-zinc-300">No winners recorded yet</p>
          <p className="text-xs text-zinc-500 mt-1">
            Winners will appear here automatically as soon as a player finishes a quiz with zero wrong answers.
          </p>
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/60 text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="py-3.5 px-4 font-semibold">Rank</th>
                  <th className="py-3.5 px-4 font-semibold">Player Name</th>
                  <th className="py-3.5 px-4 font-semibold">Phone</th>
                  <th className="py-3.5 px-4 font-semibold">Quiz Title</th>
                  <th className="py-3.5 px-4 font-semibold">Prize</th>
                  <th className="py-3.5 px-4 font-semibold">Speed</th>
                  <th className="py-3.5 px-4 font-semibold">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                {winners.map((winner) => {
                  const completedDate = new Date(winner.completed_at);
                  const dateStr = completedDate.toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  const timeStr = completedDate.toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

                  return (
                    <tr
                      key={winner.id}
                      className="hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          #{winner.rank ?? 1}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-zinc-100">
                        {winner.player_name}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-300 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-zinc-500" />
                          {winner.phone_number}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
                          {winner.quiz_title}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-emerald-400">
                        ₹{winner.prize_amount}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-zinc-500" />
                          {winner.time_taken_seconds}s
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-400">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                          <span>
                            {dateStr} • {timeStr}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}