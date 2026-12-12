'use client';

import { useState } from 'react';
import {
  Upload,
  Plus,
  Database,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileJson,
  Sparkles,
} from 'lucide-react';
import { DifficultyLevel, QuestionPoolStats } from '@/types/quiz';
import {
  bulkUploadQuestions,
  getQuestionPoolStats,
  RawMcqItem,
} from '@/actions/admin.actions';

interface QuestionUploaderProps {
  initialStats: QuestionPoolStats;
}

const SAMPLE_JSON = `[
  {
    "question_text": "Which planet is known as the Red Planet?",
    "options": ["Venus", "Mars", "Jupiter", "Saturn"],
    "correct_option_index": 1,
    "explanation": "Mars appears reddish due to iron oxide (rust) on its surface."
  },
  {
    "question_text": "What is the chemical symbol for Gold?",
    "options": ["Ag", "Gd", "Au", "Go"],
    "correct_option_index": 2,
    "explanation": "Au comes from the Latin word for gold, Aurum."
  }
]`;

export default function QuestionUploader({
  initialStats,
}: QuestionUploaderProps) {
  const [stats, setStats] = useState<QuestionPoolStats>(initialStats);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [mode, setMode] = useState<'json' | 'single'>('json');

  // Bulk JSON state
  const [jsonInput, setJsonInput] = useState('');

  // Single MCQ form state
  const [questionText, setQuestionText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [explanation, setExplanation] = useState('');

  const [uploading, setUploading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function refreshStats() {
    const updated = await getQuestionPoolStats();
    setStats(updated);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setJsonInput(content);
      }
    };
    reader.readAsText(file);
  }

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);
    setUploading(true);

    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed)) {
        setErrorMsg('JSON root must be an array [ ... ] of question objects.');
        setUploading(false);
        return;
      }

      const res = await bulkUploadQuestions(difficulty, parsed as RawMcqItem[]);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to upload questions.');
        setUploading(false);
        return;
      }

      setSuccessMsg(
        `Uploaded ${res.insertedCount} ${difficulty.toUpperCase()} question(s) into the universal bank.`
      );
      setJsonInput('');
      await refreshStats();
      setUploading(false);
    } catch (err) {
      setErrorMsg(
        err instanceof SyntaxError
          ? 'Invalid JSON format. Check brackets, quotes, and commas.'
          : (err as Error).message
      );
      setUploading(false);
    }
  }

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);
    setUploading(true);

    const item: RawMcqItem = {
      question_text: questionText,
      options: [optA, optB, optC, optD],
      correct_option_index: correctIndex,
      explanation,
    };

    const res = await bulkUploadQuestions(difficulty, [item]);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to save question.');
      setUploading(false);
      return;
    }

    setSuccessMsg(
      `Added 1 ${difficulty.toUpperCase()} question to the universal bank.`
    );
    setQuestionText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIndex(0);
    setExplanation('');
    await refreshStats();
    setUploading(false);
  }

  return (
    <div className="space-y-6">
      {/* Live Pool Inventory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Easy Pool Stats */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Easy Question Pool
            </span>
            <Database className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p className="text-lg font-bold text-white">{stats.easy_total}</p>
              <p className="text-[11px] text-zinc-500">Total Uploaded</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p className="text-lg font-bold text-zinc-300">{stats.easy_used}</p>
              <p className="text-[11px] text-zinc-500">Used in Plays</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p className="text-lg font-bold text-emerald-400">
                {stats.easy_available}
              </p>
              <p className="text-[11px] text-zinc-500">Available</p>
            </div>
          </div>
        </div>

        {/* Hard Pool Stats (Non-Reusable) */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Unique Hard Pool (Single-Use)
            </span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p className="text-lg font-bold text-white">{stats.hard_total}</p>
              <p className="text-[11px] text-zinc-500">Total Uploaded</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p className="text-lg font-bold text-zinc-400">{stats.hard_used}</p>
              <p className="text-[11px] text-zinc-500">Permanently Used</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
              <p
                className={`text-lg font-bold ${
                  stats.hard_available < 10
                    ? 'text-red-400'
                    : 'text-amber-400'
                }`}
              >
                {stats.hard_available}
              </p>
              <p className="text-[11px] text-zinc-500">Fresh Remaining</p>
            </div>
          </div>
        </div>
      </div>

      {/* Uploader Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
        {/* Step 1: Select Difficulty Pool */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div>
            <p className="text-sm font-bold text-white">Target Difficulty Pool</p>
            <p className="text-xs text-zinc-400">
              Choose whether these MCQs belong to the Easy or Unique Hard pool
            </p>
          </div>

          <div className="flex items-center gap-2 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800 self-start">
            <button
              type="button"
              onClick={() => setDifficulty('easy')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                difficulty === 'easy'
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Easy Pool
            </button>
            <button
              type="button"
              onClick={() => setDifficulty('hard')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                difficulty === 'hard'
                  ? 'bg-amber-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Hard Pool (Unique)
            </button>
          </div>
        </div>

        {/* Mode Switcher: Bulk JSON vs Single Question */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('json')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              mode === 'json'
                ? 'bg-indigo-600/15 border-indigo-500/40 text-indigo-300'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            Bulk JSON Upload
          </button>

          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              mode === 'single'
                ? 'bg-indigo-600/15 border-indigo-500/40 text-indigo-300'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Add Single MCQ
          </button>
        </div>

        {successMsg && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* BULK JSON MODE */}
        {mode === 'json' ? (
          <form onSubmit={handleBulkSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-medium px-3.5 py-2 rounded-xl cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                <span>Choose .json File</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setJsonInput(SAMPLE_JSON)}
                className="text-xs text-indigo-400 hover:underline cursor-pointer"
              >
                Load Sample JSON Template
              </button>
            </div>

            <textarea
              rows={9}
              required
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={SAMPLE_JSON}
              className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-2xl p-4 font-mono text-xs text-zinc-200"
            />

            <button
              type="submit"
              disabled={uploading}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading to {difficulty.toUpperCase()} Pool...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload to {difficulty.toUpperCase()} Pool
                </>
              )}
            </button>
          </form>
        ) : (
          /* SINGLE MCQ FORM MODE */
          <form onSubmit={handleSingleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Question Text
              </label>
              <textarea
                rows={2}
                required
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Enter the question..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Option A', val: optA, set: setOptA, idx: 0 },
                { label: 'Option B', val: optB, set: setOptB, idx: 1 },
                { label: 'Option C', val: optC, set: setOptC, idx: 2 },
                { label: 'Option D', val: optD, set: setOptD, idx: 3 },
              ].map((opt) => (
                <div key={opt.idx}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-zinc-300">
                      {opt.label}
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-emerald-400 cursor-pointer">
                      <input
                        type="radio"
                        name="correctOpt"
                        checked={correctIndex === opt.idx}
                        onChange={() => setCorrectIndex(opt.idx)}
                      />
                      Correct
                    </label>
                  </div>
                  <input
                    type="text"
                    required
                    value={opt.val}
                    onChange={(e) => opt.set(e.target.value)}
                    placeholder={`Enter ${opt.label}`}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2 text-sm text-zinc-100"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Explanation (Shown in Player History Review)
              </label>
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Brief explanation of why the answer is correct..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
              />
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Question...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Save to {difficulty.toUpperCase()} Pool
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}