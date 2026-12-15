const crypto = require('crypto'), nacl = require('tweetnacl'), { Address, Cell, loadStateInit } = require('@ton/core');
const sha = b => crypto.createHash('sha256').update(b).digest();

/* Verifies a TON Connect "ton_proof": the wallet really controls `account.address`.
   1) stateInit hash == address, 2) public key is inside that stateInit (wallet v3/v4/v5), 3) ed25519 signature over the spec'd message. */
function proofOrThrow({ account, proof }, domain, now = Math.floor(Date.now() / 1e3)) {
  const fail = c => { throw new Error(c); };
  let addr, pub, sc, data;
  try {
    addr = Address.parseRaw(account.address); pub = Buffer.from(account.publicKey, 'hex'); sc = Cell.fromBase64(account.walletStateInit);
    data = loadStateInit(sc.beginParse()).data;
  } catch { fail('PROOF_BAD_FORMAT'); }
  if (pub.length !== 32 || !data) fail('PROOF_BAD_FORMAT');
  if (!sc.hash().equals(addr.hash)) fail('PROOF_ADDRESS_MISMATCH');
  const hasKey = [64, 65].some(o => { const s = data.beginParse(); if (s.remainingBits < o + 256) return false; s.skip(o); return s.loadBuffer(32).equals(pub); });
  if (!hasKey) fail('PROOF_KEY_MISMATCH');
  if (proof.domain.value !== domain || proof.domain.lengthBytes !== Buffer.byteLength(domain)) { console.error('ton_proof domain mismatch: wallet signed', JSON.stringify(proof.domain.value), 'but APP_DOMAIN is', JSON.stringify(domain)); fail('PROOF_DOMAIN_MISMATCH'); }
  if (Math.abs(now - proof.timestamp) > 900) fail('PROOF_STALE');
  const wc = Buffer.alloc(4); wc.writeInt32BE(addr.workChain);
  const ts = Buffer.alloc(8); ts.writeBigUInt64LE(BigInt(proof.timestamp));
  const dl = Buffer.alloc(4); dl.writeUInt32LE(proof.domain.lengthBytes);
  const msg = Buffer.concat([Buffer.from('ton-proof-item-v2/'), wc, addr.hash, dl, Buffer.from(proof.domain.value), ts, Buffer.from(proof.payload)]);
  const full = sha(Buffer.concat([Buffer.from([0xff, 0xff]), Buffer.from('ton-connect'), sha(msg)]));
  if (!nacl.sign.detached.verify(full, Buffer.from(proof.signature, 'base64'), pub)) fail('PROOF_BAD_SIGNATURE');
  return addr.toRawString();
}
const verifyProof = (...a) => { try { return proofOrThrow(...a); } catch { return null; } };

/* On-chain CXY (jetton) balance of an owner address via the TON Center v3 API. Not testable offline: see README. */
async function jettonBalance(owner) {
  const dec = BigInt(process.env.JETTON_DECIMALS || 9), u = new URL('/api/v3/jetton/wallets', process.env.TON_API_BASE || 'https://toncenter.com');
  if (!process.env.JETTON_MASTER) return 0; // pre-launch: no token yet, so every wallet holds 0 CXY (level 1)
  u.searchParams.set('owner_address', owner); u.searchParams.set('jetton_address', process.env.JETTON_MASTER); u.searchParams.set('limit', '1');
  const r = await fetch(u, { headers: process.env.TONCENTER_API_KEY ? { 'X-API-Key': process.env.TONCENTER_API_KEY } : {} });
  if (!r.ok) throw new Error('CHAIN_UNAVAILABLE');
  const w = ((await r.json()).jetton_wallets || [])[0]; if (!w) return 0;
  const b = BigInt(w.balance), d = 10n ** dec; return Number(b / d) + Number(b % d) / Number(d);
}
const friendly = raw => { try { return Address.parseRaw(raw).toString({ bounceable: false }); } catch { return raw; } };
module.exports = { verifyProof, proofOrThrow, jettonBalance, friendly };
