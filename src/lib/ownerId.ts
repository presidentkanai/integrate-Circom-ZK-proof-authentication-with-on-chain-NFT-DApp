// アカウントID（Google アカウントの sub など）で所有者を確認するための共通処理。
//
// 発行時:  ownerIdHash = Poseidon(アカウントID, salt) を計算し、salt と一緒にメタデータへ入れる。
// 確認時:  回路 owner_id_verifier に、アカウントIDを秘密入力、salt と ownerIdHash を公開入力として渡す。
// アカウントIDそのものは、メタデータにも証明にも現れない。

export const OWNER_ID_HASH_TRAIT = 'Owner ID Hash';
export const OWNER_ID_SALT_TRAIT = 'Owner ID Salt';

export const OWNER_ID_WASM = '/zk/owner_id_verifier.wasm';
export const OWNER_ID_ZKEY = '/zk/owner_id_verifier_final.zkey';
export const OWNER_ID_VKEY = '/zk/owner_id_verification_key.json';

export interface OwnerIdRecord {
  hash: string; // 10進文字列
  salt: string; // 10進文字列
}

// 文字列 → UTF-8 バイト列 → 有限体の要素（10進文字列）。氏名の変換（nameToField）と同じ方式。
export function stringToField(poseidon: any, text: string): string {
  const bytes = new TextEncoder().encode(text.trim());
  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) {
    num = (num << BigInt(8)) + BigInt(bytes[i]);
  }
  return poseidon.F.toString(poseidon.F.e(num));
}

// NFT ごとの乱数。31バイト（248ビット）なので、必ず有限体の範囲に収まる。
export function randomSalt(): string {
  const bytes = new Uint8Array(31);
  globalThis.crypto.getRandomValues(bytes);
  let num = BigInt(0);
  for (let i = 0; i < bytes.length; i++) {
    num = (num << BigInt(8)) + BigInt(bytes[i]);
  }
  return num.toString();
}

export function hashOwnerId(poseidon: any, accountId: string, salt: string): string {
  return poseidon.F.toString(poseidon([BigInt(stringToField(poseidon, accountId)), BigInt(salt)]));
}

// メタデータの attributes から "Owner ID Hash" と "Owner ID Salt" を読む。どちらかが無い・数値でないときは null。
export function readOwnerIdRecord(metadata: any): OwnerIdRecord | null {
  const attributes: any[] = Array.isArray(metadata?.attributes) ? metadata.attributes : [];
  const find = (trait: string) => {
    const hit = attributes.find((attr) => String(attr?.trait_type ?? '').trim().toLowerCase() === trait.toLowerCase());
    return hit ? String(hit.value).trim() : '';
  };
  const hash = find(OWNER_ID_HASH_TRAIT);
  const salt = find(OWNER_ID_SALT_TRAIT);
  if (!/^\d+$/.test(hash) || !/^\d+$/.test(salt)) return null;
  return { hash, salt };
}

// 発行者に渡す2つの属性（メタデータの attributes にそのまま入れられる形）。
export function ownerIdAttributes(record: OwnerIdRecord) {
  return [
    { trait_type: OWNER_ID_HASH_TRAIT, value: record.hash },
    { trait_type: OWNER_ID_SALT_TRAIT, value: record.salt },
  ];
}

// 証明を作り、検証鍵で検証し、公開入力が登録値と一致することまで確かめる。
// アカウントIDが違えば回路の制約を満たせないので、fullProve が例外を投げる（呼び出し側で扱う）。
export async function proveOwnerId(
  snarkjs: any,
  poseidon: any,
  accountId: string,
  record: OwnerIdRecord,
  loadVerificationKey: () => Promise<any>,
): Promise<boolean> {
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    { accountId: stringToField(poseidon, accountId), salt: record.salt, ownerIdHash: record.hash },
    OWNER_ID_WASM,
    OWNER_ID_ZKEY,
  );
  const verificationKey = await loadVerificationKey();
  const valid = await snarkjs.groth16.verify(verificationKey, publicSignals, proof);
  return valid && publicSignals.length === 2 && publicSignals[0] === record.salt && publicSignals[1] === record.hash;
}
