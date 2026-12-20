import { useState } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { extractApiError } from '../services/api'
import { createPaymentOrder, verifyRazorpayPayment } from '../services/final'

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function RazorpayPayButton({
  enrollmentId,
  amount,
  installmentLabel = 'Installment',
  extraLessonQty = null,
  label = 'Pay with Razorpay (Test Mode)',
  className = '',
  disabled = false,
  onSuccess,
}) {
  const [loading, setLoading] = useState(false)

  const handlePay = async () => {
    const numeric = Number(amount)
    if (!enrollmentId || !numeric || numeric <= 0) {
      toast.error('Enter a valid payment amount greater than zero.')
      return
    }
    setLoading(true)
    try {
      const ok = await loadRazorpayScript()
      if (!ok) {
        toast.error('Unable to load Razorpay Checkout script. Check your internet connection.')
        setLoading(false)
        return
      }
      const order = await createPaymentOrder({
        enrollment_id: enrollmentId,
        amount: numeric.toFixed(2),
        installment_label: installmentLabel,
        extra_lesson_qty: extraLessonQty,
      })

      const rzp = new window.Razorpay({
        key: order.razorpay_key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'FirstGear Driving School',
        description: `${order.description} [TEST MODE]`,
        order_id: order.razorpay_order_id,
        prefill: {
          name: order.learner_name || '',
          email: order.learner_email || '',
          contact: order.learner_phone || '',
        },
        theme: { color: '#2563eb' },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            })
            toast.success(`Payment verified (TEST MODE): ₹${Number(verified.amount).toFixed(2)}`)
            onSuccess?.(verified)
          } catch (err) {
            toast.error(extractApiError(err, 'Payment verification failed on server.'))
          } finally {
            setLoading(false)
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false)
            toast.info('Razorpay checkout dismissed.')
          },
        },
      })
      rzp.on('payment.failed', (resp) => {
        setLoading(false)
        toast.error(resp?.error?.description || 'Payment failed in Razorpay Test Mode.')
      })
      rzp.open()
    } catch (err) {
      setLoading(false)
      toast.error(extractApiError(err, 'Failed to initiate Razorpay order.'))
    }
  }

  return (
    <button
      type="button"
      onClick={handlePay}
      disabled={disabled || loading}
      className={
        className ||
        'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50'
      }
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
      {label}
    </button>
  )
}
