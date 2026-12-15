const { env, rpc, makePayload, checkPayload, getState, refreshOnchain, route } = require('../lib/core');
const { verifyProof, jettonBalance } = require('../lib/ton');
module.exports = route(async ({ uid, body }) => {
  switch (body.action) {
    case 'payload': return { payload: makePayload(uid) };
    case 'connect': {
      const { account, proof } = body;
      if (!account || !proof || !checkPayload(uid, proof.payload)) throw new Error('INVALID_PROOF');
      const addr = verifyProof({ account, proof }, env('APP_DOMAIN'));
      if (!addr) throw new Error('INVALID_PROOF');
      await rpc('set_wallet', { uid, addr, bal: await jettonBalance(addr) });
      return { state: await getState(uid) };
    }
    case 'refresh': await refreshOnchain(uid, 30, true); return { state: await getState(uid) };
    case 'disconnect': await rpc('clear_wallet', { uid }); return { state: await getState(uid) };
    default: throw new Error('BAD_ACTION');
  }
});
