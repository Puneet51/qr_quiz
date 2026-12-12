'use client';

import { useState } from 'react';
import {
  Eye,
  Trophy,
  User,
  Phone,
  LogOut,
  History,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import { HistoryAttempt } from '@/types/quiz';
import { PlayerSessionPayload } from '@/lib/auth/session';
import { registerOrLoginPlayer, logoutPlayer } from '@/actions/auth.actions';
import { getPlayerHistory } from '@/actions/history.actions';
import AttemptReviewModal from './AttemptReviewModal';

interface HistoryListProps {
  initialSession: PlayerSessionPayload | null;
  initialAttempts: HistoryAttempt[] | null;
}

export default function HistoryList({
  initialSession,
  initialAttempts,
}: HistoryListProps) {
  const [session, setSession] = useState<PlayerSessionPayload | null>(
    initialSession
  );
  const [attempts, setAttempts] = useState<HistoryAttempt[]>(
    initialAttempts || []
  );

  // Login form state when no active cookie exists
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Review Modal state
  const [selectedAttempt, setSelectedAttempt] = useState<HistoryAttempt | null>(
    null
  );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const authRes = await registerOrLoginPlayer(fullName, phoneNumber);
      if (!authRes.success || !authRes.player) {
        setAuthError(authRes.error || 'Unable to verify player details.');
        setAuthLoading(false);
        return;
      }

      setSession(authRes.player);

      const histRes = await getPlayerHistory();
      if (histRes.success && histRes.attempts) {
        setAttempts(histRes.attempts);
      }
      setAuthLoading(false);
    } catch {
      setAuthError('Server error loading your history.');
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await logoutPlayer();
    setSession(null);
    setAttempts([]);
  }

  // UNAUTHENTICATED VIEW: PHONE + NAME LOOKUP
  if (!session) {
    return (
      <div className="max-w-md mx-auto mt-8 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto mb-3">
            <History className="w-6 h-6 text-indigo-400" />
          </div>
          <h1 className="text-xl font-bold text-white">My Quiz History</h1>
          <p className="text-xs text-zinc-400">
            Enter your name and registered phone number to view your private quiz attempts, ranks, and explanations.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your name"
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl pl-10 pr-4 py-2.5 text-sm text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                value={phoneNumber}
                onChange={(e) =>
                  setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="10-digit mobile number"
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl pl-10 pr-4 py-2.5 text-sm text-zinc-100"
              />
            </div>
          </div>

          {authError && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {authLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading History...
              </>
            ) : (
              'View My History'
            )}
          </button>
        </form>
      </div>
    );
  }

  // AUTHENTICATED MULTI-TENANT HISTORY VIEW
  return (
    <div className="space-y-6">
      {/* Player Header */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
        <div>
          <p className="text-xs text-zinc-400">Signed in as</p>
          <p className="text-sm font-bold text-white">
            {session.fullName}{' '}
            <span className="text-xs font-normal text-zinc-400">
              ({session.phoneNumber})
            </span>
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-red-400 bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-xl transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Switch Account
        </button>
      </div>

      <div>
        <h1 className="text-xl font-bold text-white">My Quiz History</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Only your personal quiz attempts are visible here. Tap the eye icon to inspect questions and explanations.
        </p>
      </div>

      {attempts.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <History className="w-9 h-9 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-300">No quizzes played yet</p>
          <p className="text-xs text-zinc-500">
            Scan any active quiz QR code to play and see your results here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {attempts.map((item) => {
            const isWon = item.status === 'won';
            const isTimeout = item.status === 'timeout';

            return (
              <div
                key={item.id}
                className={`bg-zinc-900 border rounded-2xl p-4 sm:p-5 transition ${
                  isWon
                    ? 'border-amber-500/40 shadow-lg shadow-amber-500/5'
                    : 'border-zinc-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    {/* Show Quiz Title prominently when won (and as clear label otherwise) */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          isWon ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {item.quiz_title}
                      </span>

                      {isWon ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          <Trophy className="w-3 h-3" />
                          Winner
                        </span>
                      ) : isTimeout ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">
                          <Clock className="w-3 h-3" />
                          Timeout
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                          <XCircle className="w-3 h-3" />
                          Completed
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-400">
                      Player: <span className="text-zinc-200">{item.player_name}</span>{' '}
                      • Score: {item.correct_count}/{item.total_questions}
                    </p>
                  </div>

                  {/* Eye Icon Button to Preview Attempted Questions + Explanations */}
                  <button
                    type="button"
                    onClick={() => setSelectedAttempt(item)}
                    title="Preview attempted questions and explanations"
                    className="p-2.5 rounded-xl bg-zinc-950 hover:bg-indigo-600/20 border border-zinc-800 hover:border-indigo-500/40 text-zinc-300 hover:text-indigo-300 transition shrink-0 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>

                {/* Bottom Metrics Row: Name, Rank, Amount */}
                <div className="mt-4 pt-3 border-t border-zinc-800/80 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-zinc-500 block text-[11px]">Name</span>
                    <span className="font-semibold text-zinc-200 truncate block">
                      {item.player_name}
                    </span>
                  </div>

                  <div>
                    <span className="text-zinc-500 block text-[11px]">Rank</span>
                    <span
                      className={`font-bold ${
                        isWon ? 'text-amber-400' : 'text-zinc-400'
                      }`}
                    >
                      {isWon && item.rank ? `#${item.rank}` : '—'}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-zinc-500 block text-[11px]">
                      Reward Amount
                    </span>
                    <span
                      className={`font-bold ${
                        isWon ? 'text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {isWon ? `₹${item.prize_amount}` : '₹0'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Attempt Questions & Explanations Modal */}
      {selectedAttempt && (
        <AttemptReviewModal
          attempt={selectedAttempt}
          onClose={() => setSelectedAttempt(null)}
        />
      )}
    </div>
  );
}