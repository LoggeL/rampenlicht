// Integrations-Smoke-Test: startet den Server, verbindet 2 Clients,
// spielt eine komplette Partie per Auto-Play und prüft Kernverhalten.
// Aufruf: npm run smoke (im server/-Ordner)

process.env.PORT = '34567';
process.env.FAST_TIMERS = '1';

import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, RoomView, ServerToClientEvents } from '../../shared/types';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const URL = 'http://localhost:34567';

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function ok(msg: string) {
  console.log(`✓ ${msg}`);
}

async function main() {
  await import('../src/index');
  await new Promise((r) => setTimeout(r, 300));

  const mkClient = (): Client => connect(URL, { transports: ['websocket'] });
  const alice = mkClient();
  const bob = mkClient();

  const views = new Map<Client, RoomView>();
  const track = (c: Client) =>
    c.on('roomUpdated', (v) => {
      views.set(c, v);
    });
  track(alice);
  track(bob);

  const waitFor = async (pred: () => boolean, what: string, ms = 8000) => {
    const start = Date.now();
    while (!pred()) {
      if (Date.now() - start > ms) fail(`Timeout: ${what}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  };

  alice.on('error', (m) => console.log(`  (alice error: ${m})`));
  bob.on('error', (m) => console.log(`  (bob error: ${m})`));

  // Raum erstellen & beitreten
  alice.emit('createRoom', 'Alice', 'alicekey-12345');
  await waitFor(() => !!views.get(alice)?.code, 'Raum erstellt');
  const code = views.get(alice)!.code;
  ok(`Raum erstellt: ${code}`);

  bob.emit('joinRoom', code, 'Bob', 'bobkey-12345678');
  await waitFor(() => views.get(bob)?.players.length === 2, 'Bob beigetreten');
  ok('Bob beigetreten');

  bob.emit('setReady', true);
  await waitFor(() => views.get(alice)?.players.find((p) => p.nickname === 'Bob')?.ready === true, 'Bob bereit');

  alice.emit('startGame');
  await waitFor(() => views.get(alice)?.status === 'playing', 'Spiel gestartet');
  const g0 = views.get(alice)!.game!;
  if (g0.self.hand.length !== 5) fail(`Hand hat ${g0.self.hand.length} statt 5 Karten`);
  if (g0.opponents[0].handCount !== 5) fail('Gegner-Handcount falsch');
  if ((g0.opponents[0] as unknown as Record<string, unknown>).hand !== undefined)
    fail('Redaction-Leck: Gegner-Hand sichtbar!');
  ok('Spiel gestartet, Hände korrekt redigiert');

  // Eine ganze Partie automatisch durchspielen
  let ended = false;
  alice.on('gameEnded', () => (ended = true));

  const commitIfNeeded = (c: Client) => {
    const v = views.get(c);
    const g = v?.game;
    if (v?.status === 'playing' && g?.phase === 'commit' && !g.self.commit && g.self.hand.length > 0) {
      c.emit('commit', { actorId: g.self.hand[0] });
    }
  };

  const start = Date.now();
  while (!ended) {
    if (Date.now() - start > 120000) fail('Partie nicht beendet nach 120s');
    commitIfNeeded(alice);
    commitIfNeeded(bob);
    // Reveal-/AktEnd-Phasen laufen über Server-Timer weiter
    await new Promise((r) => setTimeout(r, 100));
  }
  const final = views.get(alice)!;
  if (final.status !== 'finished') fail(`Status ${final.status} statt finished`);
  const totalApplaus = [final.game!.self.applaus, ...final.game!.opponents.map((o) => o.applaus)];
  ok(`Partie beendet. Applaus: ${totalApplaus.join(' vs ')}`);

  // Rematch
  alice.emit('rematch');
  await waitFor(() => views.get(bob)?.status === 'lobby', 'Rematch-Lobby');
  ok('Rematch führt zurück in die Lobby');

  // Reconnect-Flow: Bob trennt und kommt mit gleichem Key zurück
  bob.emit('setReady', true);
  await waitFor(() => views.get(alice)?.players.find((p) => p.nickname === 'Bob')?.ready === true, 'Bob wieder bereit');
  alice.emit('startGame');
  await waitFor(() => views.get(alice)?.status === 'playing', 'Spiel 2 gestartet');
  bob.disconnect();
  await new Promise((r) => setTimeout(r, 300));
  const bob2 = mkClient();
  track(bob2);
  bob2.emit('rejoinRoom', code, 'bobkey-12345678');
  await waitFor(() => views.get(bob2)?.game?.self.hand.length === 5, 'Bob rejoined mit Hand');
  ok('Reconnect: Bob hat Sitz und Hand zurück');

  console.log('\nAlle Smoke-Tests bestanden.');
  process.exit(0);
}

main().catch((e) => fail(String(e)));
