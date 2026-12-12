import { getPlayerSession } from '@/lib/auth/session';
import { getPlayerHistory } from '@/actions/history.actions';
import HistoryList from '@/components/history/HistoryList';

export default async function HistoryPage() {
  const session = await getPlayerSession();

  let initialAttempts = null;
  if (session) {
    const res = await getPlayerHistory();
    if (res.success && res.attempts) {
      initialAttempts = res.attempts;
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <HistoryList
          initialSession={session}
          initialAttempts={initialAttempts}
        />
      </div>
    </main>
  );
}