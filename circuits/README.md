# 所有者検証回路

車検証NFTのゼロ知識認証ゲートで使う Circom 回路です。2つあります。

| 回路 | 秘密入力 | 使う場面 |
|---|---|---|
| `owner_id_verifier` | アカウントID（Google アカウントなど） | Google アカウントで確認 |
| `owner_verifier` | 氏名 | 名前で確認（従来方式） |

## owner_id_verifier がしていること

| 入力 | 種別 | 内容 |
|---|---|---|
| `accountId` | 秘密入力 | アカウントID（UTF-8 のバイト列を1つの整数にしたもの） |
| `salt` | 公開入力 | NFT ごとの乱数（メタデータの `Owner ID Salt`） |
| `ownerIdHash` | 公開入力 | 発行時に登録した `Poseidon(accountId, salt)`（メタデータの `Owner ID Hash`） |

回路の中で `Poseidon(accountId, salt)` を計算し、`ownerIdHash` と一致することを確かめます（制約数 517）。
ハッシュは回路の中で計算するので、公開されているソルトとハッシュだけでは証明を作れません。
ソルトを NFT ごとに変えるので、同じアカウントでも NFT ごとに違うハッシュになります。

Google の ID トークンの署名は、この回路では確かめていません（アプリ側の `src/lib/googleIdToken.ts` で確かめています）。
署名まで回路の中で確かめる方式（zkLogin など）の手前の段階です。

## owner_verifier がしていること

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
| `circuits/owner_verifier.circom` / `owner_id_verifier.circom` | 回路のソース |
| `circuits/build.sh` | コンパイルと鍵の生成 |
| `circuits/test.mjs` | 動作確認 |
| `circuits/verification_key.json` / `owner_id_verification_key.json` | 検証鍵（`snarkjs.groth16.verify` 用） |
| `public/zk/<回路名>.wasm` | DApp が読み込むウィットネス計算器 |
| `public/zk/<回路名>_final.zkey` | DApp が読み込む証明鍵 |
| `public/zk/owner_id_verification_key.json` | DApp が証明の検証に使う検証鍵（`owner_id_verifier`） |

## 作り直す

回路を変更したら、リポジトリのルートで次を実行します。

```bash
npm install
bash circuits/build.sh                      # すべての回路
bash circuits/build.sh owner_id_verifier    # 指定した回路だけ
node circuits/test.mjs
```

`wasm`・`zkey`・検証鍵は必ずセットで作り直してください。片方だけ古いと証明が失敗します。

## セットアップについての注意

`build.sh` は、既定では Powers of Tau をその場で1人分だけ生成します（`circuits/build/pot_final.ptau` が残っていれば、それを使います）。
研究用の試作としては動きますが、生成時の乱数を知っている人は偽の証明を作れます。
実運用では、公開セレモニーの ptau ファイルを使ってください。

```bash
PTAU=/path/to/powersOfTau28_hez_final_10.ptau bash circuits/build.sh
```

## 残っている課題

- メタデータに所有者名が平文で入っている場合、メタデータを読める人は氏名を知ることができます。
  発行時に `Poseidon(氏名)` だけを記録する形にすると、この回路の効果が生きます。
- 氏名の方式では、証明はブラウザ内で生成するだけで、検証はしていません。
  `circuits/verification_key.json` を使えば `snarkjs.groth16.verify` で検証できます。
- Poseidon ハッシュは決定的なので、氏名の総当たりに備えるにはソルトが必要です。
- アカウントIDの方式では、検証もソルトも入れていますが、どちらもブラウザの中で行っています。
  ブロックチェーン上の検証コントラクトへの移行が必要です。
