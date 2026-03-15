export interface PaymentEvent {
  from: string;
  to: string;
  amount: string;
  skill: string;
  timestamp: string;
}

export const paymentLog: PaymentEvent[] = [];

export function logPayment(from: string, to: string, amount: string, skill: string) {
  const event: PaymentEvent = {
    from,
    to,
    amount,
    skill,
    timestamp: new Date().toISOString(),
  };
  paymentLog.push(event);
  console.log(`  [PAYMENT] ${from} -> ${to} | ${amount} | ${skill}`);
  return event;
}

export function getPaymentStats() {
  const total = paymentLog.length;
  const totalValue = paymentLog.reduce((sum, p) => {
    const cents = parseFloat(p.amount.replace('$', ''));
    return sum + cents;
  }, 0);
  return {
    totalPayments: total,
    totalValue: `$${totalValue.toFixed(2)}`,
    payments: paymentLog,
  };
}
