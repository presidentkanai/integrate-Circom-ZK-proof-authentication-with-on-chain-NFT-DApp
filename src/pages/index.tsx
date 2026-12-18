import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, useWriteContract } from 'wagmi';
import { useEffect, useState } from 'react';
import { Alchemy, Network } from 'alchemy-sdk';
import * as snarkjs from 'snarkjs';
import { buildPoseidon } from 'circomlibjs';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { verifyGoogleIdToken, type GoogleIdentity } from '../lib/googleIdToken';
import { hashOwnerId, ownerIdAttributes, OWNER_ID_VKEY, proveOwnerId, randomSalt, readOwnerIdRecord, type OwnerIdRecord } from '../lib/ownerId';

// Google ログインのクライアントID。未設定のときは、アカウントIDを手で入力するテスト用モードになる。
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

// 🌟 1. 最新の中古車価格予測モデル（全データを直接埋め込み）
const priceModel = {
  "説明": "中古車価格の予測モデル。log(価格)を線形回帰し、expで元に戻す。",
  "目的変数": "車両本体価格(万円)",
  "学習日時点の年": 2026,
  "学習データ件数": 78516,
  "精度": {
    "R2(log価格に対する)": 0.871,
    "RMSE_万円": 357.6,
    "MAE_万円": 104.8,
    "MAPE_パーセント": 23.5
  },
  "定数項": -1.7586157090420773,
  "逆変換の補正係数": 1.02989,
  "数値変数": {
    "age_years": -0.06436198142495822,
    "mileage_km": -5.887247200912971e-06,
    "disp_log": 0.9614880501657158
  },
  "二値変数": {
    "is_luxury": 0.45753159576970437,
    "is_ev": 7.462812122713747
  },
  "カテゴリ変数": {
    "car_name": {
      "296GTB": 1.6349857898698446,
      "296GTS": 1.616963492153805,
      "2シリーズアクティブツアラー": -0.10038446929284273,
      "2シリーズクーペ": -0.09183816525102534,
      "2シリーズグランクーペ": 0.1645042086802732,
      "2シリーズグランツアラー": -0.10513740454846787,
      "3シリーズ": 0.2093636300752906,
      "3シリーズセダン": 0.17170233030749993,
      "3シリーズツーリング": 0.25558337422787786,
      "4シリーズクーペ": 0.04162440447983723,
      "4シリーズグランクーペ": 0.24885674032848093,
      "5シリーズ": 0.3774723854493677,
      "5シリーズツーリング": 0.3507385085663922,
      "718ケイマン": 0.759612715100327,
      "718ボクスター": 0.605501988389006,
      "7シリーズ": 0.30770621242899443,
      "911": 1.3131718383011832,
      "911カブリオレ": 1.3894090534188495,
      "A1スポーツバック": 0.38215661196205386,
      "A3スポーツバック": 0.2872677310956586,
      "A3セダン": 0.4068509893565882,
      "A4": 0.0036762475015588714,
      "A4アバント": 0.09319899817582428,
      "A5": 0.16322491460689903,
      "A5アバント": 0.42136448219779227,
      "A5スポーツバック": 0.12964441173278507,
      "A6": 0.09575486243824449,
      "A6アバント": 0.1651042427903228,
      "A7スポーツバック": 0.42538096011243387,
      "A8": 0.17467714811591373,
      "Aクラス": 0.2369298113322162,
      "Aクラスセダン": 0.2566423968214877,
      "BRZ": 0.018109257749197485,
      "Bクラス": 0.09816486375559015,
      "CLAクラス": 0.3503424651407213,
      "CLAシューティングブレーク": 0.27876017842886225,
      "CLSクラス": 0.5644910931500079,
      "CT": 0.26542725466949346,
      "CX-3": 0.349771385022645,
      "CX-30": 0.33352152123191703,
      "CX-5": 0.32113790486918736,
      "CX-60": 0.13271048617374712,
      "CX-8": 0.48398642664180624,
      "CX-80": 0.22327662971386242,
      "Cクラス": 0.5171462844569498,
      "Cクラスワゴン": 0.43235535146668636,
      "ES": 0.5046779533164651,
      "Eクラス": 0.5286233459820839,
      "Eクラスワゴン": 0.5368065193703793,
      "Eペイス": 0.22874011801890642,
      "F8スパイダー": 1.7366070396201976,
      "Fペイス": 0.4887129056199527,
      "GLAクラス": 0.38677179947372825,
      "GLB": 0.6388448898160487,
      "GLC": 0.5945212730985288,
      "GLCクーペ": 0.7525843581818756,
      "GLE": 0.6273821824825754,
      "GLEクーペ": 0.7241491581113554,
      "GLS": 0.8192307709948572,
      "GS": -0.031352600423055266,
      "GSハイブリッド": 0.18846248541908306,
      "Gクラス": 1.2649644147841794,
      "HS": -0.21032195553037372,
      "IS": 0.3221522358737545,
      "LBX": 0.6189244336636954,
      "LC": 0.49882409611403977,
      "LM": 1.4010375081013517,
      "LS": 0.2890283818847822,
      "LSハイブリッド": -0.1339882033432852,
      "LX": 0.767879639067754,
      "M2クーペ": 0.05796067274153588,
      "MAZDA2": 0.14314537288672968,
      "MAZDA3ファストバック": 0.3696149031530328,
      "MX-30": 0.20751254846686684,
      "N-BOX": 0.7945721414879339,
      "N-BOXカスタム": 0.8333398485055734,
      "N-ONE": 0.7509551532753699,
      "N-VAN": 0.8870265223018376,
      "N-WGN": 0.5864329267130892,
      "NX": 0.45814055111471,
      "Q2": 0.339991358949322,
      "Q3": 0.29815814293287357,
      "Q3スポーツバック": 0.4728153125530597,
      "Q5": 0.311003711361923,
      "Q5スポーツバック": 0.4349338001539744,
      "Q7": 0.3512103223010439,
      "Q8": 0.4732530130799939,
      "RAV4": 0.6616872858452127,
      "RC": 0.10889098852688794,
      "RX": 0.5289062162075258,
      "S3スポーツバック": 0.4832853110119949,
      "S660": 1.098900643841307,
      "SLクラス": 1.052193247707254,
      "Sクラス": 0.6912174543179925,
      "TT": -0.21524279130265545,
      "UX": 0.4210766492867447,
      "Vクラス": 0.9192969700927525,
      "WRX": 0.9334094169821594,
      "X1": 0.2223765371091716,
      "X2": 0.23617029161015807,
      "X3": 0.4273621227439269,
      "X4": 0.4931475856198317,
      "X5": 0.4318653419925019,
      "X6": 0.4821857025245939,
      "X7": 0.6441215966484752,
      "XE": -0.14502437765436954,
      "XF": -0.13947460089133426,
      "XJ": 0.12548550940386483,
      "XV": 0.34161788384463043,
      "Z4": 0.08781680819141413,
      "ZR-V": 0.3943115177855667,
      "eKクロス": 0.823071114395666,
      "eKクロススペース": 0.9467894722270818,
      "eKスペース": 0.6957150803150176,
      "eKワゴン": 0.39210961406167305,
      "その他": 0.6484647314752217,
      "ふそう": 1.037427589904107,
      "アウトランダー": 0.6034359846205173,
      "アウトランダーPHEV": 0.43413091931456854,
      "アクア": 0.21795586872624784,
      "アクセラスポーツ": 0.10094183032918064,
      "アトレー": 0.9866266382314115,
      "アルト": 0.2680560608493614,
      "アルトラパン": 0.6539031809667678,
      "アルファード": 0.9761283515079304,
      "インプレッサG4": 0.13243089925660823,
      "インプレッサXV": 0.26427006002841696,
      "インプレッサスポーツ": 0.0907042081270159,
      "インプレッサハッチバック": 0.17562106787426696,
      "ウェイク": 0.9534445724554692,
      "エクシーガクロスオーバー7": -0.034194577327292225,
      "エクストレイル": 0.39997114419054547,
      "エクリプスクロス": 0.48473280119908374,
      "エブリイ": 0.6057248323873706,
      "エブリイワゴン": 0.9575569388250866,
      "エルグランド": 0.2855934418069642,
      "オデッセイ": 0.6399369336323524,
      "カイエン": 0.29661273678456884,
      "カイエンクーペ": 0.9220564159700654,
      "キックス": 0.6231665954759303,
      "キャスト": 0.7500360596184885,
      "キャラバン": 0.5585399899404686,
      "キャリイ": 0.47084019071313654,
      "キャンター": 0.4213187018252983,
      "ギブリ": 0.36015442979999107,
      "クアトロポルテ": 0.41299362604793555,
      "クラウン": 0.7766500377823289,
      "クラウンアスリート": 0.7231901824436446,
      "クラウンクロスオーバー": 0.6959887039981925,
      "クロストレック": 0.41915011122508017,
      "クロスビー": 0.63722300797908,
      "グラントゥーリズモ": 0.5629953607183062,
      "グレカーレ": 0.7869932901146892,
      "ケイマン": 0.6154521777867554,
      "コペン": 0.7596278919677124,
      "コンチネンタルGT": 0.8329640313419487,
      "サクラ": 0.7101975124076196,
      "シエンタ": 0.6390181302103106,
      "シビック": 0.5825571405388916,
      "シビックタイプR": 0.6818808021370992,
      "シャトル": 0.348121453435572,
      "ジムニー": 1.0513836665770862,
      "ジムニーシエラ": 0.47198194680558025,
      "ジムニーノマド": 0.450277220162219,
      "スイフト": 0.2822667257506155,
      "スカイライン": 0.24444998104775545,
      "ステップワゴン": 0.7182980712998632,
      "ステラ": 0.676903651203485,
      "スペーシア": 0.7910883263955355,
      "スペーシアカスタム": 0.9806459386537963,
      "セレナ": 0.6138794064556374,
      "センシング": 0.6667885225002277,
      "ソリオ": 0.4560853279096968,
      "タフト": 0.7470066821429562,
      "タント": 0.8189435593162013,
      "タントカスタム": 0.8930103456172951,
      "ディスカバリー": 0.5303260233549492,
      "ディスカバリースポーツ": 0.5410701865334615,
      "ディフェンダー": 0.7855361941107514,
      "デイズ": 0.5541218429681821,
      "デイズルークス": 0.6708151992250717,
      "デミオ": 0.004722509801311281,
      "デリカD:5": 0.6659555323909465,
      "デリカD：2": 0.4682517262488918,
      "デリカD：5": 0.7787536377595875,
      "デリカミニ": 1.0539885761685803,
      "トライトン": 0.31033112997286466,
      "トール": 0.5718209241205949,
      "ノア": 0.7115929311111862,
      "ノート": 0.21442562429038364,
      "ノートオーラ": 0.6611851785754563,
      "ハイエース": 0.8074452233177156,
      "ハイエースバン": 0.7424685437327685,
      "ハイゼットカーゴ": 0.5482699861863686,
      "ハイゼットトラック": 0.6374515257411699,
      "ハスラー": 0.8227939670342259,
      "ハリアー": 0.615307492042631,
      "パジェロ": 0.6941691842400517,
      "パナメーラ": 0.6124062448785289,
      "フィット": 0.12232212898812245,
      "フォレスター": 0.5654512741154232,
      "フリード": 0.5618773861289259,
      "フリード+": 0.4412584559705135,
      "フレアクロスオーバー": 0.7868981633326851,
      "フレアワゴン": 0.8412769941274596,
      "プリウス": 0.4697160169259723,
      "プレオプラス": 0.3518538541439299,
      "ベンテイガ": 1.1664182996597197,
      "ボクスター": 0.5040220903223793,
      "マカン": 0.6473253327030621,
      "ミライース": 0.2552950490198089,
      "ミラココア": 0.586745986467915,
      "ミラトコット": 0.6346867349020765,
      "ムーヴ": 0.5964326894149488,
      "ムーヴキャンバス": 0.8897626434048782,
      "モデル3": 0.014967902852897452,
      "モデルY": 0.1516052075716633,
      "ヤリス": 0.3231944143559487,
      "ヤリスクロス": 0.6117542849221571,
      "ライズ": 0.5914840638655221,
      "ランドクルーザー250": 0.8494689213987701,
      "ランドクルーザー70": 1.4291373473485123,
      "ランドクルーザープラド": 1.427483837133431,
      "リーフ": 0.4054685844161353,
      "ルークス": 0.8688563279669858,
      "ルーミー": 0.5153606713463076,
      "レガシィB4": 0.12760075485296568,
      "レガシィアウトバック": 0.46297099576372186,
      "レガシィツーリングワゴン": 0.014259079972253869,
      "レンジローバー": 0.9974690754537463,
      "レンジローバーイヴォーク": 0.5112411749559436,
      "レンジローバースポーツ": 0.648705595610837,
      "レンジローバーヴェラール": 0.792957715243793,
      "レヴァンテ": 0.5035159829003425,
      "レヴォーグ": 0.5897771547829872,
      "レヴォーグレイバック": 0.5948920335576411,
      "ロッキー": 0.6818446548995274,
      "ロードスター": 0.2082309308511215,
      "ロードスターRF": 0.06269127871934797,
      "ローマ": 1.2413320440217441,
      "ローマスパイダー": 1.2926378955664841,
      "ワゴンR": 0.4531809447179574,
      "ワゴンRスマイル": 0.7120893832384823,
      "ヴェゼル": 0.6245110379786055,
      "ヴェルファイア": 0.9338407938252916,
      "ヴォクシー": 0.7800266658348336,
      "1シリーズ": 0.0
    },
    "body_type": {
      "オープン": 0.3029000560199299,
      "クロカン・ＳＵＶ": -0.12181620245735791,
      "クーペ": 0.22477582727669143,
      "ステーションワゴン": -0.1637423064395154,
      "セダン": -0.1655386737256055,
      "トラック": -0.2810429134288142,
      "ハッチバック": -0.1357507089528474,
      "ピックアップトラック": 0.20886169958848766,
      "ミニバン": -0.21741677837972656,
      "その他": 0.0
    },
    "mission": {
      "CVT": -0.08853028279003175,
      "MT": 0.33106488854467603,
      "AT": 0.0
    },
    "prefecture": {
      "北海道": 0.05032703927546393,
      "千葉県": -0.02818926231062398,
      "埼玉県": -0.07900666578157592,
      "大阪府": 0.024715554231722413,
      "愛知県": -0.00746365995269006,
      "東京都": 0.05598087570422204,
      "神奈川県": -0.012124470595806451,
      "福岡県": 0.040209934071479506,
      "その他": 0.0
    }
  }
};

interface CarSpec {
  manufactureYear?: number;
  mileageKm?: number;
  displacementCc?: number;
  carName?: string;
  bodyType?: string;
  mission?: string;
  prefecture?: string;
  isLuxury?: boolean;
  isEv?: boolean;
}

// 新モデル仕様（disp_log 対応）の推定価格計算関数
function predictCarPrice(spec: CarSpec): number {
  const currentYear = priceModel["学習日時点の年"] || 2026;
  const ageYears = spec.manufactureYear ? Math.max(0, currentYear - spec.manufactureYear) : 0;

  let logPrice = priceModel.定数項;

  // 数値変数の加算
  logPrice += ageYears * priceModel.数値変数.age_years;
  logPrice += (spec.mileageKm || 0) * priceModel.数値変数.mileage_km;

  // 排気量の対数変換 (EVの場合は0)
  if (!spec.isEv && spec.displacementCc && spec.displacementCc > 0) {
    const dispLog = Math.log(spec.displacementCc);
    logPrice += dispLog * priceModel.数値変数.disp_log;
  }

  // 二値変数の加算
  if (spec.isLuxury) logPrice += priceModel.二値変数.is_luxury;
  if (spec.isEv) logPrice += priceModel.二値変数.is_ev;

  // カテゴリ変数の加算
  const carMap = priceModel.カテゴリ変数.car_name as Record<string, number>;
  const carCoeff = carMap[spec.carName || ""] ?? carMap["その他"];

  const bodyMap = priceModel.カテゴリ変数.body_type as Record<string, number>;
  const bodyCoeff = bodyMap[spec.bodyType || ""] ?? bodyMap["その他"];

  const missionMap = priceModel.カテゴリ変数.mission as Record<string, number>;
  const missionCoeff = missionMap[spec.mission || ""] ?? missionMap["AT"];

  const prefMap = priceModel.カテゴリ変数.prefecture as Record<string, number>;
  const prefCoeff = prefMap[spec.prefecture || ""] ?? prefMap["その他"];

  logPrice += carCoeff + bodyCoeff + missionCoeff + prefCoeff;

  // exp逆変換 × 補正係数
  const rawPrice = Math.exp(logPrice) * priceModel.逆変換の補正係数;
  return Math.round(rawPrice * 10) / 10;
}

// NFTメタデータ(Attributes)からスペック抽出
function parseSpecFromAttributes(attributes: Array<{ trait_type: string; value: any }>): CarSpec {
  const spec: CarSpec = {};
  if (!Array.isArray(attributes)) return spec;

  attributes.forEach((attr) => {
    const trait = attr.trait_type?.toLowerCase() || "";
    const val = String(attr.value || "").trim();

    if (trait.includes("年式") || trait.includes("初度登録") || trait.includes("year")) {
      const match = val.match(/\d{4}/);
      if (match) spec.manufactureYear = parseInt(match[0], 10);
      else if (typeof attr.value === 'number') spec.manufactureYear = attr.value;
    } else if (trait.includes("走行距離") || trait.includes("mileage")) {
      const num = parseInt(val.replace(/[^\d]/g, ""), 10);
      if (!isNaN(num)) spec.mileageKm = num;
    } else if (trait.includes("排気量") || trait.includes("displacement")) {
      const num = parseInt(val.replace(/[^\d]/g, ""), 10);
      if (!isNaN(num)) spec.displacementCc = num;
    } else if (trait.includes("車名") || trait.includes("車種") || trait.includes("model")) {
      spec.carName = val;
    } else if (trait.includes("形状") || trait.includes("ボディ") || trait.includes("body")) {
      spec.bodyType = val;
    } else if (trait.includes("ミッション") || trait.includes("transmission") || trait.includes("mission")) {
      spec.mission = val;
    } else if (trait.includes("使用本拠") || trait.includes("地域") || trait.includes("prefecture")) {
      spec.prefecture = val;
    } else if (trait.includes("ev") || trait.includes("電気自動車")) {
      spec.isEv = val === "true" || val === "1" || val.includes("EV");
    } else if (trait.includes("高級") || trait.includes("luxury")) {
      spec.isLuxury = val === "true" || val === "1";
    }
  });

  return spec;
}

// 🌟 2. Alchemy設定
const settings = {
  apiKey: "YZDMzidi9ZrZYerpOncqg",
  network: Network.MATIC_AMOY,
};
const alchemy = new Alchemy(settings);

// 🌟 3. コントラクトABI
const contractABI = [
  {
    "inputs": [
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "string", "name": "uri", "type": "string" }
    ],
    "name": "safeMint",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "tokenId", "type": "uint256" },
      { "internalType": "string", "name": "_tokenURI", "type": "string" }
    ],
    "name": "setTokenURI",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

const resolveImageUrl = (nft: any) => {
  if (nft?.image?.cachedUrl) return nft.image.cachedUrl;
  let rawUrl = nft?.image?.originalUrl || nft?.raw?.metadata?.image || (nft as any)?.rawMetadata?.image || nft?.raw?.metadata?.image_url;
  if (!rawUrl) return "https://via.placeholder.com/300?text=No+Image";
  if (rawUrl.startsWith("ipfs://")) {
    return rawUrl.replace("ipfs://", "https://ipfs.io/ipfs/");
  }
  return rawUrl;
};

// 氏名 → UTF-8 バイト列 → 有限体の要素（10進文字列）。
// 回路の秘密入力 name と、Poseidon ハッシュの入力の両方にこの値を使う。
function nameToField(poseidon: any, nameStr: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(nameStr.trim());
  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) {
    num = (num << BigInt(8)) + BigInt(bytes[i]);
  }
  return poseidon.F.toString(poseidon.F.e(num));
}

function hashName(poseidon: any, nameStr: string): string {
  return poseidon.F.toString(poseidon([BigInt(nameToField(poseidon, nameStr))]));
}

export default function Home() {
  const { address, isConnected } = useAccount();

  // 🔒 ゲート認証用ステート
  const [userName, setUserName] = useState('');
  const [targetContract, setTargetContract] = useState('');
  const [targetTokenId, setTargetTokenId] = useState('');

  // 🔒 確認の方法：'account' = アカウントID（Google ログイン）、'name' = 氏名（従来方式）
  const [authMode, setAuthMode] = useState<'account' | 'name'>('account');
  const [googleIdentity, setGoogleIdentity] = useState<GoogleIdentity | null>(null);
  const [manualAccountId, setManualAccountId] = useState('');   // クライアントID未設定時のテスト用
  const [verifiedBy, setVerifiedBy] = useState('');               // 認証後の表示用
  const [registration, setRegistration] = useState<OwnerIdRecord | null>(null);
  const [registrationCopied, setRegistrationCopied] = useState(false);

  // URL に ?contract=0x...&tokenId=1 が付いていれば、入力欄に入れておく（リンクやQRコードから開いた場合）
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const contract = params.get('contract');
    const tokenId = params.get('tokenId');
    if (contract) setTargetContract(contract);
    if (tokenId) setTargetTokenId(tokenId);
  }, []);

  // 🔒 ZK認証状態および認証通過NFTデータ
  const [isZkAuthenticated, setIsZkAuthenticated] = useState(false);
  const [verifiedNft, setVerifiedNft] = useState<any>(null);
  const [zkLoading, setZkLoading] = useState(false);
  const [zkError, setZkError] = useState('');

  // DApp操作用ステート
  const [activeTab, setActiveTab] = useState<'view' | 'mint' | 'update'>('view');
  const [mintContract, setMintContract] = useState("");
  const [mintURI, setMintURI] = useState(""); 
  const [updateContract, setUpdateContract] = useState("");
  const [updateTokenId, setUpdateTokenId] = useState("");
  const [updateURI, setUpdateURI] = useState("");
  const [txAction, setTxAction] = useState<'mint' | 'update' | null>(null);

  const { writeContract, isPending, isSuccess, data: txHash } = useWriteContract();

  // 🔒 オンチェーンNFTメタデータ取得 ＆ ZK証明実行
  //    mode 'account': アカウントIDを秘密入力にする回路（owner_id_verifier）。証明の検証までブラウザで行う。
  //    mode 'name'   : 氏名を秘密入力にする回路（owner_verifier）。従来方式。
  const authenticate = async (mode: 'account' | 'name', accountId: string, label: string) => {
    if (!targetContract.trim() || !targetTokenId.trim()) {
      alert("「コントラクトアドレス」と「トークンID」を入力してください。");
      return;
    }
    if (mode === 'name' && !userName.trim()) {
      alert("「あなたの名前」を入力してください。");
      return;
    }
    if (mode === 'account' && !accountId) {
      alert(GOOGLE_CLIENT_ID ? "先に Google でログインしてください。" : "アカウントIDを入力してください。");
      return;
    }

    setZkLoading(true);
    setZkError('');

    try {
      // 1. Alchemyから実データのオンチェーンNFTメタデータを取得
      const fetchedNft = await alchemy.nft.getNftMetadata(targetContract.trim(), targetTokenId.trim());
      const rawMetadata = fetchedNft.raw?.metadata || (fetchedNft as any).rawMetadata || {};
      const poseidon = await buildPoseidon();

      if (mode === 'account') {
        // 2. メタデータから、発行時に登録された "Owner ID Hash" と "Owner ID Salt" を読む
        const record = readOwnerIdRecord(rawMetadata);
        if (!record) {
          throw new Error("このNFTのメタデータには 'Owner ID Hash' と 'Owner ID Salt' が登録されていません。「名前で確認」を使うか、発行者に登録を依頼してください。");
        }

        // 3. アカウントIDを秘密入力にして証明を作り、検証鍵で検証する。
        //    アカウントIDが違えば Poseidon(accountId, salt) === ownerIdHash を満たせず、証明は作れない。
        const verified = await proveOwnerId(snarkjs, poseidon, accountId, record, async () => {
          const response = await fetch(OWNER_ID_VKEY);
          if (!response.ok) throw new Error("検証鍵を読み込めませんでした。");
          return response.json();
        });
        if (!verified) throw new Error("証明を検証できませんでした。");
      } else {
        // 2. メタデータの attributes から "Owner Name" を抽出
        let onChainOwnerName = "";
        if (Array.isArray(rawMetadata.attributes)) {
          const ownerAttr = rawMetadata.attributes.find(
            (attr: any) => attr.trait_type?.toLowerCase() === "owner name" || attr.trait_type?.toLowerCase() === "owner"
          );
          if (ownerAttr) onChainOwnerName = String(ownerAttr.value);
        }

        if (!onChainOwnerName && rawMetadata.owner_name) {
          onChainOwnerName = String(rawMetadata.owner_name);
        }

        if (!onChainOwnerName) {
          throw new Error("指定されたオンチェーンNFTのメタデータに 'Owner Name' 属性が存在しません。");
        }

        // 3. 公開入力：登録されている所有者名の Poseidon ハッシュ
        const ownerNameHash = hashName(poseidon, onChainOwnerName);

        // 4. Circom 回路への入力パラメーター
        //    秘密入力は「入力された氏名そのもの」。ハッシュは回路の中で計算され、
        //    ownerNameHash と一致しない限りウィットネス（証明）は作れない。
        const circuitInputs = {
          name: nameToField(poseidon, userName),
          ownerNameHash: ownerNameHash
        };

        // 5. ローカルの snarkjs で ZK Proof を計算
        const { proof, publicSignals } = await snarkjs.groth16.fullProve(
          circuitInputs,
          "/zk/owner_verifier.wasm",
          "/zk/owner_verifier_final.zkey"
        );
        if (!proof || !publicSignals) throw new Error("証明を作れませんでした。");
      }

      // 6. 認証成功時：該当するNFTデータをセットして認証通過
      setVerifiedBy(label);
      setVerifiedNft(fetchedNft);
      setIsZkAuthenticated(true);
    } catch (err: any) {
      console.error("ZK証明エラー:", err);
      // 秘密入力が登録値と合わないと、回路の制約を満たせず "Assert Failed" になる
      const message = String(err?.message || "");
      const mismatch = mode === 'account'
        ? "このアカウントは、このNFTの所有者として登録されていません（数学的制約エラー）。"
        : "入力された名前とオンチェーンNFTの Owner Name が一致しません（数学的制約エラー）。";
      setZkError(!message || message.includes("Assert Failed") ? mismatch : message);
    } finally {
      setZkLoading(false);
    }
  };

  const currentAccountId = () => (GOOGLE_CLIENT_ID ? googleIdentity?.sub ?? '' : manualAccountId.trim());
  const currentAccountLabel = () => (GOOGLE_CLIENT_ID ? googleIdentity?.email || 'Google アカウント' : 'アカウントID（テスト入力）');

  const handleZkAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === 'account') authenticate('account', currentAccountId(), currentAccountLabel());
    else authenticate('name', '', userName);
  };

  // Google ログインの結果（ID トークン）を検証し、アカウントIDを取り出す。
  // コントラクトアドレスとトークンIDが入っていれば、そのまま証明まで進む（利用者の入力は不要）。
  const handleGoogleCredential = async (idToken: string) => {
    setZkError('');
    try {
      const identity = await verifyGoogleIdToken(idToken, GOOGLE_CLIENT_ID);
      setGoogleIdentity(identity);
      setRegistration(null);
      if (targetContract.trim() && targetTokenId.trim()) {
        await authenticate('account', identity.sub, identity.email || 'Google アカウント');
      }
    } catch (err: any) {
      setGoogleIdentity(null);
      setZkError(String(err?.message || "Google ログインを確認できませんでした。"));
    }
  };

  // 所有者として登録するための値（Owner ID Hash / Owner ID Salt）を作る。発行者に渡してメタデータへ入れてもらう。
  const handleCreateRegistration = async () => {
    const accountId = currentAccountId();
    if (!accountId) {
      alert(GOOGLE_CLIENT_ID ? "先に Google でログインしてください。" : "アカウントIDを入力してください。");
      return;
    }
    const poseidon = await buildPoseidon();
    const salt = randomSalt();
    setRegistration({ hash: hashOwnerId(poseidon, accountId, salt), salt });
    setRegistrationCopied(false);
  };

  const registrationText = registration ? JSON.stringify(ownerIdAttributes(registration), null, 2) : '';
  const handleCopyRegistration = async () => {
    try {
      await navigator.clipboard.writeText(registrationText);
      setRegistrationCopied(true);
    } catch {
      setRegistrationCopied(false);
    }
  };

  const handleMint = () => {
    if (!mintContract || !mintURI) {
      alert("コントラクトアドレスとURIを入力してください。");
      return;
    }
    setTxAction('mint');
    writeContract({
      address: mintContract as `0x${string}`,
      abi: contractABI,
      functionName: 'safeMint',
      args: [address, mintURI], 
    });
  };

  const handleUpdate = () => {
    if (!updateContract || !updateTokenId || !updateURI) {
      alert("すべての項目を入力してください。");
      return;
    }
    setTxAction('update');
    writeContract({
      address: updateContract as `0x${string}`,
      abi: contractABI,
      functionName: 'setTokenURI',
      args: [BigInt(updateTokenId), updateURI], 
    });
  };

  // 🔒 未認証時：ZKゲート認証画面
  if (!isZkAuthenticated) {
    const inputStyle = { width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: 'white', fontSize: '15px', boxSizing: 'border-box' as const };
    const labelStyle = { display: 'block', color: '#cbd5e1', fontSize: '12px', marginBottom: '5px', fontWeight: 'bold' as const };
    const modeButton = (mode: 'account' | 'name', text: string) => (
      <button
        type="button"
        onClick={() => { setAuthMode(mode); setZkError(''); }}
        aria-pressed={authMode === mode}
        style={{ flex: 1, padding: '10px 8px', fontSize: '13px', fontWeight: 'bold', borderRadius: '8px', cursor: 'pointer', border: authMode === mode ? '1px solid #3b82f6' : '1px solid #475569', backgroundColor: authMode === mode ? '#1d4ed8' : '#0f172a', color: authMode === mode ? 'white' : '#94a3b8' }}
      >
        {text}
      </button>
    );

    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', backgroundColor: '#0f172a', fontFamily: 'sans-serif', padding: '20px' }}>
        <div style={{ backgroundColor: '#1e293b', padding: '40px', borderRadius: '16px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)', maxWidth: '520px', width: '100%', textAlign: 'center', border: '1px solid #334155' }}>
          <div style={{ fontSize: '48px', marginBottom: '10px' }}>🏎️</div>
          <h2 style={{ margin: '0 0 10px 0', fontSize: '22px', color: '#f8fafc' }}>ゼロ知識認証 (ZKP) 車検証アクセス</h2>
          <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: '1.5', marginBottom: '20px' }}>
            Google アカウント（または名前）を外部へ公開せず、オンチェーン車検証NFTに登録された所有者と一致することをローカルで数学的に証明します。
          </p>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
            {modeButton('account', 'Google アカウントで確認')}
            {modeButton('name', '名前で確認（従来方式）')}
          </div>

          <form onSubmit={handleZkAuth} style={{ textAlign: 'left' }}>
            {authMode === 'account' ? (
              <div style={{ marginBottom: '15px' }}>
                <label style={labelStyle}>1. Google アカウント</label>
                {GOOGLE_CLIENT_ID ? (
                  googleIdentity ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '12px', borderRadius: '8px', border: '1px solid #166534', backgroundColor: '#052e16', color: '#bbf7d0', fontSize: '13px' }}>
                      <span>✅ {googleIdentity.email || 'Google アカウント'} でログイン中</span>
                      <button type="button" onClick={() => { setGoogleIdentity(null); setRegistration(null); }} style={{ background: 'none', border: 'none', color: '#93c5fd', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>
                        別のアカウントにする
                      </button>
                    </div>
                  ) : (
                    <GoogleSignInButton clientId={GOOGLE_CLIENT_ID} onCredential={handleGoogleCredential} onError={(message) => setZkError(message)} />
                  )
                ) : (
                  <>
                    <input
                      type="text"
                      placeholder="例: 104857600123456789012"
                      value={manualAccountId}
                      onChange={(e) => { setManualAccountId(e.target.value); setRegistration(null); }}
                      style={inputStyle}
                    />
                    <p style={{ color: '#fbbf24', fontSize: '11px', lineHeight: '1.5', margin: '6px 0 0 0' }}>
                      テスト用モード：Google のクライアントID（NEXT_PUBLIC_GOOGLE_CLIENT_ID）が未設定のため、アカウントIDを手で入力します。設定すると、ここが「Google でログイン」ボタンに変わります。
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div style={{ marginBottom: '15px' }}>
                <label style={labelStyle}>1. あなたの名前</label>
                <input
                  type="text"
                  placeholder="例: 遠雷 琥珀 / 大輔 / ランドカルリジオン"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  style={inputStyle}
                />
              </div>
            )}

            <div style={{ marginBottom: '15px' }}>
              <label style={labelStyle}>2. 検証対象NFTのコントラクトアドレス</label>
              <input
                type="text"
                placeholder="0x..."
                value={targetContract}
                onChange={(e) => setTargetContract(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: '25px' }}>
              <label style={labelStyle}>3. トークンID</label>
              <input
                type="text"
                placeholder="例: 1"
                value={targetTokenId}
                onChange={(e) => setTargetTokenId(e.target.value)}
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={zkLoading}
              style={{ width: '100%', padding: '14px', backgroundColor: zkLoading ? '#64748b' : '#2563eb', color: 'white', border: 'none', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold', cursor: zkLoading ? 'not-allowed' : 'pointer', transition: '0.2s' }}
            >
              {zkLoading ? "オンチェーンデータ取得 & ZK証明生成中... ⏳" : "ZK証明を実行してNFTを表示 🚀"}
            </button>
          </form>

          {zkError && (
            <p role="alert" data-testid="zk-error" style={{ color: '#f87171', fontSize: '13px', marginTop: '20px', lineHeight: '1.4', textAlign: 'center' }}>{zkError}</p>
          )}

          {authMode === 'account' && (
            <details style={{ marginTop: '25px', textAlign: 'left', borderTop: '1px solid #334155', paddingTop: '15px' }}>
              <summary style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer' }}>はじめての方：所有者として登録するための値を作る</summary>
              <p style={{ color: '#94a3b8', fontSize: '12px', lineHeight: '1.6', margin: '10px 0' }}>
                上でログイン（または入力）したアカウントから、登録用の2つの値を作ります。これを発行者に渡し、NFTのメタデータの attributes に入れてもらってください。アカウントそのものは、この値からは分かりません。
              </p>
              <button type="button" onClick={handleCreateRegistration} style={{ padding: '10px 16px', backgroundColor: '#0f766e', color: 'white', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer' }}>
                登録用の値を作る
              </button>
              {registration && (
                <>
                  <pre data-testid="owner-id-registration" style={{ marginTop: '12px', padding: '12px', borderRadius: '8px', backgroundColor: '#0f172a', border: '1px solid #475569', color: '#e2e8f0', fontSize: '11px', lineHeight: '1.5', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{registrationText}</pre>
                  <button type="button" onClick={handleCopyRegistration} style={{ padding: '8px 14px', backgroundColor: '#334155', color: 'white', border: 'none', borderRadius: '8px', fontSize: '12px', cursor: 'pointer' }}>
                    {registrationCopied ? "コピーしました" : "コピーする"}
                  </button>
                </>
              )}
            </details>
          )}
        </div>
      </div>
    );
  }

  // 認証通過後のメタデータ抽出および推定価格の算出
  const verifiedMetadata = verifiedNft?.raw?.metadata || (verifiedNft as any)?.rawMetadata || {};
  const pdfAttribute = Array.isArray(verifiedMetadata.attributes) 
    ? verifiedMetadata.attributes.find((attr: any) => attr.trait_type === "車検証PDF")
    : null;

  const carSpec = parseSpecFromAttributes(verifiedMetadata.attributes || []);
  const estimatedPrice = predictCarPrice(carSpec);

  return (
    <div style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '1000px', margin: '0 auto', backgroundColor: '#f9fafb', minHeight: '100vh', textAlign: 'center' }}>
      
      {/* RainbowKit ヘッダー */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ margin: 0, fontSize: '24px' }}>車検証 NFT DApp 🏎️</h1>
        <ConnectButton />
      </div>

      {/* ZK証明成功ステータスバー */}
      <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '14px 20px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', color: '#065f46', textAlign: 'left' }}>
        <div>
          🎉 <strong>ゼロ知識証明成功:</strong> ユーザー「<strong>{verifiedBy}</strong>」の所有権が確認されました。
          {pdfAttribute && (
            <a href={pdfAttribute.value} target="_blank" rel="noreferrer" style={{ marginLeft: '15px', color: '#059669', fontWeight: 'bold', textDecoration: 'underline' }}>
              📄 車検証PDFを開く
            </a>
          )}
        </div>
        <button 
          onClick={() => { setIsZkAuthenticated(false); setVerifiedNft(null); setUserName(''); }} 
          style={{ backgroundColor: 'transparent', border: '1px solid #6ee7b7', borderRadius: '4px', padding: '4px 10px', color: '#065f46', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
        >
          再認証 🔄
        </button>
      </div>

      {/* タブメニュー */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '15px', marginBottom: '30px' }}>
        <button 
          onClick={() => setActiveTab('view')}
          style={{ padding: '12px 25px', fontSize: '15px', fontWeight: 'bold', borderRadius: '30px', cursor: 'pointer', backgroundColor: activeTab === 'view' ? '#0070f3' : '#e2e8f0', color: activeTab === 'view' ? 'white' : '#64748b', border: 'none' }}
        >
          🖼️ 認証済みNFT ＆ AI査定
        </button>
        <button 
          onClick={() => setActiveTab('mint')}
          style={{ padding: '12px 25px', fontSize: '15px', fontWeight: 'bold', borderRadius: '30px', cursor: 'pointer', backgroundColor: activeTab === 'mint' ? '#10b981' : '#e2e8f0', color: activeTab === 'mint' ? 'white' : '#64748b', border: 'none' }}
        >
          ✨ 新規NFT発行
        </button>
        <button 
          onClick={() => setActiveTab('update')}
          style={{ padding: '12px 25px', fontSize: '15px', fontWeight: 'bold', borderRadius: '30px', cursor: 'pointer', backgroundColor: activeTab === 'update' ? '#f59e0b' : '#e2e8f0', color: activeTab === 'update' ? 'white' : '#64748b', border: 'none' }}
        >
          🔄 URIデータ更新
        </button>
      </div>

      {!isConnected ? (
        <p style={{ marginTop: '50px', fontSize: '16px', color: '#64748b' }}>
          機能を利用するには右上の Connect Wallet ボタンからウォレットを接続してください。
        </p>
      ) : (
        <>
          {activeTab === 'view' && verifiedNft && (
            <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '30px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', textAlign: 'left', maxWidth: '680px', margin: '0 auto' }}>
              
              {/* 1. 車両・NFT基本情報 */}
              <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '25px' }}>
                <img src={resolveImageUrl(verifiedNft)} alt={verifiedNft.title} style={{ width: '200px', height: '200px', objectFit: 'cover', borderRadius: '12px' }} />
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <h2 style={{ margin: '0 0 10px 0', fontSize: '22px' }}>{verifiedNft.title || verifiedNft.name || "名前なし"}</h2>
                  <p style={{ margin: '0 0 15px 0', color: '#64748b', fontSize: '14px', lineHeight: '1.5' }}>{verifiedMetadata.description || "説明なし"}</p>
                  
                  <div style={{ padding: '12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#475569', wordBreak: 'break-all' }}>
                    <div><strong>Contract:</strong> {verifiedNft.contract?.address}</div>
                    <div><strong>Token ID:</strong> {verifiedNft.tokenId}</div>
                  </div>
                </div>
              </div>

              {/* 2. 車検証NFT属性一覧（Attributes） */}
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '20px', marginBottom: '25px' }}>
                <h3 style={{ fontSize: '15px', margin: '0 0 12px 0', color: '#334155' }}>📊 車検証NFT属性 (Attributes)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px' }}>
                  {Array.isArray(verifiedMetadata.attributes) && verifiedMetadata.attributes.map((attr: any, idx: number) => (
                    <div key={idx} style={{ backgroundColor: '#f1f5f9', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', fontWeight: 'bold' }}>{attr.trait_type}</span>
                      <span style={{ fontSize: '13px', color: '#0f172a', fontWeight: '500', wordBreak: 'break-all' }}>{String(attr.value)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 🌟 3. 中古市場でのAI推定価格（詳細情報の下部に配置） */}
              <div style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '12px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '12px', color: '#0369a1', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>
                    🤖 中古市場推定価格 (対数変換・重回帰モデル分析 / 2026年基準)
                  </span>
                  <h3 style={{ margin: 0, fontSize: '32px', color: '#0c4a6e', fontWeight: '800' }}>
                    約 {estimatedPrice.toLocaleString()} <span style={{ fontSize: '18px' }}>万円</span>
                  </h3>
                  <p style={{ margin: '6px 0 0 0', fontSize: '11px', color: '#0284c7' }}>
                    適用スペック: {carSpec.carName || "その他"} / {carSpec.manufactureYear || "年式不明"}年式 / 走行 {carSpec.mileageKm?.toLocaleString() || 0} km
                  </p>
                </div>
                <div style={{ fontSize: '11px', color: '#0284c7', textAlign: 'right', borderLeft: '1px solid #bae6fd', paddingLeft: '15px' }}>
                  <strong>モデル性能評価</strong><br />
                  R²: {priceModel.精度["R2(log価格に対する)"]}<br />
                  MAE: {priceModel.精度.MAE_万円} 万円<br />
                  データ数: {priceModel.学習データ件数.toLocaleString()} 件
                </div>
              </div>

            </div>
          )}

          {activeTab === 'mint' && (
            <div style={{ maxWidth: '550px', margin: '0 auto', backgroundColor: 'white', padding: '35px', borderRadius: '16px', boxShadow: '0 10px 25px rgba(0,0,0,0.05)', textAlign: 'left' }}>
              <h2 style={{ fontSize: '20px', margin: '0 0 20px 0', color: '#10b981', textAlign: 'center' }}>✨ 新規車検証NFTの発行</h2>
              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '5px' }}>コントラクトアドレス</label>
                <input type="text" placeholder="0x..." value={mintContract} onChange={(e) => setMintContract(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
              </div>
              <div style={{ marginBottom: '25px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '5px' }}>メタデータJSON URI</label>
                <input type="text" placeholder="https://ipfs.io/ipfs/..." value={mintURI} onChange={(e) => setMintURI(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
              </div>
              <button onClick={handleMint} disabled={isPending} style={{ width: '100%', padding: '12px', fontSize: '16px', fontWeight: 'bold', border: 'none', borderRadius: '8px', backgroundColor: isPending ? '#94a3b8' : '#10b981', color: 'white', cursor: 'pointer' }}>
                {isPending ? 'トランザクション送信中... ⏳' : 'NFTを発行する'}
              </button>
              {isSuccess && txAction === 'mint' && (
                <p style={{ color: '#059669', fontSize: '13px', textAlign: 'center', marginTop: '15px' }}>🎉 発行要求が完了しました (Hash: {txHash?.slice(0, 10)}...)</p>
              )}
            </div>
          )}

          {activeTab === 'update' && (
            <div style={{ maxWidth: '550px', margin: '0 auto', backgroundColor: 'white', padding: '35px', borderRadius: '16px', boxShadow: '0 10px 25px rgba(0,0,0,0.05)', textAlign: 'left' }}>
              <h2 style={{ fontSize: '20px', margin: '0 0 20px 0', color: '#f59e0b', textAlign: 'center' }}>🔄 NFT TokenURI の更新</h2>
              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '5px' }}>コントラクトアドレス</label>
                <input type="text" placeholder="0x..." value={updateContract} onChange={(e) => setUpdateContract(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
              </div>
              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '5px' }}>トークンID</label>
                <input type="number" placeholder="1" value={updateTokenId} onChange={(e) => setUpdateTokenId(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
              </div>
              <div style={{ marginBottom: '25px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '5px' }}>新しい JSON URI</label>
                <input type="text" placeholder="https://ipfs.io/ipfs/..." value={updateURI} onChange={(e) => setUpdateURI(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', boxSizing: 'border-box' }} />
              </div>
              <button onClick={handleUpdate} disabled={isPending} style={{ width: '100%', padding: '12px', fontSize: '16px', fontWeight: 'bold', border: 'none', borderRadius: '8px', backgroundColor: isPending ? '#94a3b8' : '#f59e0b', color: 'white', cursor: 'pointer' }}>
                {isPending ? 'トランザクション送信中... ⏳' : 'URIを更新する'}
              </button>
              {isSuccess && txAction === 'update' && (
                <p style={{ color: '#d97706', fontSize: '13px', textAlign: 'center', marginTop: '15px' }}>🎉 更新要求が完了しました (Hash: {txHash?.slice(0, 10)}...)</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
