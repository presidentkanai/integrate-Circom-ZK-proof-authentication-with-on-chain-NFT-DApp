# Circom ZK証明認証 × オンチェーンNFT DApp

車検証NFTに、ゼロ知識証明による所有者認証ゲートを組み込んだ DApp です。
利用者が NFT に登録された所有者であることを、Circom 回路で証明します。確認の方法は2つあります。

| 方法 | 秘密入力 | 利用者がすること |
|---|---|---|
| Google アカウントで確認 | Google のアカウントID | Google でログインする |
| 名前で確認（従来方式） | 氏名 | 氏名を入力する |

どちらの方法でも、秘密入力（アカウントIDや氏名）は証明の公開入力に含まれません。

[RainbowKit](https://rainbowkit.com) + [wagmi](https://wagmi.sh) + [Next.js](https://nextjs.org/) の構成で、`create-rainbowkit` で生成したプロジェクトをもとにしています。

## はじめかた

依存パッケージを入れて、開発サーバーを起動します。

```bash
npm install
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開くと結果を確認できます。

ページは `src/pages/index.tsx` を編集すると変更できます。保存するとページが自動で更新されます。

`npm run dev` のままでは、Google のクライアントIDが未設定なので、アカウントIDを手で入力するテスト用モードで動きます。
本物の Google ログインを使うには、[Google ログインの設定](#google-ログインの設定)を行ってください。

## Google アカウントで確認する

### 流れ

1. 利用者が Google でログインする。アプリは受け取った ID トークンをブラウザの中で確かめ、アカウントID（`sub`）を取り出す。
2. Alchemy で対象 NFT のメタデータを取得し、`Owner ID Hash` と `Owner ID Salt` を取り出す。
3. アカウントIDを秘密入力、ソルトとハッシュを公開入力として回路に渡し、ブラウザ内の snarkjs（Groth16）で証明を生成する。
4. 生成した証明を検証鍵で検証し、公開入力が登録値と一致することを確かめる。通れば認証通過。

URL に `?contract=0x...&tokenId=1` を付けて開くと、コントラクトアドレスとトークンIDが入力済みになります。
この状態で Google にログインすると、そのまま証明まで進みます。利用者が入力するものはありません。

### 回路（owner_id_verifier）がしていること

| 入力 | 種別 | 内容 |
|---|---|---|
| `accountId` | 秘密入力 | アカウントID（UTF-8 のバイト列を1つの整数にしたもの） |
| `salt` | 公開入力 | NFT ごとの乱数（メタデータの `Owner ID Salt`） |
| `ownerIdHash` | 公開入力 | 発行時に登録した `Poseidon(accountId, salt)`（メタデータの `Owner ID Hash`） |

回路の中で `Poseidon(accountId, salt)` を計算し、`ownerIdHash` と一致することを確かめます（制約数 517）。
ソルトを NFT ごとに変えるので、同じアカウントでも NFT ごとに違うハッシュになります。

### 所有者を登録する

メタデータの `attributes` に、次の2つを入れます。

```json
{ "trait_type": "Owner ID Hash", "value": "（10進の数値）" },
{ "trait_type": "Owner ID Salt", "value": "（10進の数値）" }
```

値は、認証画面の「はじめての方：所有者として登録するための値を作る」で作れます。

1. 所有者になる人が、認証画面で Google にログインする。
2. 「登録用の値を作る」を押し、表示された2行をコピーして発行者に渡す。
3. 発行者が、その2行をメタデータの `attributes` に入れて IPFS に置き、NFT を発行（または `setTokenURI` で更新）する。

発行者に渡るのはハッシュとソルトだけで、アカウントIDや Google アカウントは渡りません。

### Google ログインの設定

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作り、「API とサービス → 認証情報 → 認証情報を作成 → OAuth クライアント ID」を選ぶ。
2. アプリケーションの種類は「ウェブ アプリケーション」にする。
3. 「承認済みの JavaScript 生成元」に、アプリのURLを登録する（例: `http://localhost:3000` と、本番のURL）。
4. 発行されたクライアントIDを、環境変数 `NEXT_PUBLIC_GOOGLE_CLIENT_ID` に設定する。
   - 手元: `.env.example` を `.env.local` にコピーして値を入れる。
   - Vercel: プロジェクトの Environment Variables に追加して、再デプロイする。

クライアントIDは公開してよい値です。クライアントシークレットは使いません。

### ID トークンの確認

`src/lib/googleIdToken.ts` で、次の4点をブラウザの中で確かめています。

- Google の公開鍵で署名が正しい（RS256）
- 発行者（`iss`）が Google である
- 宛先（`aud`）が、このアプリのクライアントIDである
- 有効期限（`exp`）が切れていない

### この方式の限界

これは、Google の署名まで回路の中で確かめる方式（zkLogin など）の手前の段階です。

- Google の署名は、回路の外（ブラウザの JavaScript）で確かめています。アプリを書き換えた人が、
  他人のアカウントIDを知っていれば、証明を作れてしまいます。
- Google のアカウントIDは、その人がログインしたほかのアプリも知ることができる値です。
- 証明の検証もブラウザの中で行っています。ブロックチェーン上の検証コントラクトへの移行が必要です。

## 名前で確認する（従来方式）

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
| `circuits/owner_verifier.circom` | 回路のソース（氏名） |
| `circuits/owner_id_verifier.circom` | 回路のソース（アカウントID） |
| `circuits/build.sh` | コンパイルと鍵の生成 |
| `circuits/test.mjs` | 回路の動作確認 |
| `circuits/verification_key.json` | 検証鍵（氏名の回路） |
| `circuits/owner_id_verification_key.json` | 検証鍵（アカウントIDの回路） |
| `public/zk/owner_verifier.wasm` / `owner_verifier_final.zkey` | DApp が読み込むウィットネス計算器と証明鍵（氏名） |
| `public/zk/owner_id_verifier.wasm` / `owner_id_verifier_final.zkey` | 同上（アカウントID） |
| `public/zk/owner_id_verification_key.json` | DApp が証明の検証に使う検証鍵（アカウントID） |
| `src/lib/ownerId.ts` | アカウントIDのハッシュ計算、メタデータの読み取り、証明と検証 |
| `src/lib/googleIdToken.ts` | Google の ID トークンの確認 |
| `src/components/GoogleSignInButton.tsx` | 「Google でログイン」ボタン |
| `tests/google-id-token.test.mjs` | ID トークンの確認と、ハッシュ計算の動作確認 |

### 回路を作り直す

回路を変更したら、リポジトリのルートで次を実行します。

```bash
npm install
bash circuits/build.sh                      # すべての回路
bash circuits/build.sh owner_id_verifier    # 指定した回路だけ
npm run test:zk
npm run test:google
```

`npm run test:google` は、TypeScript をそのまま読み込むので Node.js 22.6 以降が必要です。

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
- 氏名の方式では、証明はブラウザ内で生成するだけで、検証はしていません。
  `circuits/verification_key.json` を使えば `snarkjs.groth16.verify` で検証できます。
  （アカウントIDの方式では、ブラウザの中で検証まで行っています。）
- Poseidon ハッシュは決定的なので、氏名の総当たりに備えるにはソルトが必要です。
  （アカウントIDの方式では、NFT ごとのソルトを使っています。）

回路の説明は [`circuits/README.md`](circuits/README.md) にもあります。

## 参考リンク

- [RainbowKit ドキュメント](https://rainbowkit.com) - ウォレット接続フローのカスタマイズ方法
- [wagmi ドキュメント](https://wagmi.sh) - Ethereum とのやり取りの方法
- [Next.js ドキュメント](https://nextjs.org/docs) - Next.js アプリケーションの作り方
- [RainbowKit の GitHub リポジトリ](https://github.com/rainbow-me/rainbowkit)

## Vercel へのデプロイ

Next.js アプリは [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) でデプロイするのが最も簡単です。

詳しくは [Next.js のデプロイドキュメント](https://nextjs.org/docs/deployment) を参照してください。
