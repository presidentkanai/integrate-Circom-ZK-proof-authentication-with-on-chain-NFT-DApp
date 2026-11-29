# 所有者検証回路（owner_verifier）

車検証NFTのゼロ知識認証ゲートで使う Circom 回路です。

## 回路がしていること

| 入力 | 種別 | 内容 |
|---|---|---|
| `name` | 秘密入力 | 利用者が入力した氏名（UTF-8 のバイト列を1つの整数にしたもの） |
| `ownerNameHash` | 公開入力 | 登録されている所有者名の Poseidon ハッシュ |

回路の中で `Poseidon(name)` を計算し、`ownerNameHash` と一致することを確かめます。

以前の回路は、ブラウザ側で計算した2つのハッシュ（`myNameHash` と `ownerNameHash`）を受け取り、
等しいかどうかだけを確かめていました。この形では、公開されている `ownerNameHash` を
そのまま `myNameHash` に入れれば誰でも証明を作れてしまいます。
ハッシュの計算を回路の中に移したので、氏名を知らなければ証明を作れません。

## ファイル

| ファイル | 役割 |
|---|---|
| `circuits/owner_verifier.circom` | 回路のソース |
| `circuits/build.sh` | コンパイルと鍵の生成 |
| `circuits/test.mjs` | 動作確認 |
| `circuits/verification_key.json` | 検証鍵（`snarkjs.groth16.verify` 用） |
| `public/zk/owner_verifier.wasm` | DApp が読み込むウィットネス計算器 |
| `public/zk/owner_verifier_final.zkey` | DApp が読み込む証明鍵 |

## 作り直す

回路を変更したら、リポジトリのルートで次を実行します。

```bash
npm install
bash circuits/build.sh
node circuits/test.mjs
```

`wasm`・`zkey`・検証鍵は必ずセットで作り直してください。片方だけ古いと証明が失敗します。

## セットアップについての注意

`build.sh` は、既定では Powers of Tau をその場で1人分だけ生成します。
研究用の試作としては動きますが、生成時の乱数を知っている人は偽の証明を作れます。
実運用では、公開セレモニーの ptau ファイルを使ってください。

```bash
PTAU=/path/to/powersOfTau28_hez_final_10.ptau bash circuits/build.sh
```

## 残っている課題

- メタデータに所有者名が平文で入っている場合、メタデータを読める人は氏名を知ることができます。
  発行時に `Poseidon(氏名)` だけを記録する形にすると、この回路の効果が生きます。
- 証明はブラウザ内で生成するだけで、検証はしていません。
  `circuits/verification_key.json` を使えば `snarkjs.groth16.verify` で検証できます。
- Poseidon ハッシュは決定的なので、氏名の総当たりに備えるにはソルトが必要です。
