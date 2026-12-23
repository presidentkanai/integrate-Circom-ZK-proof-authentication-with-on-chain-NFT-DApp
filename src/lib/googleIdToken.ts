// Google ログインで受け取る ID トークン（JWT）を、ブラウザの中で確かめる。
//
// 確かめること:
//   1. Google の公開鍵で署名が正しい（RS256）
//   2. 発行者（iss）が Google
//   3. 宛先（aud）がこのアプリのクライアントID
//   4. 有効期限（exp）が切れていない
// すべて通ったときだけ、アカウントID（sub）を返す。sub はアカウントごとに固定で、再利用されない。

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const CLOCK_SKEW_SECONDS = 60;

export interface GoogleIdentity {
  sub: string; // アカウントID。回路の秘密入力にする
  email?: string;
  name?: string;
  exp: number; // 有効期限（UNIX 秒）
}

export interface VerifyOptions {
  fetchJwks?: () => Promise<{ keys: any[] }>;
  nowMs?: number;
}

function base64UrlToBytes(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJson(part: string): any {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
  } catch {
    throw new Error('ID トークンの形式が正しくありません。');
  }
}

async function fetchGoogleJwks(): Promise<{ keys: any[] }> {
  const response = await fetch(GOOGLE_JWKS_URL);
  if (!response.ok) throw new Error('Google の公開鍵を取得できませんでした。');
  return response.json();
}

export async function verifyGoogleIdToken(idToken: string, clientId: string, options: VerifyOptions = {}): Promise<GoogleIdentity> {
  if (!clientId) throw new Error('Google のクライアントIDが設定されていません。');
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('ID トークンの形式が正しくありません。');
  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeJson(headerPart);
  const payload = decodeJson(payloadPart);

  // 1. 署名
  if (header.alg !== 'RS256' || !header.kid) throw new Error('ID トークンの署名方式に対応していません。');
  const jwks = await (options.fetchJwks ?? fetchGoogleJwks)();
  const jwk = (jwks.keys || []).find((key: any) => key.kid === header.kid && key.kty === 'RSA');
  if (!jwk) throw new Error('ID トークンに対応する Google の公開鍵が見つかりません。');
  const key = await globalThis.crypto.subtle.importKey(
    'jwk',
    { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signed = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const valid = await globalThis.crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64UrlToBytes(signaturePart), signed);
  if (!valid) throw new Error('ID トークンの署名を確認できませんでした。');

  // 2〜4. 発行者・宛先・期限
  if (!GOOGLE_ISSUERS.includes(payload.iss)) throw new Error('ID トークンの発行者が Google ではありません。');
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(clientId)) throw new Error('ID トークンの宛先が、このアプリではありません。');
  const now = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS < now) throw new Error('ID トークンの有効期限が切れています。もう一度ログインしてください。');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('ID トークンにアカウントIDがありません。');

  return { sub: payload.sub, email: payload.email, name: payload.name, exp: payload.exp };
}
