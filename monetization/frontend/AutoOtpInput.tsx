import React, { useRef, useState, useEffect } from 'react';
import { useWebOtp } from './useWebOtp';

export interface AutoOtpInputProps {
  length?: number;
  onChange?: (pin: string) => void;
  onComplete?: (pin: string) => void;
  disabled?: boolean;
  showDetectionBadge?: boolean;
  className?: string;
  autoFocus?: boolean;
}

/**
 * Cases OTP + auto-remplissage SMS (WebOTP Android / autocomplete one-time-code).
 */
export const AutoOtpInput: React.FC<AutoOtpInputProps> = ({
  length = 6,
  onChange,
  onComplete,
  disabled = false,
  showDetectionBadge = true,
  className = '',
  autoFocus = true,
}) => {
  const [digits, setDigits] = useState<string[]>(() => Array(length).fill(''));
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [isAutoFilled, setIsAutoFilled] = useState(false);

  const applyOtp = (rawOtp: string) => {
    const cleaned = rawOtp.replace(/\D/g, '').slice(0, length);
    if (!cleaned) return;
    const next = Array(length).fill('');
    for (let i = 0; i < cleaned.length; i++) next[i] = cleaned[i];
    setDigits(next);
    setIsAutoFilled(true);
    const full = next.join('');
    onChange?.(full);
    inputRefs.current[Math.min(cleaned.length, length - 1)]?.focus();
    if (cleaned.length === length) onComplete?.(full);
    setTimeout(() => setIsAutoFilled(false), 2000);
  };

  const { isSupported, isListening } = useWebOtp({
    autoStart: true,
    onOtpReceived: applyOtp,
  });

  useEffect(() => {
    setDigits(Array(length).fill(''));
  }, [length]);

  useEffect(() => {
    if (autoFocus && !disabled) inputRefs.current[0]?.focus();
  }, [autoFocus, disabled]);

  const handleInputChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const lastChar = e.target.value.slice(-1).replace(/\D/g, '');
    const next = [...digits];
    next[index] = lastChar;
    setDigits(next);
    const pin = next.join('');
    onChange?.(pin);
    if (lastChar && index < length - 1) inputRefs.current[index + 1]?.focus();
    if (next.every((d) => d !== '')) onComplete?.(pin);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
      onChange?.(next.join(''));
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div className={`jmu-otp ${className}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      {showDetectionBadge && (
        <div style={{ fontSize: 12, color: '#64748b' }}>
          {isSupported && isListening
            ? 'Écoute SMS active — le code se remplit automatiquement'
            : isSupported
              ? 'Auto-détection OTP prête'
              : 'Saisie manuelle (WebOTP non supporté sur ce navigateur)'}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            disabled={disabled}
            onChange={(e) => handleInputChange(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={(e) => {
              e.preventDefault();
              applyOtp(e.clipboardData.getData('text'));
            }}
            style={{
              width: 44,
              height: 52,
              textAlign: 'center',
              fontSize: 20,
              fontFamily: 'ui-monospace, monospace',
              fontWeight: 700,
              borderRadius: 8,
              border: `2px solid ${isAutoFilled ? '#22d3ee' : digit ? '#10b981' : '#334155'}`,
              background: '#0f172a',
              color: '#e2e8f0',
            }}
          />
        ))}
      </div>
      <p style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', margin: 0 }}>
        Sur Android Chrome, le SMS OTP se charge automatiquement dans ces cases.
      </p>
    </div>
  );
};

export default AutoOtpInput;
