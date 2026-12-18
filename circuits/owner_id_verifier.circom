pragma circom 2.0.0;

include "circomlib/circuits/poseidon.circom";

// 「登録された所有者のアカウントIDを知っている」ことを、アカウントIDを明かさずに証明する回路。
//
//   秘密入力  accountId   : アカウントID（Google アカウントの sub など）を有限体の要素にしたもの
//   公開入力  salt        : NFT ごとに決めた乱数。メタデータの "Owner ID Salt"
//   公開入力  ownerIdHash : 発行時に登録した Poseidon(accountId, salt)。メタデータの "Owner ID Hash"
//
// ハッシュは回路の中で計算するので、公開されている salt と ownerIdHash だけでは証明を作れない。
// salt を NFT ごとに変えることで、同じアカウントでも NFT ごとに違うハッシュになる。
template OwnerIdVerifier() {
    signal input accountId;
    signal input salt;
    signal input ownerIdHash;

    component hasher = Poseidon(2);
    hasher.inputs[0] <== accountId;
    hasher.inputs[1] <== salt;

    hasher.out === ownerIdHash;
}

component main {public [salt, ownerIdHash]} = OwnerIdVerifier();
