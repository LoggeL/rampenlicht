import { io as connect } from 'socket.io-client';
const URL = 'http://localhost:3001';
const TOKEN = process.argv[2];

async function main() {
  const alice = connect(URL, { transports: ['websocket'], auth: { token: TOKEN } });
  const bob = connect(URL, { transports: ['websocket'] });
  const views = new Map<any, any>();
  for (const c of [alice, bob]) c.on('roomUpdated', (v: any) => views.set(c, v));
  const wait = async (p: () => boolean, what: string) => {
    const s = Date.now();
    while (!p()) { if (Date.now() - s > 60000) { console.error('Timeout: ' + what); process.exit(1); } await new Promise(r => setTimeout(r, 50)); }
  };
  alice.emit('createRoom', 'Lars', 'key-alice-stats1');
  await wait(() => !!views.get(alice)?.code, 'room');
  bob.emit('joinRoom', views.get(alice).code, 'Bob', 'key-bob-stats1');
  await wait(() => views.get(bob)?.players?.length === 2, 'join');
  bob.emit('setReady', true);
  await wait(() => views.get(alice)?.players?.find((p: any) => p.nickname === 'Bob')?.ready, 'ready');
  let ended = false;
  alice.on('gameEnded', () => (ended = true));
  alice.emit('startGame');
  const s = Date.now();
  while (!ended) {
    if (Date.now() - s > 90000) { console.error('game timeout'); process.exit(1); }
    for (const c of [alice, bob]) {
      const g = views.get(c)?.game;
      if (views.get(c)?.status === 'playing' && g?.phase === 'commit' && !g.self.commit && g.self.hand.length)
        c.emit('commit', { actorId: g.self.hand[0] });
    }
    await new Promise(r => setTimeout(r, 80));
  }
  console.log('Partie beendet.');
  const res = await fetch(URL + '/api/me/stats', { headers: { Authorization: 'Bearer ' + TOKEN } });
  console.log('STATS=' + JSON.stringify(await res.json()));
  process.exit(0);
}
main();
