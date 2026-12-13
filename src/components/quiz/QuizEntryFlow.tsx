'use client';

import { useState } from 'react';
import Script from 'next/script';
import {
  Clock,
  HelpCircle,
  Trophy,
  ShieldCheck,
  CreditCard,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Quiz, ClientQuestion } from '@/types/quiz';
import {
  createQuizPaymentOrder,
  verifyQuizPayment,
} from '@/actions/payment.actions';
import { startVerifiedQuizAttempt } from '@/actions/quiz.actions';
import PlayerInfoForm from './PlayerInfoForm';
import QuizArena from './QuizArena';

interface RazorpaySuccessResponse {
  razorpay_order_id?: string;
  razorpay_payment_id: string;
  razorpay_signature?: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id?: string;
  handler: (response: RazorpaySuccessResponse) => void;
  prefill?: {
    name?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
}

declare global {
  interface Window {
    Razorpay: new (options: RazorpayOptions) => {
      open: () => void;
    };
  }
}

interface QuizEntryFlowProps {
  quiz: Quiz;
  initialPlayer: {
    fullName: string;
    phoneNumber: string;
  } | null;
}

type FlowStage = 'card' | 'player_info' | 'playing';

export default function QuizEntryFlow({
  quiz,
  initialPlayer,
}: QuizEntryFlowProps) {
  const [stage, setStage] = useState<FlowStage>('card');
  const [isPaying, setIsPaying] = useState(false);
  const [isStartingQuiz, setIsStartingQuiz] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [verifiedPaymentId, setVerifiedPaymentId] = useState<string | null>(
    null
  );

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [firstQuestion, setFirstQuestion] = useState<ClientQuestion | null>(
    null
  );
  const [questionsQueue, setQuestionsQueue] = useState<ClientQuestion[]>([]);
  const [fallbackEasyQueue, setFallbackEasyQueue] = useState<ClientQuestion[]>([]);

  async function handlePayNow() {
    setError(null);
    setIsPaying(true);

    try {
      const orderRes = await createQuizPaymentOrder(quiz.id);
      if (
        !orderRes.success ||
        !orderRes.orderId ||
        !orderRes.amountPaise ||
        !orderRes.currency
      ) {
        setError(orderRes.error || 'Could not initialize payment.');
        setIsPaying(false);
        return;
      }

      if (typeof window === 'undefined' || !window.Razorpay) {
        setError('Payment gateway is still loading. Please try again in a second.');
        setIsPaying(false);
        return;
      }

      const rzpOptions: RazorpayOptions = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
        amount: orderRes.amountPaise,
        currency: orderRes.currency,
        name: 'Master Quiz',
        description: `${quiz.title} (Entry ₹${quiz.price_inr})`,
        ...(orderRes.useDirectCheckout ? {} : { order_id: orderRes.orderId }),
        prefill: {
          name: initialPlayer?.fullName || '',
          contact: initialPlayer?.phoneNumber || '',
        },
        theme: {
          color: '#4f46e5',
        },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          const verifyRes = await verifyQuizPayment({
            paymentDbId: orderRes.paymentDbId,
            razorpayOrderId: response.razorpay_order_id || orderRes.orderId,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });

          if (!verifyRes.success || !verifyRes.paymentDbId) {
            setError(
              verifyRes.error || 'Payment verification failed on server.'
            );
            setIsPaying(false);
            return;
          }

          setVerifiedPaymentId(verifyRes.paymentDbId);
          setIsPaying(false);
          setStage('player_info');
        },
      };

      const rzp = new window.Razorpay(rzpOptions);
      rzp.open();
    } catch {
      setError('Unexpected payment error. Please try again.');
      setIsPaying(false);
    }
  }

  async function handleStartQuiz(fullName: string, phoneNumber: string) {
    if (!verifiedPaymentId) {
      setError('Verified payment not found.');
      return;
    }

    setError(null);
    setIsStartingQuiz(true);

    try {
      const startRes = await startVerifiedQuizAttempt({
        paymentDbId: verifiedPaymentId,
        quizId: quiz.id,
        fullName,
        phoneNumber,
      });

      if (!startRes.success || !startRes.attemptId || !startRes.firstQuestion) {
        setError(startRes.error || 'Failed to launch quiz.');
        setIsStartingQuiz(false);
        return;
      }

      setAttemptId(startRes.attemptId);
      setFirstQuestion(startRes.firstQuestion);
      setQuestionsQueue(startRes.questions || [startRes.firstQuestion]);
      setFallbackEasyQueue(startRes.fallbackEasyQuestions || []);
      setIsStartingQuiz(false);
      setStage('playing');
    } catch {
      setError('Unable to start quiz session.');
      setIsStartingQuiz(false);
    }
  }

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />

      {stage === 'card' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2">
            {quiz.prize_amount > 0 && (
              <div className="inline-flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-semibold px-3 py-1 rounded-full">
                <Trophy className="w-3.5 h-3.5" />
                Win ₹{quiz.prize_amount}
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {quiz.title}
            </h1>

            {quiz.description && (
              <p className="text-sm text-zinc-400 leading-relaxed">
                {quiz.description}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-3 text-center">
              <Clock className="w-4 h-4 text-indigo-400 mx-auto mb-1" />
              <p className="text-sm font-bold text-white">
                {quiz.duration_seconds}s
              </p>
              <p className="text-[11px] text-zinc-500">Total Time</p>
            </div>

            <div className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-3 text-center">
              <HelpCircle className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
              <p className="text-sm font-bold text-white">
                {quiz.total_questions} Qs
              </p>
              <p className="text-[11px] text-zinc-500">100% To Win</p>
            </div>

            <div className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-3 text-center">
              <CreditCard className="w-4 h-4 text-amber-400 mx-auto mb-1" />
              <p className="text-sm font-bold text-white">₹{quiz.price_inr}</p>
              <p className="text-[11px] text-zinc-500">Entry Fee</p>
            </div>
          </div>

          <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3.5 text-xs text-zinc-400 space-y-1">
            <p className="font-semibold text-zinc-200">How to Win:</p>
            <p>
              Answer all {quiz.total_questions} questions correctly within{' '}
              {quiz.duration_seconds} seconds. Zero wrong answers required to
              claim the winner rank.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={handlePayNow}
            disabled={isPaying}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold py-3.5 px-6 rounded-2xl text-base shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {isPaying ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Opening Payment...
              </>
            ) : (
              <>Pay ₹{quiz.price_inr} &amp; Play Now</>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Master Quiz • Secured by Razorpay</span>
          </div>
        </div>
      )}

      {stage === 'player_info' && (
        <PlayerInfoForm
          quizTitle={quiz.title}
          initialName={initialPlayer?.fullName || ''}
          initialPhone={initialPlayer?.phoneNumber || ''}
          isSubmitting={isStartingQuiz}
          serverError={error}
          onSubmit={handleStartQuiz}
        />
      )}

      {stage === 'playing' && attemptId && firstQuestion && (
        <QuizArena
          attemptId={attemptId}
          quizTitle={quiz.title}
          initialQuestion={firstQuestion}
          allQuestions={questionsQueue}
          fallbackEasyQuestions={fallbackEasyQueue}
        />
      )}
    </>
  );
}