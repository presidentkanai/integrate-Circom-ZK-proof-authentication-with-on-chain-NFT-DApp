#!/usr/bin/env bash
# owner_verifier 回路をコンパイルし、DApp が読み込む wasm / zkey を作り直す。
#
#   使い方（リポジトリのルートで）:
#     npm install
#     bash circuits/build.sh
#
#   公開されている Powers of Tau ファイルを使う場合:
#     PTAU=/path/to/powersOfTau28_hez_final_10.ptau bash circuits/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

OUT=circuits/build
mkdir -p "$OUT" public/zk

rand() { node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"; }

# 1) コンパイル（circom 2.x。入っていなければ npx circom2 を使う）
CIRCOM="circom"
command -v circom >/dev/null 2>&1 || CIRCOM="npx --yes circom2"
$CIRCOM circuits/owner_verifier.circom --r1cs --wasm -l node_modules -o "$OUT"

# 2) フェーズ1（Powers of Tau）。PTAU が指定されていなければ、その場で作る。
PTAU="${PTAU:-}"
if [ -z "$PTAU" ]; then
  npx snarkjs powersoftau new bn128 10 "$OUT/pot_0.ptau"
  npx snarkjs powersoftau contribute "$OUT/pot_0.ptau" "$OUT/pot_1.ptau" --name="local" -e="$(rand)"
  npx snarkjs powersoftau prepare phase2 "$OUT/pot_1.ptau" "$OUT/pot_final.ptau"
  PTAU="$OUT/pot_final.ptau"
fi

# 3) フェーズ2（Groth16 の証明鍵・検証鍵）
npx snarkjs groth16 setup "$OUT/owner_verifier.r1cs" "$PTAU" "$OUT/owner_verifier_0.zkey"
npx snarkjs zkey contribute "$OUT/owner_verifier_0.zkey" "$OUT/owner_verifier_final.zkey" --name="local" -e="$(rand)"
npx snarkjs zkey export verificationkey "$OUT/owner_verifier_final.zkey" circuits/verification_key.json

# 4) DApp が読み込む場所へ配置
cp "$OUT/owner_verifier_js/owner_verifier.wasm" public/zk/owner_verifier.wasm
cp "$OUT/owner_verifier_final.zkey" public/zk/owner_verifier_final.zkey

echo "done: public/zk/owner_verifier.wasm, public/zk/owner_verifier_final.zkey, circuits/verification_key.json"
