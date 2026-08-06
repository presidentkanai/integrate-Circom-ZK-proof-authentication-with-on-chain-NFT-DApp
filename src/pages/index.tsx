import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, useWriteContract } from 'wagmi';
import { useState } from 'react';
import { Alchemy, Network } from 'alchemy-sdk';
import * as snarkjs from 'snarkjs';
import { buildPoseidon } from 'circomlibjs';

// 🌟 Alchemy設定
const settings = {
  apiKey: "YZDMzidi9ZrZYerpOncqg",
  network: Network.MATIC_AMOY,
};
const alchemy = new Alchemy(settings);

// 🌟 コントラクトABI (safeMint, setTokenURI)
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

// 🔒 文字列を Poseidon ハッシュ値に変換する補助関数
async function hashName(poseidon: any, nameStr: string) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(nameStr.trim());
  let num = 0n;
  for (let i = 0; i < bytes.length; i++) {
    num = (num << 8n) + BigInt(bytes[i]);
  }
  return poseidon.F.toString(poseidon([num]));
}

export default function Home() {
  const { address, isConnected } = useAccount();

  // 🔒 ゲート認証用ステート（入力フォーム）
  const [userName, setUserName] = useState('');
  const [targetContract, setTargetContract] = useState('');
  const [targetTokenId, setTargetTokenId] = useState('');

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

  // 🔒 オンチェーンNFTメタデータ動的取得 ＆ ZK証明生成処理
  const handleZkAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !targetContract.trim() || !targetTokenId.trim()) {
      alert("「あなたの名前」「コントラクトアドレス」「トークンID」をすべて入力してください。");
      return;
    }

    setZkLoading(true);
    setZkError('');

    try {
      // 1. Alchemyから実データのオンチェーンNFTメタデータを取得
      const fetchedNft = await alchemy.nft.getNftMetadata(targetContract.trim(), targetTokenId.trim());
      const rawMetadata = fetchedNft.raw?.metadata || (fetchedNft as any).rawMetadata || {};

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

      // 3. Poseidon ハッシュ値の計算
      const poseidon = await buildPoseidon();
      const myNameHash = await hashName(poseidon, userName);
      const ownerNameHash = await hashName(poseidon, onChainOwnerName);

      // 4. Circom 回路への入力パラメーター
      const circuitInputs = {
        myNameHash: myNameHash,
        ownerNameHash: ownerNameHash
      };

      // 5. ローカルの snarkjs で ZK Proof を計算
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        circuitInputs,
        "/zk/owner_verifier.wasm",
        "/zk/owner_verifier_final.zkey"
      );

      // 6. 認証成功時：該当するNFTデータのみをセットしてDApp画面を開く
      if (proof && publicSignals) {
        setVerifiedNft(fetchedNft);
        setIsZkAuthenticated(true);
      }
    } catch (err: any) {
      console.error("ZK証明エラー:", err);
      setZkError(err.message || "入力された名前とオンチェーンNFTの Owner Name が一致しません（数学的制約エラー）。");
    } finally {
      setZkLoading(false);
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

  // 🔒 未認証時：オンチェーンNFT指定 ＋ Circom ゼロ知識証明ゲート画面
  if (!isZkAuthenticated) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', backgroundColor: '#0f172a', fontFamily: 'sans-serif', padding: '20px' }}>
        <div style={{ backgroundColor: '#1e293b', padding: '40px', borderRadius: '16px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)', maxWidth: '520px', width: '100%', textAlign: 'center', border: '1px solid #334155' }}>
          <div style={{ fontSize: '48px', marginBottom: '10px' }}>🚗</div>
          <h2 style={{ margin: '0 0 10px 0', fontSize: '22px', color: '#f8fafc' }}>ゼロ知識認証 (ZKP) 車検証アクセス</h2>
          <p style={{ color: '#94a3b8', fontSize: '13px', lineHeight: '1.5', marginBottom: '25px' }}>
            名前テキストを外部へ公開せず、実際のオンチェーン車検証NFTの所有者属性(Owner Name)と一致することをローカルで証明します。
          </p>

          <form onSubmit={handleZkAuth} style={{ textAlign: 'left' }}>
            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', color: '#cbd5e1', fontSize: '12px', marginBottom: '5px', fontWeight: 'bold' }}>1. あなたの名前</label>
              <input 
                type="text" 
                placeholder="例: 遠雷 琥珀" 
                value={userName} 
                onChange={(e) => setUserName(e.target.value)}
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: 'white', fontSize: '15px', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ display: 'block', color: '#cbd5e1', fontSize: '12px', marginBottom: '5px', fontWeight: 'bold' }}>2. 検証対象NFTのコントラクトアドレス</label>
              <input 
                type="text" 
                placeholder="0x..." 
                value={targetContract} 
                onChange={(e) => setTargetContract(e.target.value)}
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: 'white', fontSize: '15px', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ marginBottom: '25px' }}>
              <label style={{ display: 'block', color: '#cbd5e1', fontSize: '12px', marginBottom: '5px', fontWeight: 'bold' }}>3. トークンID</label>
              <input 
                type="text" 
                placeholder="例: 1" 
                value={targetTokenId} 
                onChange={(e) => setTargetTokenId(e.target.value)}
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: 'white', fontSize: '15px', boxSizing: 'border-box' }}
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
            <p style={{ color: '#f87171', fontSize: '13px', marginTop: '20px', lineHeight: '1.4', textAlign: 'center' }}>{zkError}</p>
          )}
        </div>
      </div>
    );
  }

  // 認証成功後の DApp メイン画面
  const verifiedMetadata = verifiedNft?.raw?.metadata || (verifiedNft as any)?.rawMetadata || {};
  const pdfAttribute = Array.isArray(verifiedMetadata.attributes) 
    ? verifiedMetadata.attributes.find((attr: any) => attr.trait_type === "車検証PDF")
    : null;

  return (
    <div style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '1000px', margin: '0 auto', backgroundColor: '#f9fafb', minHeight: '100vh', textAlign: 'center' }}>
      
      {/* RainbowKit ヘッダー */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ margin: 0, fontSize: '24px' }}>車検証 NFT DApp 🚗</h1>
        <ConnectButton />
      </div>

      {/* ZK証明成功ステータスバー */}
      <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '14px 20px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', color: '#065f46', textAlign: 'left' }}>
        <div>
          🎉 <strong>ゼロ知識証明成功:</strong> ユーザー「<strong>{userName}</strong>」の所有権が確認されました。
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
      <div style={{ display: 'flex', justifyContent: 'center', gap: '15px', marginBottom: '40px' }}>
        <button 
          onClick={() => setActiveTab('view')}
          style={{ padding: '12px 25px', fontSize: '15px', fontWeight: 'bold', borderRadius: '30px', cursor: 'pointer', backgroundColor: activeTab === 'view' ? '#0070f3' : '#e2e8f0', color: activeTab === 'view' ? 'white' : '#64748b', border: 'none' }}
        >
          🖼️ 認証済みNFT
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
            <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '30px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', textAlign: 'left', maxWidth: '650px', margin: '0 auto' }}>
              <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                <img src={resolveImageUrl(verifiedNft)} alt={verifiedNft.title} style={{ width: '220px', height: '220px', objectFit: 'cover', borderRadius: '12px' }} />
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <h2 style={{ margin: '0 0 10px 0', fontSize: '22px' }}>{verifiedNft.title || verifiedNft.name || "名前なし"}</h2>
                  <p style={{ margin: '0 0 15px 0', color: '#64748b', fontSize: '14px' }}>{verifiedMetadata.description || "説明なし"}</p>
                  
                  <div style={{ padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#475569', marginBottom: '15px', wordBreak: 'break-all' }}>
                    <div><strong>Contract:</strong> {verifiedNft.contract?.address}</div>
                    <div><strong>Token ID:</strong> {verifiedNft.tokenId}</div>
                  </div>
                </div>
              </div>

              {/* 属性リスト表示 */}
              <div style={{ marginTop: '25px', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
                <h3 style={{ fontSize: '15px', margin: '0 0 12px 0', color: '#334155' }}>📊 メタデータ属性 (Attributes)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px' }}>
                  {Array.isArray(verifiedMetadata.attributes) && verifiedMetadata.attributes.map((attr: any, idx: number) => (
                    <div key={idx} style={{ backgroundColor: '#f1f5f9', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', fontWeight: 'bold' }}>{attr.trait_type}</span>
                      <span style={{ fontSize: '13px', color: '#0f172a', fontWeight: '500', wordBreak: 'break-all' }}>{String(attr.value)}</span>
                    </div>
                  ))}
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
