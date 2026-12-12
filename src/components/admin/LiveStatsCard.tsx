'use client';

import { useEffect, useState } from 'react';
import {
  Users,
  QrCode,
  Trophy,
  Database,
  RefreshCw,
} from 'lucide-react';
import { QuestionPoolStats } from '@/types/quiz';
import { getTodayPlayedCount } from '@/actions/admin.actions';

interface LiveStatsCardProps {
  initialTodayCount: number;
  poolStats: QuestionPoolStats;
  activeQuizCount: number;
  totalWinnersCount: number;
}

export default function LiveStatsCard({
  initialTodayCount,
  poolStats,
  activeQuizCount,
  totalWinnersCount,
}: LiveStatsCardProps) {
  const [todayCount, setTodayCount] = useState<number>(initialTodayCount);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function refreshCounter() {
    setIsRefreshing(true);
    try {
      const latest = await getTodayPlayedCount();
      setTodayCount(latest);
    } finally {
      setIsRefreshing(false);
    }
  }

  // Poll live player count every 10 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refreshCounter();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Live Today Played Counter */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Played Today (Live)
          </span>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <button
              type="button"
              onClick={refreshCounter}
              disabled={isRefreshing}
              title="Refresh live counter"
              className="text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-end justify-between">
          <p className="text-3xl font-bold text-white tracking-tight">
            {todayCount}
          </p>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
        </div>
      </div>

      {/* Active Live Quizzes */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Active Live Quizzes
          </span>
        </div>

        <div className="flex items-end justify-between">
          <p className="text-3xl font-bold text-white tracking-tight">
            {activeQuizCount}
          </p>
          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <QrCode className="w-4 h-4 text-indigo-400" />
          </div>
        </div>
      </div>

      {/* Verified Winners */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Verified Winners
          </span>
        </div>

        <div className="flex items-end justify-between">
          <p className="text-3xl font-bold text-amber-400 tracking-tight">
            {totalWinnersCount}
          </p>
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
        </div>
      </div>

      {/* Question Bank Availability */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Available Question Bank
          </span>
        </div>

        <div className="flex items-end justify-between">
          <div>
            <p className="text-lg font-bold text-white">
              <span className="text-emerald-400">{poolStats.easy_available}</span>{' '}
              <span className="text-xs font-normal text-zinc-400">Easy</span>
              {' • '}
              <span className="text-amber-400">{poolStats.hard_available}</span>{' '}
              <span className="text-xs font-normal text-zinc-400">Hard</span>
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {poolStats.hard_used} Hard permanently used
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-zinc-300" />
          </div>
        </div>
      </div>
    </div>
  );
}