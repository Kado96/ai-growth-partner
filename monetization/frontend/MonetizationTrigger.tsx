import React, { useState } from 'react';
import { MonetizationModal, type MonetizationModalProps } from './MonetizationModal';
import type { MonetizationOffer } from './types';

export interface MonetizationTriggerProps
  extends Omit<MonetizationModalProps, 'open' | 'onClose'> {
  label?: string;
  offer?: MonetizationOffer | null;
  className?: string;
  buttonClassName?: string;
  /** Ouvrir automatiquement si ?monetization=waiting */
  autoOpenOnReturn?: boolean;
}

/**
 * Bouton + modale monétisation (produit ou abonnement).
 */
export const MonetizationTrigger: React.FC<MonetizationTriggerProps> = ({
  label,
  offer,
  className = '',
  buttonClassName = '',
  autoOpenOnReturn = true,
  ...modalProps
}) => {
  const [open, setOpen] = useState(() => {
    if (!autoOpenOnReturn || typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('monetization') === 'waiting' || Boolean(localStorage.getItem('pending_txn_id'));
  });

  const price = offer ? `${offer.price} ${offer.currency || 'BIF'}` : '';
  const text = label || (offer ? `Acheter · ${price}` : 'Payer');

  return (
    <div className={className}>
      <button type="button" className={buttonClassName} onClick={() => setOpen(true)}>
        {text}
      </button>
      <MonetizationModal
        {...modalProps}
        offer={offer}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
};

export default MonetizationTrigger;
