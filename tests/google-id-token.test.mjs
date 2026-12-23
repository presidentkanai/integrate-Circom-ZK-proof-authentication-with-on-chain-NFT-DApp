// Google の ID トークンの検証（src/lib/googleIdToken.ts）と、所有者IDの計算（src/lib/ownerId.ts）の動作確認。
//   使い方（リポジトリのルートで）: npm run test:google
// 本物の Google の鍵は使えないので、その場で作った RSA 鍵で署名したトークンと、その公開鍵（JWKS）で確かめる。
import { buildPoseidon } from "circomlibjs";
import { verifyGoogleIdToken, GOOGLE_JWKS_URL } from "../src/lib/googleIdToken.ts";
import { hashOwnerId, ownerIdAttributes, randomSalt, readOwnerIdRecord, stringToField } from "../src/lib/ownerId.ts";

const CLIENT_ID = "1234567890-test.apps.googleusercontent.com";
const NOW = 1_800_000_000; // 固定の「現在時刻」（UNIX 秒）

const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const algorithm = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
async function newKey(kid) {
  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { kid, privateKey: pair.privateKey, jwk: { ...jwk, kid, use: "sig", alg: "RS256" } };
}
async function sign(key, payload, header = {}) {
  const head = b64url(JSON.stringify({ alg: "RS256", kid: key.kid, typ: "JWT", ...header }));
  const body = b64url(JSON.stringify(payload));
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(signature))}`;
}

const google = await newKey("key-1");
const attacker = await newKey("key-1"); // 同じ kid を名乗る別の鍵
const jwks = { keys: [google.jwk] };
const options = { fetchJwks: async () => jwks, nowMs: NOW * 1000 };
const claims = { iss: "https://accounts.google.com", aud: CLIENT_ID, sub: "104857600123456789012", email: "owner@example.com", name: "Owner", iat: NOW - 10, exp: NOW + 3600 };

let failed = 0;
function check(label, pass) {
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}`);
}
async function rejects(label, token, clientId = CLIENT_ID, opts = options) {
  let message = "";
  try {
    await verifyGoogleIdToken(token, clientId, opts);
  } catch (error) {
    message = error.message;
  }
  check(`${label} → 拒否（${message || "通ってしまった"}）`, message !== "");
}

console.log("-- ID トークンの検証");
const good = await sign(google, claims);
const identity = await verifyGoogleIdToken(good, CLIENT_ID, options);
check("正しいトークンからアカウントID（sub）を取り出せる", identity.sub === claims.sub && identity.email === claims.email && identity.exp === claims.exp);
check("発行者が accounts.google.com（https なし）でも通る", (await verifyGoogleIdToken(await sign(google, { ...claims, iss: "accounts.google.com" }), CLIENT_ID, options)).sub === claims.sub);

const [h, , s] = good.split(".");
await rejects("中身（sub）を書き換えたトークン", `${h}.${b64url(JSON.stringify({ ...claims, sub: "999" }))}.${s}`);
await rejects("別の鍵で署名したトークン", await sign(attacker, claims));
await rejects("宛先（aud）が別のアプリ", await sign(google, { ...claims, aud: "other-app.apps.googleusercontent.com" }));
await rejects("発行者（iss）が Google ではない", await sign(google, { ...claims, iss: "https://accounts.example.com" }));
await rejects("有効期限切れ", await sign(google, { ...claims, exp: NOW - 3600 }));
await rejects("アカウントID（sub）が無い", await sign(google, { ...claims, sub: undefined }));
await rejects("署名方式が RS256 ではない（alg: none）", `${b64url(JSON.stringify({ alg: "none", kid: "key-1" }))}.${good.split(".")[1]}.`);
await rejects("公開鍵の一覧に無い kid", await sign({ ...google, kid: "unknown" }, claims));
await rejects("形式が JWT ではない", "not-a-jwt");
await rejects("クライアントIDが未設定", good, "");

console.log("\n-- 所有者IDの計算");
const poseidon = await buildPoseidon();
const salt = randomSalt();
const hash = hashOwnerId(poseidon, claims.sub, salt);
const expected = poseidon.F.toString(poseidon([BigInt(stringToField(poseidon, claims.sub)), BigInt(salt)]));
check("ハッシュは Poseidon(アカウントID, salt)", hash === expected);
check("salt は 248 ビット以内の乱数で、毎回変わる", BigInt(salt) < (BigInt(1) << BigInt(248)) && randomSalt() !== salt);
const metadata = { attributes: [{ trait_type: "Owner Name", value: "大輔" }, ...ownerIdAttributes({ hash, salt })] };
const record = readOwnerIdRecord(metadata);
check("メタデータから Owner ID Hash と Owner ID Salt を読める", record?.hash === hash && record?.salt === salt);
check("属性が無いメタデータは null", readOwnerIdRecord({ attributes: [{ trait_type: "Owner Name", value: "大輔" }] }) === null);
check("数値でない値は null", readOwnerIdRecord({ attributes: [{ trait_type: "Owner ID Hash", value: "abc" }, { trait_type: "Owner ID Salt", value: "1" }] }) === null);

console.log("\n-- Google の公開鍵（ネットワークが使えるときだけ）");
try {
  const live = await (await fetch(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(10000) })).json();
  check(`Google の公開鍵を取得できる（${live.keys.length} 個、すべて RSA で kid つき）`, live.keys.length > 0 && live.keys.every((k) => k.kty === "RSA" && k.kid && k.n && k.e));
} catch (error) {
  console.log(`SKIP  取得できませんでした（${error.message}）`);
}

console.log(failed === 0 ? "\nすべて成功" : `\n${failed} 件失敗`);
process.exit(failed === 0 ? 0 : 1);
