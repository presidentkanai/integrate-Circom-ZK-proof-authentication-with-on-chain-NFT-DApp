# Circom ZK証明認証 × オンチェーンNFT DApp

車検証NFTに、ゼロ知識証明による所有者認証ゲートを組み込んだ DApp です。
利用者が入力した氏名が、NFT に登録されている所有者名と一致することを Circom 回路で証明します。
入力した氏名は回路の秘密入力として扱われ、証明の公開入力には含まれません。

[RainbowKit](https://rainbowkit.com) + [wagmi](https://wagmi.sh) + [Next.js](https://nextjs.org/) の構成で、`create-rainbowkit` で生成したプロジェクトをもとにしています。

## はじめかた

依存パッケージを入れて、開発サーバーを起動します。

```bash
npm install
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開くと結果を確認できます。

ページは `src/pages/index.tsx` を編集すると変更できます。保存するとページが自動で更新されます。

## ゼロ知識認証のしくみ

### 認証の流れ

1. 利用者が「名前」「コントラクトアドレス」「トークンID」を入力する。
2. Alchemy で対象 NFT のメタデータを取得し、所有者名（`Owner Name` 属性）を取り出す。
3. 所有者名の Poseidon ハッシュを公開入力、入力された氏名を秘密入力として回路に渡す。
4. ブラウザ内の snarkjs（Groth16）で証明を生成する。生成できれば認証通過。

### 回路（owner_verifier）がしていること

| 入力 | 種別 | 内容 |
|---|---|---|
| `name` | 秘密入力 | 利用者が入力した氏名（UTF-8 のバイト列を1つの整数にしたもの） |
| `ownerNameHash` | 公開入力 | 登録されている所有者名の Poseidon ハッシュ |

回路の中で `Poseidon(name)` を計算し、`ownerNameHash` と一致することを確かめます。

以前の回路は、ブラウザ側で計算した2つのハッシュ（`myNameHash` と `ownerNameHash`）を受け取り、
等しいかどうかだけを確かめていました。この形では、公開されている `ownerNameHash` を
そのまま `myNameHash` に入れれば誰でも証明を作れてしまいます。
ハッシュの計算を回路の中に移したので、氏名を知らなければ証明を作れません。

### ファイル

| ファイル | 役割 |
|---|---|
| `circuits/owner_verifier.circom` | 回路のソース |
| `circuits/build.sh` | コンパイルと鍵の生成 |
| `circuits/test.mjs` | 動作確認 |
| `circuits/verification_key.json` | 検証鍵（`snarkjs.groth16.verify` 用） |
| `public/zk/owner_verifier.wasm` | DApp が読み込むウィットネス計算器 |
| `public/zk/owner_verifier_final.zkey` | DApp が読み込む証明鍵 |

### 回路を作り直す

回路を変更したら、リポジトリのルートで次を実行します。

```bash
npm install
bash circuits/build.sh
node circuits/test.mjs
```

`wasm`・`zkey`・検証鍵は必ずセットで作り直してください。片方だけ古いと証明が失敗します。

### セットアップについての注意

`build.sh` は、既定では Powers of Tau をその場で1人分だけ生成します。
研究用の試作としては動きますが、生成時の乱数を知っている人は偽の証明を作れます。
実運用では、公開セレモニーの ptau ファイルを使ってください。

```bash
PTAU=/path/to/powersOfTau28_hez_final_10.ptau bash circuits/build.sh
```

### 残っている課題

- メタデータに所有者名が平文で入っている場合、メタデータを読める人は氏名を知ることができます。
  発行時に `Poseidon(氏名)` だけを記録する形にすると、この回路の効果が生きます。
- 証明はブラウザ内で生成するだけで、検証はしていません。
  `circuits/verification_key.json` を使えば `snarkjs.groth16.verify` で検証できます。
- Poseidon ハッシュは決定的なので、氏名の総当たりに備えるにはソルトが必要です。

回路の説明は [`circuits/README.md`](circuits/README.md) にもあります。

## 参考リンク

- [RainbowKit ドキュメント](https://rainbowkit.com) - ウォレット接続フローのカスタマイズ方法
- [wagmi ドキュメント](https://wagmi.sh) - Ethereum とのやり取りの方法
- [Next.js ドキュメント](https://nextjs.org/docs) - Next.js アプリケーションの作り方
- [RainbowKit の GitHub リポジトリ](https://github.com/rainbow-me/rainbowkit)

## Vercel へのデプロイ

Next.js アプリは [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) でデプロイするのが最も簡単です。

詳しくは [Next.js のデプロイドキュメント](https://nextjs.org/docs/deployment) を参照してください。
