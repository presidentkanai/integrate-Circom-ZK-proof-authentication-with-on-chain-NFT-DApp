// 回路と、DApp が読み込む wasm / zkey の動作確認。
//   使い方（リポジトリのルートで）: node circuits/test.mjs
import { buildPoseidon } from "circomlibjs";
import * as snarkjs from "snarkjs";
import fs from "fs";

const WASM = "public/zk/owner_verifier.wasm";
const ZKEY = "public/zk/owner_verifier_final.zkey";
const vkey = JSON.parse(fs.readFileSync("circuits/verification_key.json", "utf8"));

// アカウントID（Google アカウントなど）で確認する回路
const ID_WASM = "public/zk/owner_id_verifier.wasm";
const ID_ZKEY = "public/zk/owner_id_verifier_final.zkey";
const ID_VKEY_FILE = "circuits/owner_id_verification_key.json";
const ID_VKEY_PUBLIC = "public/zk/owner_id_verification_key.json";
const idVkey = JSON.parse(fs.readFileSync(ID_VKEY_FILE, "utf8"));

// src/pages/index.tsx と同じ変換（氏名 → UTF-8 バイト列 → 有限体の要素）
const poseidon = await buildPoseidon();
function nameToField(nameStr) {
  const bytes = new TextEncoder().encode(nameStr.trim());
  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) num = (num << BigInt(8)) + BigInt(bytes[i]);
  return poseidon.F.toString(poseidon.F.e(num));
}
const hashName = (nameStr) => poseidon.F.toString(poseidon([BigInt(nameToField(nameStr))]));

// src/lib/ownerId.ts と同じ変換（アカウントID → 有限体の要素、Poseidon(アカウントID, salt)）
const hashOwnerId = (accountId, salt) => poseidon.F.toString(poseidon([BigInt(nameToField(accountId)), BigInt(salt)]));
function randomSalt() {
  let num = BigInt(0);
  for (const byte of crypto.getRandomValues(new Uint8Array(31))) num = (num << BigInt(8)) + BigInt(byte);
  return num.toString();
}

async function prove(input, wasm = WASM, zkey = ZKEY, key = vkey) {
  try {
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasm, zkey);
    return { ok: await snarkjs.groth16.verify(key, publicSignals, proof), publicSignals };
  } catch {
    return { ok: false };
  }
}
const proveId = (input) => prove(input, ID_WASM, ID_ZKEY, idVkey);

const silence = console.error;
console.error = () => {};

let failed = 0;
function check(label, actual, expected) {
  const pass = actual === expected;
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}`);
}

for (const owner of ["大輔", "遠雷 琥珀", "ランドカルリジオン", "Taro Yamada", "とても長い名前の所有者さんでも正しく動くことを確かめる"]) {
  const ownerNameHash = hashName(owner);
  const good = await prove({ name: nameToField(owner), ownerNameHash });
  check(`正しい氏名で証明が通る（${owner}）`, good.ok, true);
  check(`  公開値は ownerNameHash のみ`, good.ok && good.publicSignals.length === 1 && good.publicSignals[0] === ownerNameHash, true);
  check(`  違う氏名は拒否される`, (await prove({ name: nameToField(owner + "x"), ownerNameHash })).ok, false);
  check(`  公開ハッシュをそのまま入れても拒否される`, (await prove({ name: ownerNameHash, ownerNameHash })).ok, false);
}

console.log("\n-- アカウントIDの回路（owner_id_verifier）");
check("DApp が配る検証鍵は、回路の検証鍵と同じ", fs.readFileSync(ID_VKEY_PUBLIC, "utf8"), fs.readFileSync(ID_VKEY_FILE, "utf8"));
for (const accountId of ["104857600123456789012", "117222333444555666777", "user-id-with-letters_ABC.xyz"]) {
  const salt = randomSalt();
  const ownerIdHash = hashOwnerId(accountId, salt);
  const good = await proveId({ accountId: nameToField(accountId), salt, ownerIdHash });
  check(`正しいアカウントIDで証明が通る（${accountId}）`, good.ok, true);
  check(`  公開値は salt と ownerIdHash のみ`, good.ok && good.publicSignals.length === 2 && good.publicSignals[0] === salt && good.publicSignals[1] === ownerIdHash, true);
  check(`  違うアカウントIDは拒否される`, (await proveId({ accountId: nameToField(accountId + "1"), salt, ownerIdHash })).ok, false);
  check(`  違う salt では拒否される`, (await proveId({ accountId: nameToField(accountId), salt: randomSalt(), ownerIdHash })).ok, false);
  check(`  公開ハッシュをそのまま入れても拒否される`, (await proveId({ accountId: ownerIdHash, salt, ownerIdHash })).ok, false);
  check(`  同じアカウントでも、salt が違えばハッシュは別になる`, hashOwnerId(accountId, randomSalt()) !== ownerIdHash, true);
}

console.error = silence;
console.log(failed === 0 ? "\nすべて成功" : `\n${failed} 件失敗`);
process.exit(failed === 0 ? 0 : 1);
