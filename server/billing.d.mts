export function isLiveChargesAllowed(env?: Record<string, string | undefined>): boolean;
export function isLiveChargesExplicitlyApproved(env?: Record<string, string | undefined>): boolean;
export function computePlanExpiryIso(
  billingCycle: string,
  currentExpiresAtOrDate?: string | Date | null
): string;
export function createGatewayCheckout(params: {
  householdId: string;
  userEmail?: string;
  tier: string;
  billingCycle: string;
  currency: string;
  gstNumber?: string;
  promoCode?: string;
  baseUrl?: string;
  env?: Record<string, string | undefined>;
}): Promise<Record<string, unknown>>;
export function createGatewayRefund(params: {
  provider: string;
  paymentId: string;
  amountMinor?: number;
  invoiceId?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; refundId?: string | null; error?: string }>;
export function computeHmacHex(payload: string, secret: string): string;
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean;
export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  secret: string;
}): boolean;
export function verifyStripeWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string;
  secret: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): boolean;
