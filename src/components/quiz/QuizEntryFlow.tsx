'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Script from 'next/script';
import {
  ShieldCheck,
  Loader2,
  AlertCircle,
  RefreshCw,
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

type FlowStage = 'checkout' | 'player_info' | 'playing';

export default function QuizEntryFlow({
  quiz,
  initialPlayer,
}: QuizEntryFlowProps) {
  const [stage, setStage] = useState<FlowStage>('checkout');
  const [sdkReady, setSdkReady] = useState(false);
  const [isPaying, setIsPaying] = useState(true);
  const [isStartingQuiz, setIsStartingQuiz] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoLaunchedRef = useRef(false);

  const [verifiedPaymentId, setVerifiedPaymentId] = useState<string | null>(
    null
  );

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [firstQuestion, setFirstQuestion] = useState<ClientQuestion | null>(
    null
  );
  const [questionsQueue, setQuestionsQueue] = useState<ClientQuestion[]>([]);
  const [fallbackEasyQueue, setFallbackEasyQueue] = useState<ClientQuestion[]>([]);

  const launchRazorpayCheckout = useCallback(async () => {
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
        setError('Payment gateway is still loading. Please tap Pay to retry.');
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
          setIsPaying(true);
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
  }, [quiz.id, quiz.title, quiz.price_inr, initialPlayer]);

  useEffect(() => {
    if (
      stage === 'checkout' &&
      (sdkReady || (typeof window !== 'undefined' && Boolean(window.Razorpay))) &&
      !autoLaunchedRef.current
    ) {
      autoLaunchedRef.current = true;
      launchRazorpayCheckout();
    }
  }, [stage, sdkReady, launchRazorpayCheckout]);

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
        onLoad={() => setSdkReady(true)}
      />

      {stage === 'checkout' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5">
          {isPaying ? (
            <div className="py-6 space-y-3">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
              <p className="text-base font-semibold text-white">
                Opening Master Quiz Checkout...
              </p>
              <p className="text-xs text-zinc-400">
                Complete ₹{quiz.price_inr} payment to start {quiz.title}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-base font-semibold text-white">
                {quiz.title} — ₹{quiz.price_inr}
              </p>

              {error && (
                <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-left">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                onClick={launchRazorpayCheckout}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 px-6 rounded-2xl text-base shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Pay ₹{quiz.price_inr} to Enter
              </button>
            </div>
          )}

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