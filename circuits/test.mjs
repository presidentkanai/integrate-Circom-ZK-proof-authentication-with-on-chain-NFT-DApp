// 回路と、DApp が読み込む wasm / zkey の動作確認。
//   使い方（リポジトリのルートで）: node circuits/test.mjs
import { buildPoseidon } from "circomlibjs";
import * as snarkjs from "snarkjs";
import fs from "fs";

const WASM = "public/zk/owner_verifier.wasm";
const ZKEY = "public/zk/owner_verifier_final.zkey";
const vkey = JSON.parse(fs.readFileSync("circuits/verification_key.json", "utf8"));

// src/pages/index.tsx と同じ変換（氏名 → UTF-8 バイト列 → 有限体の要素）
const poseidon = await buildPoseidon();
function nameToField(nameStr) {
  const bytes = new TextEncoder().encode(nameStr.trim());
  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) num = (num << BigInt(8)) + BigInt(bytes[i]);
  return poseidon.F.toString(poseidon.F.e(num));
}
const hashName = (nameStr) => poseidon.F.toString(poseidon([BigInt(nameToField(nameStr))]));

async function prove(input) {
  try {
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, WASM, ZKEY);
    return { ok: await snarkjs.groth16.verify(vkey, publicSignals, proof), publicSignals };
  } catch {
    return { ok: false };
  }
}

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

console.error = silence;
console.log(failed === 0 ? "\nすべて成功" : `\n${failed} 件失敗`);
process.exit(failed === 0 ? 0 : 1);
