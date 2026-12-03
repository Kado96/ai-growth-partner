import React, { useCallback, useEffect, useState } from 'react';
import type { MonetizationOffer, MonetizationStep } from './types';
import { AutoOtpInput } from './AutoOtpInput';

export interface MonetizationModalProps {
  open: boolean;
  onClose: () => void;
  apiBaseUrl?: string;
  /** Offre fixe (produit ou plan). Sinon charge le catalogue. */
  offer?: MonetizationOffer | null;
  offerId?: string;
  /** Préremplir email */
  defaultEmail?: string;
  currency?: string;
  title?: string;
  /** Après succès AfriPay (download / abonnement actif) */
  onSuccess?: (payload: {
    transactionId?: string;
    downloadUrl?: string | null;
    offer?: MonetizationOffer | null;
    otp?: string;
  }) => void;
  onError?: (message: string) => void;
  /** Afficher champ OTP WebOTP pendant l'attente (défaut true) */
  enableOtpAutofill?: boolean;
  otpLength?: number;
  /** URL de retour après AfriPay (défaut: page courante + ?monetization=waiting) */
  returnPath?: string;
  className?: string;
}

function isValidEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

function submitAfriPayForm(redirectUrl: string, checkoutFormData: Record<string, string>) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = redirectUrl;
  Object.entries(checkoutFormData).forEach(([key, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value;
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
}

/**
 * Modale monétisation universelle :
 * email → AfriPay → retour → attente téléphone + OTP auto (WebOTP) → succès.
 */
export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  open,
  onClose,
  apiBaseUrl = '/api',
  offer: offerProp = null,
  offerId,
  defaultEmail = '',
  currency = 'BIF',
  title,
  onSuccess,
  onError,
  enableOtpAutofill = true,
  otpLength = 6,
  returnPath,
  className = '',
}) => {
  const base = apiBaseUrl.replace(/\/$/, '');
  const [offer, setOffer] = useState<MonetizationOffer | null>(offerProp);
  const [email, setEmail] = useState(defaultEmail);
  const [step, setStep] = useState<MonetizationStep>('email');
  const [message, setMessage] = useState('');
  const [txnId, setTxnId] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [loadingOffer, setLoadingOffer] = useState(false);

  const reset = useCallback(() => {
    setStep('email');
    setMessage('');
    setTxnId(null);
    setDownloadUrl(null);
    setOtp('');
  }, []);

  // Sync offre prop
  useEffect(() => {
    if (offerProp) setOffer(offerProp);
  }, [offerProp]);

  // Charger offre par id si besoin
  useEffect(() => {
    if (!open || offerProp || !offerId) return;
    let cancelled = false;
    setLoadingOffer(true);
    fetch(`${base}/monetization/offers/${encodeURIComponent(offerId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.offer) setOffer(data.offer);
      })
      .catch(() => {
        if (!cancelled) onError?.('Impossible de charger l’offre');
      })
      .finally(() => {
        if (!cancelled) setLoadingOffer(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, offerProp, offerId, base, onError]);

  // Au retour AfriPay : reprendre l'attente si pending_txn_id
  useEffect(() => {
    if (!open) return;
    const params = new URLSearchParams(window.location.search);
    const waiting =
      params.get('monetization') === 'waiting' ||
      params.get('token') ||
      params.get('client_token') ||
      localStorage.getItem('pending_txn_id');
    const pending = params.get('token') || params.get('client_token') || localStorage.getItem('pending_txn_id');
    if (waiting && pending) {
      setTxnId(pending);
      setStep('waiting');
      setMessage('Confirmez sur votre téléphone… Le code SMS se remplit automatiquement.');
      const savedEmail = localStorage.getItem('pending_email');
      if (savedEmail) setEmail(savedEmail);
    }
  }, [open]);

  // Polling statut paiement
  useEffect(() => {
    if (!open || step !== 'waiting' || !txnId) return;
    let done = false;
    let count = 0;
    const maxPolls = 120;

    const check = async () => {
      if (done) return true;
      try {
        const res = await fetch(`${base}/payment/${txnId}/status`);
        const data = await res.json();
        const status = String(data.status || '').toUpperCase();
        if (['SUCCESS', 'COMPLETED', 'PAID', 'CONFIRMED'].includes(status)) {
          done = true;
          setDownloadUrl(data.downloadUrl || null);
          if (data.downloadUrl) localStorage.setItem('afripay_download_url', data.downloadUrl);
          localStorage.removeItem('pending_txn_id');
          setStep('success');
          setMessage('Paiement validé.');
          onSuccess?.({
            transactionId: txnId,
            downloadUrl: data.downloadUrl || null,
            offer,
            otp: otp || undefined,
          });
          return true;
        }
        if (['FAILED', 'CANCELLED', 'EXPIRED', 'REJECTED'].includes(status)) {
          done = true;
          setStep('failure');
          setMessage(data.message || 'Paiement refusé ou annulé.');
          return true;
        }
      } catch {
        /* retry */
      }
      return false;
    };

    const timer = setInterval(async () => {
      if (await check()) {
        clearInterval(timer);
        return;
      }
      count += 1;
      if (count >= maxPolls && !done) {
        clearInterval(timer);
        setStep('timeout');
        setMessage('Délai dépassé. Si vous avez confirmé sur le téléphone, réessayez plus tard.');
      }
    }, 5000);

    check();
    return () => clearInterval(timer);
  }, [open, step, txnId, base, offer, onSuccess, otp]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setMessage('Adresse email invalide.');
      onError?.('Adresse email invalide.');
      return;
    }
    if (!offer) {
      setMessage('Aucune offre sélectionnée.');
      return;
    }

    setStep('redirecting');
    setMessage('Redirection vers AfriPay…');

    try {
      const origin = window.location.origin;
      const path = returnPath || `${window.location.pathname}?monetization=waiting`;
      const returnUrl = path.startsWith('http') ? path : `${origin}${path.startsWith('/') ? path : `/${path}`}`;

      const res = await fetch(`${base}/monetization/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          offerId: offer.id,
          offerCode: offer.code,
          email: trimmed,
          returnUrl,
          cancelUrl: `${origin}/paiement/echec`,
          backUrl: origin,
        }),
      });
      const data = await res.json();

      if (data.free && data.success) {
        setStep('success');
        setMessage('Abonnement gratuit activé.');
        onSuccess?.({ offer, transactionId: undefined, downloadUrl: null });
        return;
      }

      if (!res.ok || !data.success || !data.redirectUrl || !data.checkoutFormData) {
        throw new Error(data.error || "Impossible d'initialiser le paiement");
      }

      localStorage.setItem('pending_txn_id', data.transactionId);
      localStorage.setItem('pending_email', trimmed);
      localStorage.setItem('pending_offer_id', offer.id);
      setTxnId(data.transactionId);
      submitAfriPayForm(data.redirectUrl, data.checkoutFormData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur paiement';
      setStep('email');
      setMessage(msg);
      onError?.(msg);
    }
  };

  if (!open) return null;

  const priceLabel = offer
    ? `${offer.price} ${offer.currency || currency}${
        offer.type === 'subscription' && offer.durationDays ? ` / ${offer.durationDays}j` : ''
      }`
    : '';

  return (
    <div
      className={`jmu-overlay ${className}`}
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(2, 6, 23, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && step !== 'redirecting') onClose();
      }}
    >
      <div
        className="jmu-modal"
        style={{
          width: '100%',
          maxWidth: 420,
          background: '#0b1220',
          color: '#e2e8f0',
          borderRadius: 16,
          border: '1px solid #1e293b',
          padding: 24,
          boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {title || offer?.name || 'Paiement'}
            </h2>
            {offer && (
              <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8' }}>
                {offer.type === 'subscription' ? 'Abonnement' : 'Produit'} · {priceLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={step === 'redirecting'}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#94a3b8',
              fontSize: 22,
              cursor: 'pointer',
              lineHeight: 1,
            }}
            aria-label="Fermer"
          >
            ×
          </button>
        </div>

        {loadingOffer && <p style={{ fontSize: 13, color: '#94a3b8' }}>Chargement de l’offre…</p>}

        {step === 'email' && (
          <form onSubmit={handlePay} style={{ marginTop: 20, display: 'grid', gap: 12 }}>
            <label style={{ fontSize: 12, color: '#94a3b8' }}>
              Email {offer?.type === 'product' ? '(réception du produit)' : '(compte abonnement)'}
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.com"
                style={{
                  display: 'block',
                  width: '100%',
                  marginTop: 6,
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid #334155',
                  background: '#020617',
                  color: '#f8fafc',
                  boxSizing: 'border-box',
                }}
              />
            </label>
            {message && (
              <p style={{ margin: 0, fontSize: 12, color: '#f87171' }}>{message}</p>
            )}
            <button
              type="submit"
              disabled={!offer || loadingOffer}
              style={{
                marginTop: 4,
                padding: '14px 16px',
                borderRadius: 10,
                border: 'none',
                background: '#22c55e',
                color: '#052e16',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Payer {priceLabel} via AfriPay
            </button>
            <p style={{ margin: 0, fontSize: 11, color: '#64748b', lineHeight: 1.45 }}>
              LumiCash, EcoCash, Bancobu… Confirmation sur le téléphone. Au retour, le SMS OTP se
              remplit automatiquement sur cette page.
            </p>
          </form>
        )}

        {step === 'redirecting' && (
          <p style={{ marginTop: 24, fontSize: 14, color: '#94a3b8' }}>Redirection AfriPay…</p>
        )}

        {(step === 'waiting' || step === 'timeout') && (
          <div style={{ marginTop: 20, display: 'grid', gap: 16 }}>
            <p style={{ margin: 0, fontSize: 14, color: '#cbd5e1', lineHeight: 1.5 }}>
              {message || 'Confirmez le paiement sur votre téléphone…'}
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#94a3b8', lineHeight: 1.6 }}>
              <li>LumiCash — notification / *163# → PIN</li>
              <li>EcoCash — *444# ou push → PIN</li>
              <li>Bancobu / carte — OTP SMS (auto ci-dessous) ou app banque</li>
            </ul>
            {enableOtpAutofill && (
              <AutoOtpInput
                length={otpLength}
                onChange={setOtp}
                onComplete={(code) => setOtp(code)}
              />
            )}
            <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>Réf: {txnId}</p>
            {step === 'timeout' && (
              <button type="button" onClick={() => setStep('waiting')} style={{ padding: 10, borderRadius: 8 }}>
                Relancer l’attente
              </button>
            )}
          </div>
        )}

        {step === 'success' && (
          <div style={{ marginTop: 20, display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, color: '#4ade80', fontWeight: 600 }}>{message || 'Succès'}</p>
            {downloadUrl && (
              <a href={downloadUrl} target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>
                Télécharger le produit
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                reset();
                onClose();
              }}
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                border: 'none',
                background: '#1e293b',
                color: '#e2e8f0',
                cursor: 'pointer',
              }}
            >
              Fermer
            </button>
          </div>
        )}

        {step === 'failure' && (
          <div style={{ marginTop: 20, display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, color: '#f87171' }}>{message}</p>
            <button
              type="button"
              onClick={() => setStep('email')}
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                border: 'none',
                background: '#1e293b',
                color: '#e2e8f0',
                cursor: 'pointer',
              }}
            >
              Réessayer
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MonetizationModal;
