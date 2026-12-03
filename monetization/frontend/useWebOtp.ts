import { useState, useEffect, useCallback, useRef } from 'react';

interface OTPCredential extends Credential {
  code: string;
}

export interface WebOtpOptions {
  autoStart?: boolean;
  onOtpReceived?: (code: string) => void;
}

export interface WebOtpState {
  otp: string;
  isSupported: boolean;
  isListening: boolean;
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
}

/**
 * Écoute SMS OTP via WebOTP (Android Chrome).
 * Le SMS doit contenir le domaine du site pour l'auto-remplissage.
 */
export function useWebOtp(options: WebOtpOptions = {}): WebOtpState {
  const { autoStart = true, onOtpReceived } = options;
  const [otp, setOtp] = useState('');
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const callbackRef = useRef(onOtpReceived);

  useEffect(() => {
    callbackRef.current = onOtpReceived;
  }, [onOtpReceived]);

  useEffect(() => {
    const supported =
      typeof window !== 'undefined' &&
      'OTPCredential' in window &&
      typeof navigator !== 'undefined' &&
      'credentials' in navigator &&
      typeof navigator.credentials.get === 'function';
    setIsSupported(supported);
  }, []);

  const stopListening = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    if (typeof window === 'undefined' || !('OTPCredential' in window) || !navigator.credentials) {
      return;
    }
    if (abortControllerRef.current) abortControllerRef.current.abort();

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    setIsListening(true);
    setError(null);

    try {
      const content = (await navigator.credentials.get({
        // @ts-expect-error WebOTP otp transport
        otp: { transport: ['sms'] },
        signal: abortController.signal,
      })) as OTPCredential | null;

      if (content?.code) {
        const cleaned = content.code.trim();
        setOtp(cleaned);
        callbackRef.current?.(cleaned);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setError(err.message);
      }
    } finally {
      setIsListening(false);
    }
  }, []);

  useEffect(() => {
    if (autoStart && isSupported) startListening();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [autoStart, isSupported, startListening]);

  return { otp, isSupported, isListening, error, startListening, stopListening };
}
