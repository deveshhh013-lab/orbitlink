const TOKEN_KEY = 'orbitlink_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function subscribeWithRazorpay(planId, user, billingCycle = 'intro') {
  const order = await api('/api/plans/create-order', {
    method: 'POST',
    body: JSON.stringify({ plan_id: planId, billing_cycle: billingCycle }),
  });

  if (order.mode === 'live' && order.amount_inr > 0) {
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      throw new Error('Could not load Razorpay SDK');
    }
    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: order.key_id,
        amount: order.amount_inr * 100,
        currency: 'INR',
        name: 'OrbitLink Subscription',
        description: `${order.plan_name} (Platform Owner Razorpay)`,
        order_id: order.order_id,
        prefill: { name: user?.full_name || '', email: user?.email || '', contact: user?.phone || '' },
        theme: { color: '#6366F1' },
        modal: { ondismiss: () => reject(new Error('Payment cancelled before completion.')) },
        handler: async (resp) => {
          try {
            const sub = await api('/api/plans/subscribe', {
              method: 'POST',
              body: JSON.stringify({
                plan_id: planId,
                billing_cycle: billingCycle,
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
                mode: 'live',
              }),
            });
            resolve(sub);
          } catch (err) {
            reject(err);
          }
        },
      });
      rzp.open();
    });
  }

  return api('/api/plans/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      plan_id: planId,
      billing_cycle: billingCycle,
      razorpay_order_id: order.order_id,
      razorpay_payment_id: `pay_plan_sandbox_${Date.now()}`,
      mode: order.mode === 'free' ? 'free' : 'sandbox',
    }),
  });
}
