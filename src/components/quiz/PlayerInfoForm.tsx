'use client';

import { useState } from 'react';
import { User, Phone, Play, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';

interface PlayerInfoFormProps {
  quizTitle: string;
  initialName: string;
  initialPhone: string;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmit: (fullName: string, phoneNumber: string) => void;
}

export default function PlayerInfoForm({
  quizTitle,
  initialName,
  initialPhone,
  isSubmitting,
  serverError,
  onSubmit,
}: PlayerInfoFormProps) {
  const [fullName, setFullName] = useState(initialName);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone);
  const [localError, setLocalError] = useState<string | null>(null);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = fullName.trim();
    const digits = phoneNumber.replace(/\D/g, '');

    if (trimmedName.length < 2) {
      setLocalError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!/^[6-9]\d{9}$/.test(digits)) {
      setLocalError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    onSubmit(trimmedName, digits);
  }

  const displayError = localError || serverError;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
      {/* Payment Verified Banner */}
      <div className="flex items-center gap-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-4 py-3 rounded-2xl text-xs font-medium">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Payment Verified! Enter your details to start {quizTitle}.</span>
      </div>

      <div>
        <h2 className="text-xl font-bold text-white">Player Details</h2>
        <p className="text-xs text-zinc-400 mt-1">
          Your results, winner rank, and quiz history will be linked to this mobile number.
        </p>
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Full Name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              maxLength={60}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your name"
              className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl pl-10 pr-4 py-3 text-sm text-zinc-100"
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
              className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl pl-10 pr-4 py-3 text-sm text-zinc-100 tracking-wider"
            />
          </div>
        </div>

        {displayError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold py-3.5 px-6 rounded-2xl text-base shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Preparing Questions...
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              Play Now
            </>
          )}
        </button>
      </form>
    </div>
  );
}