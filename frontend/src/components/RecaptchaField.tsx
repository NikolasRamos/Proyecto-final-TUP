import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { recaptchaSiteKey } from "../auth/recaptcha";

const siteKey = recaptchaSiteKey;

const scriptId = "tornex-recaptcha-script";
const loadCallback = "__tornexRecaptchaLoaded";
const loadError = "No pudimos cargar la verificación. Recargá la página.";

interface WidgetOptions {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
}

interface RecaptchaApi {
  render(container: HTMLElement, options: WidgetOptions): number;
  reset(widgetId?: number): void;
  getResponse(widgetId?: number): string;
}

declare global {
  interface Window {
    grecaptcha?: RecaptchaApi;
    __tornexRecaptchaLoaded?: () => void;
  }
}

let loader: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.grecaptcha) return Promise.resolve();
  if (loader) return loader;

  loader = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(scriptId);

    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          loader = null;
          reject(new Error(loadError));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = `https://www.google.com/recaptcha/api.js?onload=${loadCallback}&render=explicit`;
    script.async = true;
    script.defer = true;
    window[loadCallback] = () => resolve();
    script.onerror = () => {
      script.remove();
      loader = null;
      reject(new Error(loadError));
    };
    document.head.appendChild(script);
  });

  return loader;
}

export interface RecaptchaFieldHandle {
  reset(): void;
}

interface RecaptchaFieldProps {
  id: string;
  onTokenChange(token: string): void;
}

const RecaptchaField = forwardRef<RecaptchaFieldHandle, RecaptchaFieldProps>(
  function RecaptchaField({ id, onTokenChange }, ref) {
    const container = useRef<HTMLDivElement>(null);
    const widgetId = useRef<number | undefined>(undefined);
    const onChange = useRef(onTokenChange);
    onChange.current = onTokenChange;
    const [error, setError] = useState<string | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        reset() {
          setError(null);
          onChange.current("");
          if (widgetId.current !== undefined) {
            window.grecaptcha?.reset(widgetId.current);
          }
        },
      }),
      [],
    );

    useEffect(() => {
      if (!siteKey) return;
      let active = true;

      void loadScript()
        .then(() => {
          if (!active || !container.current || !window.grecaptcha) return;
          if (widgetId.current !== undefined) return;

          widgetId.current = window.grecaptcha.render(container.current, {
            sitekey: siteKey,
            callback: (token) => {
              if (!active) return;
              setError(null);
              onChange.current(token);
            },
            "expired-callback": () => {
              if (active) onChange.current("");
            },
            "error-callback": () => {
              if (!active) return;
              onChange.current("");
              setError(loadError);
            },
          });
        })
        .catch(() => {
          if (!active) return;
          onChange.current("");
          setError(loadError);
        });

      return () => {
        active = false;
      };
    }, []);

    if (!siteKey) return null;

    return (
      <div className="form-field recaptcha-field">
        <span className="field-hint" id={`${id}-label`}>
          Verificación de seguridad
        </span>
        <div ref={container} aria-labelledby={`${id}-label`} />
        {error && (
          <p className="form-feedback feedback-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

export default RecaptchaField;
