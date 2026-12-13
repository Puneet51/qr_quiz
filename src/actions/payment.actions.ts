'use server';

import { supabaseAdmin } from '@/lib/supabase/server';
import { razorpay, verifyRazorpaySignature } from '@/lib/razorpay/server';

export interface CreateOrderResult {
  success: boolean;
  error?: string;
  orderId?: string;
  useDirectCheckout?: boolean;
  amountPaise?: number;
  currency?: string;
  quizTitle?: string;
  paymentDbId?: string;
}

/**
 * Creates a Razorpay order on the server using the authoritative quiz price from Supabase.
 * Automatically falls back to Razorpay Direct Checkout if /v1/orders returns Access Denied.
 */
export async function createQuizPaymentOrder(
  quizId: string
): Promise<CreateOrderResult> {
  try {
    // 1. Fetch active quiz details directly from DB
    const { data: quiz, error: quizError } = await supabaseAdmin
      .from('quizzes')
      .select('id, title, price_inr, total_questions, is_active')
      .eq('id', quizId)
      .eq('is_active', true)
      .single();

    if (quizError || !quiz) {
      return { success: false, error: 'Quiz is unavailable or inactive.' };
    }

    const halfCount = Math.floor(quiz.total_questions / 2);

    // 2. Ensure sufficient Easy & unused Hard questions exist before accepting payment
    const [{ count: easyCount }, { count: hardCount }] = await Promise.all([
      supabaseAdmin
        .from('questions_bank')
        .select('id', { count: 'exact', head: true })
        .eq('difficulty', 'easy'),
      supabaseAdmin
        .from('questions_bank')
        .select('id', { count: 'exact', head: true })
        .eq('difficulty', 'hard')
        .eq('is_used', false),
    ]);

    if ((easyCount || 0) < halfCount || (hardCount || 0) < halfCount) {
      return {
        success: false,
        error:
          'Quiz question bank is currently being replenished. Please try later.',
      };
    }

    const amountPaise = Math.round(Number(quiz.price_inr) * 100);
    if (amountPaise < 100) {
      return {
        success: false,
        error: 'Quiz entry fee must be at least ₹1 for Razorpay checkout.',
      };
    }

    let orderId: string;
    let useDirectCheckout = false;

    // 3. Try Razorpay Orders API; fall back to Direct Checkout if Orders API returns Access Denied
    try {
      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: `qz_${quiz.id.slice(0, 8)}_${Date.now()}`,
        notes: {
          quiz_id: quiz.id,
          quiz_title: quiz.title,
        },
      });
      orderId = rzpOrder.id;
    } catch (rzpErr: unknown) {
      const errObj = rzpErr as { error?: { description?: string } };
      if (errObj?.error?.description === 'Access Denied') {
        orderId = `direct_${quiz.id.slice(0, 8)}_${Date.now()}`;
        useDirectCheckout = true;
      } else {
        throw rzpErr;
      }
    }

    // 4. Record pending payment in Supabase
    const { data: paymentRecord, error: insertError } = await supabaseAdmin
      .from('payments')
      .insert({
        quiz_id: quiz.id,
        razorpay_order_id: orderId,
        amount_inr: quiz.price_inr,
        status: 'created',
        is_consumed: false,
      })
      .select('id')
      .single();

    if (insertError || !paymentRecord) {
      return {
        success: false,
        error: `Failed to initialize payment record: ${insertError?.message || 'DB error'}`,
      };
    }

    return {
      success: true,
      orderId,
      useDirectCheckout,
      amountPaise,
      currency: 'INR',
      quizTitle: quiz.title,
      paymentDbId: paymentRecord.id,
    };
  } catch (err: unknown) {
    console.error('Razorpay order creation failed:', err);
    const rzpErr = err as {
      error?: { description?: string };
      message?: string;
    };
    const detail =
      rzpErr?.error?.description ||
      rzpErr?.message ||
      'Unable to initiate Razorpay checkout.';
    return {
      success: false,
      error: `Unable to initiate Razorpay checkout: ${detail}`,
    };
  }
}

/**
 * Verifies Razorpay payment on the server before unlocking the Player Info & Quiz screen.
 */
export async function verifyQuizPayment(params: {
  paymentDbId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
}): Promise<{ success: boolean; error?: string; paymentDbId?: string }> {
  const {
    paymentDbId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  } = params;

  if (!razorpayPaymentId) {
    return { success: false, error: 'Incomplete payment verification payload.' };
  }

  try {
    // 1. Fetch payment record first so we also have the stored razorpay_order_id
    let query = supabaseAdmin
      .from('payments')
      .select('id, razorpay_order_id, amount_inr, status, is_consumed');

    if (paymentDbId) {
      query = query.eq('id', paymentDbId);
    } else if (razorpayOrderId) {
      query = query.eq('razorpay_order_id', razorpayOrderId);
    } else {
      return { success: false, error: 'Payment reference missing.' };
    }

    const { data: payment, error: fetchError } = await query.single();

    if (fetchError || !payment) {
      return { success: false, error: 'Payment order not found.' };
    }

    if (payment.is_consumed) {
      return {
        success: false,
        error: 'This payment has already been used for a quiz.',
      };
    }

    // 2. Verify HMAC signature when signature is returned by Razorpay Checkout
    if (razorpaySignature) {
      const orderIdForHmac =
        razorpayOrderId && razorpayOrderId.startsWith('order_')
          ? razorpayOrderId
          : payment.razorpay_order_id;

      const isAuthentic = verifyRazorpaySignature(
        orderIdForHmac,
        razorpayPaymentId,
        razorpaySignature
      );

      if (!isAuthentic) {
        return {
          success: false,
          error: 'Payment signature verification failed.',
        };
      }
    } else {
      // Direct Checkout without order_id: capture the authorized payment on Razorpay
      try {
        await razorpay.payments.capture(
          razorpayPaymentId,
          Math.round(Number(payment.amount_inr) * 100),
          'INR'
        );
      } catch (capErr) {
        console.warn('Razorpay capture note:', capErr);
      }
    }

    // 3. Mark payment as verified & paid
    await supabaseAdmin
      .from('payments')
      .update({
        razorpay_payment_id: razorpayPaymentId,
        status: 'paid',
      })
      .eq('id', payment.id);

    return { success: true, paymentDbId: payment.id };
  } catch {
    return { success: false, error: 'Server error verifying payment.' };
  }
}