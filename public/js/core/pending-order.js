/**
 * A checkout saved in this browser holds a Razorpay order for a fixed amount. When today's price is
 * different (the price or the comeback offer changed since), that order must not be reused, or
 * Razorpay would charge the old amount. Before a new order is made, the builder asks the server
 * about the old one (GET /api/gifts/:id/owner, which checks with Razorpay) and this turns the
 * answer into what to do:
 *   'paid'     the old order was paid after all: finish that gift, never charge again
 *   'replace'  nothing was paid on it, or that gift is closed: make a new order at today's price
 *   'wait'     Razorpay could not confirm it unpaid: ask the buyer to try again later
 * `status` is the owner status response, or { status: 'missing' } when the server answered 404
 * (it only deletes an unpaid checkout after Razorpay confirmed nothing was paid).
 */
const CLOSED = new Set(['expired', 'deleted', 'revoked', 'missing']);

export function staleOrderAction(status) {
  if (!status || typeof status !== 'object') return 'wait';
  if (status.status === 'active') return status.url ? 'paid' : 'wait';
  if (status.status === 'pending') return status.orderState === 'unpaid' ? 'replace' : 'wait';
  return CLOSED.has(status.status) ? 'replace' : 'wait';
}
