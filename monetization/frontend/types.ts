export type OfferType = 'product' | 'subscription';

export interface MonetizationOffer {
  id: string;
  type: OfferType;
  code: string;
  name: string;
  description?: string;
  price: number;
  currency?: string;
  durationDays?: number;
  features?: string[] | Record<string, unknown>;
  downloadUrl?: string | null;
  isActive?: boolean;
  contactOnly?: boolean;
}

export type MonetizationStep = 'email' | 'redirecting' | 'waiting' | 'success' | 'failure' | 'timeout';

export interface MonetizationCheckoutResult {
  success: boolean;
  free?: boolean;
  transactionId?: string;
  redirectUrl?: string;
  checkoutFormData?: Record<string, string>;
  subscription?: unknown;
  offer?: MonetizationOffer;
  error?: string;
  downloadUrl?: string;
}
