pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

// 車検証NFTの所有者検証回路
//
//   name           秘密入力：利用者が入力した氏名そのもの。
//                  UTF-8 のバイト列を1つの整数（有限体の要素）にしたもの。
//   ownerNameHash  公開入力：登録されている所有者名の Poseidon ハッシュ。
//
// ハッシュは回路の「中」で計算する。
// 公開されている ownerNameHash を知っているだけでは証明を作れず、
// ハッシュすると ownerNameHash になる氏名を知っている必要がある。
template OwnerVerifier() {
    signal input name;
    signal input ownerNameHash;

    component h = Poseidon(1);
    h.inputs[0] <== name;
    h.out === ownerNameHash;
}

component main {public [ownerNameHash]} = OwnerVerifier();
