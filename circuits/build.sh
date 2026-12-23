#!/usr/bin/env bash
# 回路をコンパイルし、DApp が読み込む wasm / zkey を作り直す。
#
#   使い方（リポジトリのルートで）:
#     npm install
#     bash circuits/build.sh                      # すべての回路
#     bash circuits/build.sh owner_id_verifier    # 指定した回路だけ
#
#   回路:
#     owner_verifier      氏名で確認する回路（従来方式）
#     owner_id_verifier   アカウントID（Google アカウントなど）で確認する回路
#
#   公開されている Powers of Tau ファイルを使う場合:
#     PTAU=/path/to/powersOfTau28_hez_final_10.ptau bash circuits/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

OUT=circuits/build
mkdir -p "$OUT" public/zk

CIRCUITS=("$@")
if [ ${#CIRCUITS[@]} -eq 0 ]; then
  CIRCUITS=(owner_verifier owner_id_verifier)
fi

rand() { node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"; }

# circom 2.x。入っていなければ npx circom2 を使う。
CIRCOM="circom"
command -v circom >/dev/null 2>&1 || CIRCOM="npx --yes circom2"

# フェーズ1（Powers of Tau）。PTAU の指定がなく、前回作ったものも無ければ、その場で作る。
PTAU="${PTAU:-}"
if [ -z "$PTAU" ]; then
  if [ ! -f "$OUT/pot_final.ptau" ]; then
    npx snarkjs powersoftau new bn128 10 "$OUT/pot_0.ptau"
    npx snarkjs powersoftau contribute "$OUT/pot_0.ptau" "$OUT/pot_1.ptau" --name="local" -e="$(rand)"
    npx snarkjs powersoftau prepare phase2 "$OUT/pot_1.ptau" "$OUT/pot_final.ptau"
  fi
  PTAU="$OUT/pot_final.ptau"
fi

for NAME in "${CIRCUITS[@]}"; do
  case "$NAME" in
    owner_verifier)    VKEY=circuits/verification_key.json ;;
    owner_id_verifier) VKEY=circuits/owner_id_verification_key.json ;;
    *) echo "unknown circuit: $NAME" >&2; exit 1 ;;
  esac

  # 1) コンパイル
  $CIRCOM "circuits/$NAME.circom" --r1cs --wasm -l node_modules -o "$OUT"

  # 2) フェーズ2（Groth16 の証明鍵・検証鍵）
  npx snarkjs groth16 setup "$OUT/$NAME.r1cs" "$PTAU" "$OUT/${NAME}_0.zkey"
  npx snarkjs zkey contribute "$OUT/${NAME}_0.zkey" "$OUT/${NAME}_final.zkey" --name="local" -e="$(rand)"
  npx snarkjs zkey export verificationkey "$OUT/${NAME}_final.zkey" "$VKEY"

  # 3) DApp が読み込む場所へ配置
  cp "$OUT/${NAME}_js/$NAME.wasm" "public/zk/$NAME.wasm"
  cp "$OUT/${NAME}_final.zkey" "public/zk/${NAME}_final.zkey"
  # アカウントIDの回路は、DApp がブラウザの中で証明の検証まで行うので、検証鍵も配る
  if [ "$NAME" = "owner_id_verifier" ]; then
    cp "$VKEY" public/zk/owner_id_verification_key.json
  fi

  echo "done: public/zk/$NAME.wasm, public/zk/${NAME}_final.zkey, $VKEY"
done
