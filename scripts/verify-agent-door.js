// Checks the agent door's key check: each refusal says why, a newline on
// either side still matches, and no answer or log line carries a key.
const KEY = 'k'.repeat(20) + 'ABCDEFGH1234';
const door = require('../netlify/functions/hook-agent/hook-agent.js');
const logs = []; const realErr = console.error; console.error = (...a) => logs.push(a.join(' '));
let fail = 0; const check = (name, ok) => { realErr.call(console, (ok ? '  ok    ' : '  FAIL  ') + name); if (!ok) fail++; };
const ev = (auth, extra) => Object.assign({ httpMethod: 'POST', headers: Object.assign({ host: 'meandco-portal.netlify.app' }, auth == null ? {} : { authorization: auth }), body: '{"op":"nope"}' }, extra || {});

(async () => {
  delete process.env.EVERLY_AGENT_TOKEN;
  check('no portal key reads not_configured', door.checkKey(ev('Bearer ' + KEY)) === 'not_configured');
  let r = await door.handler(ev('Bearer ' + KEY));
  check('no portal key answers 503, not 401', r.statusCode === 503 && JSON.parse(r.body).reason === 'not_configured');
  process.env.EVERLY_AGENT_TOKEN = 'short';
  check('a portal key under 24 characters reads not_configured', door.checkKey(ev('Bearer short')) === 'not_configured');

  process.env.EVERLY_AGENT_TOKEN = KEY;
  r = await door.handler(ev(null));
  check('no header answers 401 no_key_sent', r.statusCode === 401 && JSON.parse(r.body).reason === 'no_key_sent');
  check('"Bearer " with nothing after it is no_key_sent', door.checkKey(ev('Bearer ')) === 'no_key_sent');
  r = await door.handler(ev('Bearer ' + KEY + 'x'));
  check('a different key answers 401 key_mismatch', r.statusCode === 401 && JSON.parse(r.body).reason === 'key_mismatch');
  check('the answer still says Not Everly', JSON.parse(r.body).error === 'Not Everly.');
  check('the right key passes', door.checkKey(ev('Bearer ' + KEY)) === 'ok');
  check('the right key passes with Authorization capitalised', door.checkKey({ headers: { Authorization: 'Bearer ' + KEY } }) === 'ok');
  check('a newline after the key in the secret still passes', door.checkKey(ev('Bearer ' + KEY + '\n')) === 'ok');
  process.env.EVERLY_AGENT_TOKEN = KEY + '\n';
  check('a newline after the key on Netlify still passes', door.checkKey(ev('Bearer ' + KEY)) === 'ok');
  process.env.EVERLY_AGENT_TOKEN = KEY;
  r = await door.handler(ev('Bearer ' + KEY));
  check('the right key gets past the door to the op check', r.statusCode !== 401 && r.statusCode !== 503);
  r = await door.handler(Object.assign(ev('Bearer ' + KEY), { httpMethod: 'GET' }));
  check('GET is still 405', r.statusCode === 405);

  const all = logs.join('\n');
  check('refusals are logged with their reason', /refused: no_key_sent/.test(all) && /refused: key_mismatch/.test(all));
  check('no log line carries a key', all.indexOf(KEY.slice(0, 12)) === -1 && all.indexOf('ABCDEFGH') === -1);
  realErr.call(console, fail ? `\n${fail} failed` : '\nall passed'); process.exit(fail ? 1 : 0);
})();
