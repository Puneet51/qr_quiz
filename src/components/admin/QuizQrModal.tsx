'use client';

import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { X, Download, Copy, Check, QrCode } from 'lucide-react';
import { Quiz } from '@/types/quiz';

interface QuizQrModalProps {
  quiz: Quiz;
  appBaseUrl: string;
  onClose: () => void;
}

export default function QuizQrModal({
  quiz,
  appBaseUrl,
  onClose,
}: QuizQrModalProps) {
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const cleanBase = appBaseUrl.replace(/\/$/, '');
  const quizUrl = `${cleanBase}/quiz/${quiz.id}`;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(quizUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  }

  function handleDownloadPng() {
    const canvas = qrWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const safeSlug = quiz.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    link.href = pngUrl;
    link.download = `${safeSlug || 'quiz'}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
              <QrCode className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{quiz.title}</h3>
              <p className="text-xs text-zinc-400">
                Scan to open this quiz directly
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* High-Contrast QR Code Card */}
        <div
          ref={qrWrapperRef}
          className="bg-white rounded-2xl p-6 flex flex-col items-center justify-center shadow-inner"
        >
          <QRCodeCanvas
            value={quizUrl}
            size={220}
            level="H"
            includeMargin={true}
            bgColor="#ffffff"
            fgColor="#09090b"
          />
          <p className="text-xs font-bold text-zinc-900 mt-2 text-center">
            {quiz.title} • ₹{quiz.price_inr}
          </p>
        </div>

        {/* Direct URL Copy Box */}
        <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl p-2 pl-3">
          <input
            type="text"
            readOnly
            value={quizUrl}
            className="flex-1 bg-transparent text-xs text-zinc-300 focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy
              </>
            )}
          </button>
        </div>

        {/* Download Button */}
        <button
          type="button"
          onClick={handleDownloadPng}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 rounded-xl text-sm transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download QR PNG
        </button>
      </div>
    </div>
  );
}