/**
 * What the buyer pays: the list price, the comeback offer or a coupon, whichever is lower. The two
 * discounts never stack, and a tie goes to the coupon (the buyer typed it on purpose).
 *
 * The server has the same function (server/coupons.js priceFor) and it alone decides the amount
 * charged; this copy only paints the pay sheet. tests/unit/coupon-pricing.test.mjs checks that the
 * two agree. Pure, with no DOM, so Node can import it.
 *
 *   priceInr    the list price (PRICE_INR)
 *   exitOffInr  the comeback offer's ₹ off (EXIT_DISCOUNT_INR; 0 = off)
 *   exit        this buyer has unlocked the comeback offer
 *   coupon      null | { code, kind: 'flat' | 'free', amountInr }
 * -> { amountInr, applied: null | 'exit' | 'coupon', offInr, coupon: null | { code, kind } }
 */
export function priceFor({ priceInr, exitOffInr = 0, exit = false, coupon = null }) {
  const exitOk = exit && exitOffInr > 0 && exitOffInr < priceInr;
  const exitPrice = exitOk ? priceInr - exitOffInr : priceInr;
  if (coupon) {
    // A flat coupon never reaches ₹0 (Razorpay's minimum is ₹1): only a free coupon does.
    const couponPrice = coupon.kind === 'free' ? 0 : Math.max(1, priceInr - Math.max(0, Math.round(coupon.amountInr)));
    if (couponPrice <= exitPrice) {
      return { amountInr: couponPrice, applied: 'coupon', offInr: priceInr - couponPrice, coupon: { code: coupon.code, kind: coupon.kind } };
    }
  }
  if (exitOk) return { amountInr: exitPrice, applied: 'exit', offInr: exitOffInr, coupon: null };
  return { amountInr: priceInr, applied: null, offInr: 0, coupon: null };
}
