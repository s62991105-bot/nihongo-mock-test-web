import { CheckCircle2, CreditCard, Loader2, Lock, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { checkExamAccess, fetchMyPayments, submitPayment } from '../services/dataService';
import {
  PREMIUM_PRICE_TAKA,
  type Exam,
  type PaymentProvider,
  type PaymentRecord,
} from '../types/exam';

interface PremiumPaymentProps {
  exam: Exam;
  paymentBkashNumber?: string;
  paymentNagadNumber?: string;
  paymentInstructions?: string;
  onCancel: () => void;
  onUnlocked: (exam: Exam) => void;
}

export function PremiumPayment({
  exam,
  paymentBkashNumber,
  paymentNagadNumber,
  paymentInstructions,
  onCancel,
  onUnlocked,
}: PremiumPaymentProps) {
  const price = exam.priceTaka && exam.priceTaka > 0 ? exam.priceTaka : PREMIUM_PRICE_TAKA;
  const [provider, setProvider] = useState<PaymentProvider>('bkash');
  const [senderPhone, setSenderPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [myPayments, setMyPayments] = useState<PaymentRecord[]>([]);

  const receiveNumber = provider === 'bkash' ? paymentBkashNumber : paymentNagadNumber;
  const providerName = provider === 'bkash' ? 'bKash' : 'Nagad';

  const loadMyPayments = useCallback(async () => {
    try {
      setMyPayments(await fetchMyPayments(exam.id));
    } catch {
      // ignore
    }
  }, [exam.id]);

  useEffect(() => {
    void loadMyPayments();
  }, [loadMyPayments]);

  // Automatic unlock once payment is verified (webhook / host verify / provider check).
  useEffect(() => {
    if (!submitted) return;
    let cancelled = false;
    const check = async () => {
      const ok = await checkExamAccess(exam.id).catch(() => false);
      if (ok && !cancelled) onUnlocked(exam);
    };
    void check();
    const id = window.setInterval(check, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [submitted, exam, onUnlocked]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderPhone.trim()) { setError('আপনার যে নম্বর থেকে পেমেন্ট পাঠিয়েছেন সেটা দিন।'); return; }
    if (!transactionId.trim()) { setError('Transaction ID (TrxID / Issue Tracker ID) দিন।'); return; }
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      const result = await submitPayment({
        examId: exam.id,
        provider,
        senderPhone,
        transactionId,
        amount: price,
      });
      if (result.access || result.status === 'verified') {
        onUnlocked(exam);
        return;
      }
      if (result.status === 'rejected') {
        setError('এই payment rejected হয়েছে। Transaction ID চেক করুন বা host-এর সাথে যোগাযোগ করুন।');
      } else {
        setInfo('Payment সাবমিট হয়েছে! স্বয়ংক্রিয় verification এর জন্য অপেক্ষা করুন…');
      }
      setSubmitted(true);
      void loadMyPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment সাবমিট করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Lock className="h-4 w-4 text-amber-600" />
            Premium Mock Test
          </div>
          <h3 className="mt-1 text-sm font-bold text-slate-900">{exam.title}</h3>
          <p className="mt-1 text-xs text-slate-500">{exam.testMonthYearLabel}</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Price */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
        <div className="text-[11px] font-semibold text-amber-800">Premium Mock Test</div>
        <div className="mt-1 text-2xl font-extrabold text-amber-900">৳{price}</div>
        <div className="text-[11px] text-amber-800">প্রতিটি premium mock test-এর দাম ৳{price}</div>
      </div>

      {/* Provider */}
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">Payment Method</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setProvider('bkash')}
            className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${provider === 'bkash' ? 'border-pink-500 bg-pink-50 text-pink-700' : 'border-slate-200 text-slate-600'}`}
          >
            bKash (বিকাশ)
          </button>
          <button
            type="button"
            onClick={() => setProvider('nagad')}
            className={`rounded-xl border px-3 py-2.5 text-xs font-bold ${provider === 'nagad' ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600'}`}
          >
            Nagad (নগদ)
          </button>
        </div>
      </div>

      {/* Instructions */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
        <div className="mb-1 font-bold text-slate-800">কীভাবে পেমেন্ট করবেন</div>
        <ol className="ml-4 list-decimal space-y-1">
          <li>{providerName} অ্যাপ খুলে <b>Send Money</b> চাপুন।</li>
          <li>
            নিম্নোক্ত নম্বরে ঠিক <b>৳{price}</b> পাঠান:{' '}
            {receiveNumber ? (
              <b className="font-mono text-slate-900">{receiveNumber}</b>
            ) : (
              <span className="text-slate-500">(Host এখনো {providerName} নম্বর সেট করেননি)</span>
            )}
          </li>
          <li>
            Reference/Note-এ exam name লিখুন: <b>{exam.title}</b>
          </li>
          <li>
            পেমেন্টের পর <b>{provider === 'bkash' ? 'TrxID' : 'Issue Tracker ID'}</b> + আপনার{' '}
            {providerName} নম্বর নিচে দিন।
          </li>
        </ol>
        {paymentInstructions && (
          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-white p-2 text-[11px] text-slate-600">
            {paymentInstructions}
          </p>
        )}
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">আপনার {providerName} নম্বর</label>
          <input
            value={senderPhone}
            onChange={(e) => setSenderPhone(e.target.value)}
            placeholder="01XXXXXXXXX"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm"
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Transaction ID {provider === 'bkash' ? '(TrxID)' : '(Issue Tracker ID)'}
          </label>
          <input
            value={transactionId}
            onChange={(e) => setTransactionId(e.target.value)}
            placeholder={provider === 'bkash' ? 'যেমন: 9H7XXXXXYZ' : 'যেমন: B3XXXXX'}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm"
            required
          />
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</div>}
        {info && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">{info}</div>}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 py-3 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
          {submitting ? 'সাবমিট হচ্ছে…' : `Pay ৳${price} & Unlock`}
        </button>
      </form>

      {/* Status polling hint */}
      {submitted && !error && (
        <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600">
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
          স্বয়ংক্রিয়ভাবে check করা হচ্ছে… verified হলেই পরীক্ষা শুরু হবে।
        </div>
      )}

      {/* My payments */}
      {myPayments.length > 0 && (
        <div className="space-y-1.5 border-t border-slate-100 pt-3">
          <div className="text-xs font-semibold text-slate-700">আমার payments</div>
          {myPayments.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
              <span className="font-mono text-slate-600">{p.transactionId}</span>
              <span className="flex items-center gap-1.5">
                <span className="text-slate-500">৳{p.amountTaka}</span>
                {p.status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                  </span>
                ) : p.status === 'rejected' ? (
                  <span className="font-semibold text-red-600">Rejected</span>
                ) : (
                  <span className="font-semibold text-amber-600">Pending</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
