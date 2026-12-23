import { useEffect, useRef } from 'react';

// 「Google でログイン」ボタン（Google Identity Services）。
// ログインに成功すると、ID トークン（JWT）を onCredential に渡す。トークンの検証は呼び出し側で行う。

const SCRIPT_ID = 'google-identity-services';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

declare global {
  interface Window {
    google?: any;
  }
}

interface Props {
  clientId: string;
  onCredential: (idToken: string) => void;
  onError: (message: string) => void;
}

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('Google ログインの読み込みに失敗しました。')));
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

export default function GoogleSignInButton({ clientId, onCredential, onError }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  // 親が毎回新しい関数を渡しても、ボタンを作り直さないようにする
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };

  useEffect(() => {
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !holder.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response: { credential?: string }) => {
            if (response?.credential) handlers.current.onCredential(response.credential);
            else handlers.current.onError('Google からログイン情報を受け取れませんでした。');
          },
          auto_select: false,
          ux_mode: 'popup',
        });
        window.google.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: 'filled_blue',
          size: 'large',
          shape: 'pill',
          text: 'signin_with',
          locale: 'ja',
          width: 280,
        });
      })
      .catch((error: Error) => {
        if (!cancelled) handlers.current.onError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  return <div ref={holder} style={{ display: 'flex', justifyContent: 'center', minHeight: '44px' }} />;
}
