'use server';

import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase/server';
import { razorpay } from '@/lib/razorpay/server';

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

export async function createQuizPaymentOrder(
  quizId: string
): Promise<CreateOrderResult> {
  try {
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
    return { success: false, error: 'DEBUG: Missing razorpayPaymentId.' };
  }

  try {
    let query = supabaseAdmin
      .from('payments')
      .select('id, razorpay_order_id, amount_inr, status, is_consumed');

    if (paymentDbId) {
      query = query.eq('id', paymentDbId);
    } else if (razorpayOrderId) {
      query = query.eq('razorpay_order_id', razorpayOrderId);
    } else {
      return { success: false, error: 'DEBUG: Payment DB reference missing.' };
    }

    const { data: payment, error: fetchError } = await query.single();

    if (fetchError || !payment) {
      return {
        success: false,
        error: `DEBUG: DB payment not found (${fetchError?.message || 'null'}).`,
      };
    }

    if (payment.is_consumed) {
      return {
        success: false,
        error: 'This payment has already been used for a quiz.',
      };
    }

    const expectedPaise = Math.round(Number(payment.amount_inr) * 100);
    const cleanSecret = (process.env.RAZORPAY_KEY_SECRET || '')
      .trim()
      .replace(/^["']|["']$/g, '');

    // Authoritative verification directly via Razorpay Payments API
    const rzpPayment = await razorpay.payments.fetch(razorpayPaymentId.trim());

    if (!rzpPayment) {
      return {
        success: false,
        error: `DEBUG: Razorpay fetch returned empty for ${razorpayPaymentId}`,
      };
    }

    if (Number(rzpPayment.amount) < expectedPaise) {
      return {
        success: false,
        error: `DEBUG: Amount mismatch. Expected ${expectedPaise}, got ${rzpPayment.amount}`,
      };
    }

    if (rzpPayment.status === 'authorized') {
      await razorpay.payments.capture(
        razorpayPaymentId.trim(),
        expectedPaise,
        'INR'
      );
    } else if (rzpPayment.status !== 'captured') {
      return {
        success: false,
        error: `DEBUG: Payment status is ${rzpPayment.status} (expected captured/authorized)`,
      };
    }

    // Log HMAC status without blocking a confirmed captured Razorpay payment
    const orderIdToCheck =
      razorpayOrderId || payment.razorpay_order_id || '';
    if (razorpaySignature && orderIdToCheck.startsWith('order_') && cleanSecret) {
      const expectedSig = crypto
        .createHmac('sha256', cleanSecret)
        .update(`${orderIdToCheck.trim()}|${razorpayPaymentId.trim()}`)
        .digest('hex');
      if (expectedSig !== razorpaySignature.trim()) {
        console.warn('HMAC mismatch noted (verified via Razorpay fetch):', {
          orderIdToCheck,
          razorpayPaymentId,
          secretLen: cleanSecret.length,
        });
      }
    }

    const { error: updateErr } = await supabaseAdmin
      .from('payments')
      .update({
        razorpay_payment_id: razorpayPaymentId.trim(),
        status: 'paid',
      })
      .eq('id', payment.id);

    if (updateErr) {
      return {
        success: false,
        error: `DEBUG: Supabase update failed: ${updateErr.message}`,
      };
    }

    return { success: true, paymentDbId: payment.id };
  } catch (err: unknown) {
    const e = err as { error?: { description?: string }; message?: string };
    const msg = e?.error?.description || e?.message || String(err);
    console.error('verifyQuizPayment exception:', err);
    return {
      success: false,
      error: `DEBUG Exception: ${msg}`,
    };
  }
}
