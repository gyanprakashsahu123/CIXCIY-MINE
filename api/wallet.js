const { env, rpc, makePayload, checkPayload, getState, refreshOnchain, route } = require('../lib/core');
const { proofOrThrow, jettonBalance } = require('../lib/ton');
module.exports = route(async ({ uid, body }) => {
  switch (body.action) {
    case 'payload': return { payload: makePayload(uid) };
    case 'connect': {
      const { account, proof } = body;
      if (!account || !proof) throw new Error('PROOF_BAD_FORMAT');
      if (!checkPayload(uid, proof.payload)) throw new Error('PROOF_PAYLOAD_EXPIRED'); // challenge older than 10 min, or not issued to this user
      const addr = proofOrThrow({ account, proof }, env('APP_DOMAIN'));
      await rpc('set_wallet', { uid, addr, bal: await jettonBalance(addr) });
      return { state: await getState(uid) };
    }
    case 'refresh': await refreshOnchain(uid, 30, true); return { state: await getState(uid) };
    case 'disconnect': await rpc('clear_wallet', { uid }); return { state: await getState(uid) };
    default: throw new Error('BAD_ACTION');
  }
});
