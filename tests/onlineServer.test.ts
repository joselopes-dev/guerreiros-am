import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { validateServerEnvironment } from '../server/envConfig.ts';
import { buildIceConfig, inspectIceEnv } from '../server/iceConfig.ts';
import { AuthoritativeOnlineMatch } from '../server/onlineMatch.ts';
import { OnlineRoomManager, type SocketSink } from '../server/roomManager.ts';
import { createAppServer } from '../server.ts';
import {
  emptyInputMask,
  type ServerToClientMessage,
} from '../src/game/onlineTypes.ts';

class MockClient implements SocketSink {
  public messages: ServerToClientMessage[] = [];
  public closed = false;

  send(data: string): void {
    this.messages.push(JSON.parse(data) as ServerToClientMessage);
  }

  close(): void {
    this.closed = true;
  }

  lastOf<T extends ServerToClientMessage['type']>(
    type: T
  ): Extract<ServerToClientMessage, { type: T }> | undefined {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.type === type) return m as Extract<ServerToClientMessage, { type: T }>;
    }
    return undefined;
  }

  allOf<T extends ServerToClientMessage['type']>(
    type: T
  ): Array<Extract<ServerToClientMessage, { type: T }>> {
    return this.messages.filter((m) => m.type === type) as Array<
      Extract<ServerToClientMessage, { type: T }>
    >;
  }
}

test('ICE config reads STUN/TURN solely from env without fake credentials', () => {
  const noTurn = buildIceConfig({});
  assert.equal(noTurn.turnConfigured, false);
  assert.equal(noTurn.stunConfigured, true);
  assert.equal(noTurn.iceServers.length, 1);

  const withTurn = buildIceConfig({
    STUN_URLS: 'stun:stun.example.com:3478',
    TURN_URLS: 'turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349',
    TURN_USERNAME: 'u1',
    TURN_CREDENTIAL: 'p1',
  });
  assert.equal(withTurn.turnConfigured, true);
  assert.equal(withTurn.iceServers.length, 2);
  assert.equal(withTurn.iceServers[1].username, 'u1');
});

test('1-8 & 19-20: Room creation, uniqueness, join, invalid code, 3rd player block, selection, arena sync, close, anti-tamper', () => {
  const mgr = new OnlineRoomManager({ autoTick: false, roomTtlMs: 60_000, disconnectGraceMs: 5_000 });
  const c1 = new MockClient();
  const c2 = new MockClient();
  const c3 = new MockClient();
  mgr.registerSocket(c1);
  mgr.registerSocket(c2);
  mgr.registerSocket(c3);

  // 1 & 2. Create room + unique code
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'create_room', playerName: 'Ana Manaus' }));
  const joined1 = c1.lastOf('room_joined');
  assert.ok(joined1);
  assert.equal(joined1.slot, 'p1');
  assert.match(joined1.room.roomCode, /^AM-[2-9A-Z]{4}$/);
  assert.equal(joined1.room.phase, 'waiting');

  const cExtra = new MockClient();
  mgr.registerSocket(cExtra);
  mgr.handleRawMessage(cExtra, JSON.stringify({ type: 'create_room', playerName: 'Outro' }));
  const joinedExtra = cExtra.lastOf('room_joined');
  assert.ok(joinedExtra);
  assert.notEqual(joinedExtra.room.roomCode, joined1.room.roomCode);

  // 4. Reject invalid room code
  mgr.handleRawMessage(
    c2,
    JSON.stringify({ type: 'join_room', roomCode: 'AM-0000', playerName: 'Beto' })
  );
  const invalidErr = c2.lastOf('error');
  assert.equal(invalidErr?.code, 'SALA_NAO_ENCONTRADA');

  // 3 & 6. Join with valid code -> connect 2 participants
  mgr.handleRawMessage(
    c2,
    JSON.stringify({ type: 'join_room', roomCode: joined1.room.roomCode, playerName: 'Beto Rio' })
  );
  const joined2 = c2.lastOf('room_joined');
  assert.ok(joined2);
  assert.equal(joined2.slot, 'p2');
  assert.equal(joined2.room.phase, 'selecting');
  assert.equal(c1.lastOf('room_state')?.room.p2?.name, 'Beto Rio');

  // Duplicate join attempt from same participant rejected
  mgr.handleRawMessage(
    c2,
    JSON.stringify({ type: 'join_room', roomCode: joined1.room.roomCode, playerName: 'Beto Rio' })
  );
  assert.equal(c2.lastOf('error')?.code, 'DUPLICADO');

  // 5. Block 3rd player
  mgr.handleRawMessage(
    c3,
    JSON.stringify({ type: 'join_room', roomCode: joined1.room.roomCode, playerName: 'Intruso' })
  );
  assert.equal(c3.lastOf('error')?.code, 'SALA_CHEIA');

  // 7 & 8. Select characters + sync arena
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'select_fighter', fighterId: 'guerreiro_jaguar' }));
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'select_fighter', fighterId: 'mestra_artes_marciais' }));
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'select_arena', arenaId: 'ponte_rio_negro' }));

  const roomState = c2.lastOf('room_state')?.room;
  assert.equal(roomState?.arenaId, 'ponte_rio_negro');
  assert.equal(roomState?.p1?.fighterId, 'guerreiro_jaguar');
  assert.equal(roomState?.p2?.fighterId, 'mestra_artes_marciais');

  // Non-host cannot select arena
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'select_arena', arenaId: 'ponta_negra' }));
  assert.equal(c2.lastOf('error')?.code, 'APENAS_ANFITRIAO');

  // Both lock in ready -> match begins & locks fighter/arena selection
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'set_ready', ready: true }));
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'set_ready', ready: true }));
  assert.equal(c1.lastOf('room_state')?.room.phase, 'fighting');
  assert.equal(c1.lastOf('room_state')?.room.arenaLocked, true);

  // Cannot switch fighter after start
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'select_fighter', fighterId: 'noah' }));
  assert.equal(c2.lastOf('error')?.code, 'SELECAO_BLOQUEADA');

  // 20. Reject tampered HP, victory, wrong slot, flood
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'set_hp', hp: 999 }));
  assert.equal(c2.lastOf('error')?.code, 'ACAO_NAO_AUTORIZADA');

  mgr.handleRawMessage(c2, JSON.stringify({ type: 'declare_winner', matchWinner: 'p2' }));
  assert.equal(c2.lastOf('error')?.code, 'ACAO_NAO_AUTORIZADA');

  // Attempt to control P1 from P2's socket
  mgr.handleRawMessage(
    c2,
    JSON.stringify({
      type: 'input',
      roomCode: joined1.room.roomCode,
      playerId: joined1.playerId,
      slot: 'p1',
      seq: 1,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), r: true },
    })
  );
  assert.equal(c2.lastOf('error')?.code, 'SLOT_NAO_AUTORIZADO');

  // Flood rate limit
  for (let i = 0; i < 120; i++) {
    mgr.handleRawMessage(
      c1,
      JSON.stringify({
        type: 'input',
        roomCode: joined1.room.roomCode,
        playerId: joined1.playerId,
        slot: 'p1',
        seq: i + 1,
        round: 1,
        clientTime: Date.now(),
        input: emptyInputMask(),
      })
    );
  }
  assert.equal(c1.lastOf('error')?.code, 'RATE_LIMIT');

  // 19. Close room cleanly
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'leave_room' }));
  assert.ok(c2.lastOf('room_closed'));
  assert.equal(mgr.getRoomSnapshot(joined1.room.roomCode), null);

  mgr.destroy();
});

test('9-18: Authoritative combat (move, punch, kick, guard, special, HP sync, Best-of-3 rounds, disconnect/reconnect)', () => {
  const mgr = new OnlineRoomManager({ autoTick: false, roomTtlMs: 60_000, disconnectGraceMs: 10_000 });
  const c1 = new MockClient();
  const c2 = new MockClient();
  mgr.registerSocket(c1);
  mgr.registerSocket(c2);

  mgr.handleRawMessage(c1, JSON.stringify({ type: 'create_room', playerName: 'P1' }));
  const j1 = c1.lastOf('room_joined')!;
  mgr.handleRawMessage(
    c2,
    JSON.stringify({ type: 'join_room', roomCode: j1.room.roomCode, playerName: 'P2' })
  );
  const j2 = c2.lastOf('room_joined')!;
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'select_fighter', fighterId: 'guerreiro_jaguar' }));
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'select_fighter', fighterId: 'guerreira_agil' }));
  mgr.handleRawMessage(c1, JSON.stringify({ type: 'set_ready', ready: true }));
  mgr.handleRawMessage(c2, JSON.stringify({ type: 'set_ready', ready: true }));

  const code = j1.room.roomCode;
  // Advance past round_intro (95 frames)
  for (let i = 0; i < 96; i++) mgr.stepRoomMatch(code);
  let snap = c1.lastOf('match_snapshot')!.snapshot;
  assert.equal(snap.roundPhase, 'fighting');
  const startP1X = snap.p1.x;
  const startP2X = snap.p2.x;

  // 9. Transmit movement: P1 moves right, P2 moves left toward center
  let seq1 = 1;
  let seq2 = 1;
  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), r: true },
    })
  );
  mgr.handleRawMessage(
    c2,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j2.playerId,
      slot: 'p2',
      seq: seq2++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), l: true },
    })
  );
  // Duplicate seq is ignored
  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: 1,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), l: true },
    })
  );

  for (let i = 0; i < 48; i++) mgr.stepRoomMatch(code);
  snap = c1.lastOf('match_snapshot')!.snapshot;
  assert.ok(snap.p1.x > startP1X + 100);
  assert.ok(snap.p2.x < startP2X - 100);

  // Stop moving, face each other
  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: emptyInputMask(),
    })
  );
  mgr.handleRawMessage(
    c2,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j2.playerId,
      slot: 'p2',
      seq: seq2++,
      round: 1,
      clientTime: Date.now(),
      input: emptyInputMask(),
    })
  );
  mgr.stepRoomMatch(code);

  // 12. P2 holds guard -> P1 punches -> damage mitigated / blocked
  mgr.handleRawMessage(
    c2,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j2.playerId,
      slot: 'p2',
      seq: seq2++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), guard: true },
    })
  );
  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), s: true },
    })
  );
  for (let i = 0; i < 12; i++) mgr.stepRoomMatch(code);
  snap = c2.lastOf('match_snapshot')!.snapshot;
  assert.equal(snap.p2.guarding, true);
  const hpAfterGuard = snap.p2.hp;
  assert.ok(hpAfterGuard >= snap.p2.maxHp - 4);

  // 10, 11, 13, 14. P2 drops guard; P1 releases punch then executes kick and special -> P2 takes real synced damage
  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: emptyInputMask(),
    })
  );
  mgr.handleRawMessage(
    c2,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j2.playerId,
      slot: 'p2',
      seq: seq2++,
      round: 1,
      clientTime: Date.now(),
      input: emptyInputMask(),
    })
  );
  for (let i = 0; i < 20; i++) mgr.stepRoomMatch(code);

  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), kick: true },
    })
  );
  for (let i = 0; i < 20; i++) mgr.stepRoomMatch(code);
  const hpAfterKick = c1.lastOf('match_snapshot')!.snapshot.p2.hp;
  assert.ok(hpAfterKick < hpAfterGuard);

  mgr.handleRawMessage(
    c1,
    JSON.stringify({
      type: 'input',
      roomCode: code,
      playerId: j1.playerId,
      slot: 'p1',
      seq: seq1++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), special: true },
    })
  );
  for (let i = 0; i < 28; i++) mgr.stepRoomMatch(code);
  const hpAfterSpecial = c1.lastOf('match_snapshot')!.snapshot.p2.hp;
  assert.ok(hpAfterSpecial < hpAfterKick);

  // 18. Disconnect P2 during active combat -> match auto-pauses; reconnect restores exact state
  const reconnectToken2 = j2.reconnectToken;
  mgr.unregisterSocket(c2, 100_000);
  assert.equal(c1.lastOf('room_state')?.room.phase, 'paused');

  const c2Reconnected = new MockClient();
  mgr.registerSocket(c2Reconnected);
  mgr.handleRawMessage(
    c2Reconnected,
    JSON.stringify({
      type: 'reconnect_room',
      roomCode: code,
      playerId: j2.playerId,
      reconnectToken: reconnectToken2,
    })
  );
  assert.equal(c2Reconnected.lastOf('room_joined')?.slot, 'p2');
  assert.equal(c1.lastOf('room_state')?.room.phase, 'fighting');
  assert.equal(c2Reconnected.lastOf('match_snapshot')?.snapshot.p2.hp, hpAfterSpecial);

  mgr.destroy();
});

test('15-17: Best-of-3 round end, round 2 start, and match completion', () => {
  const match = new AuthoritativeOnlineMatch({
    roomCode: 'AM-TEST',
    arenaId: 'teatro_amazonas',
    p1: { name: 'P1', fighterId: 'guerreiro_da_selva' },
    p2: { name: 'P2', fighterId: 'guerreira_agil' },
  });

  for (let i = 0; i < 96; i++) match.stepFrame();
  assert.equal(match.roundState.currentRound, 1);
  assert.equal(match.roundState.roundPhase, 'fighting');

  // Move both close to center & P1 attacks until Round 1 ends
  let seq = 1;
  match.applyInputPacket('p1', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p1',
    slot: 'p1',
    seq: seq++,
    round: 1,
    clientTime: Date.now(),
    input: { ...emptyInputMask(), r: true },
  });
  match.applyInputPacket('p2', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p2',
    slot: 'p2',
    seq: 1,
    round: 1,
    clientTime: Date.now(),
    input: { ...emptyInputMask(), l: true },
  });
  for (let i = 0; i < 55; i++) match.stepFrame();

  match.applyInputPacket('p2', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p2',
    slot: 'p2',
    seq: 2,
    round: 1,
    clientTime: Date.now(),
    input: emptyInputMask(),
  });

  // P1 punches continuously until Round 1 KO
  let steps = 0;
  while (match.roundState.roundPhase === 'fighting' && steps < 600) {
    match.applyInputPacket('p1', {
      type: 'input',
      roomCode: 'AM-TEST',
      playerId: 'p1',
      slot: 'p1',
      seq: seq++,
      round: 1,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), s: steps % 2 === 0, kick: steps % 2 === 1 },
    });
    match.stepFrame();
    steps++;
  }
  assert.equal(match.roundState.roundPhase, 'round_end');
  assert.equal(match.roundState.playerRounds, 1);

  // Advance round_end -> Round 2 intro -> Round 2 fighting
  for (let i = 0; i < 210; i++) match.stepFrame();
  assert.equal(match.roundState.currentRound, 2);
  assert.equal(match.roundState.roundPhase, 'fighting');

  // Walk close again & finish Round 2
  match.applyInputPacket('p1', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p1',
    slot: 'p1',
    seq: seq++,
    round: 2,
    clientTime: Date.now(),
    input: { ...emptyInputMask(), r: true },
  });
  match.applyInputPacket('p2', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p2',
    slot: 'p2',
    seq: 3,
    round: 2,
    clientTime: Date.now(),
    input: { ...emptyInputMask(), l: true },
  });
  for (let i = 0; i < 55; i++) match.stepFrame();
  match.applyInputPacket('p2', {
    type: 'input',
    roomCode: 'AM-TEST',
    playerId: 'p2',
    slot: 'p2',
    seq: 4,
    round: 2,
    clientTime: Date.now(),
    input: emptyInputMask(),
  });

  steps = 0;
  while (match.roundState.roundPhase === 'fighting' && steps < 600) {
    match.applyInputPacket('p1', {
      type: 'input',
      roomCode: 'AM-TEST',
      playerId: 'p1',
      slot: 'p1',
      seq: seq++,
      round: 2,
      clientTime: Date.now(),
      input: { ...emptyInputMask(), s: steps % 2 === 0, kick: steps % 2 === 1 },
    });
    match.stepFrame();
    steps++;
  }
  assert.equal(match.roundState.roundPhase, 'match_end');
  assert.equal(match.roundState.matchWinner, 'player');
  assert.equal(match.roundState.playerRounds, 2);
});

test('Live HTTP + WebSocket server integration over TCP port', async () => {
  const handle = await createAppServer({ port: 0, withVite: false });
  await new Promise<void>((resolve) => handle.server.listen(0, '127.0.0.1', resolve));
  const addr = handle.server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const statusRes = await fetch(`${baseUrl}/api/online/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as { online: boolean };
  assert.equal(statusJson.online, true);

  const iceRes = await fetch(`${baseUrl}/api/online/ice-config`);
  assert.equal(iceRes.status, 200);
  const iceJson = (await iceRes.json()) as { wsPath: string; iceServers: unknown[] };
  assert.equal(iceJson.wsPath, '/ws');
  assert.ok(Array.isArray(iceJson.iceServers));

  const ws1 = new WebSocket(wsUrl);
  const ws2 = new WebSocket(wsUrl);

  const waitMessage = (ws: WebSocket, type: string) =>
    new Promise<ServerToClientMessage>((resolve) => {
      const onMsg = (buf: WebSocket.RawData) => {
        const parsed = JSON.parse(buf.toString()) as ServerToClientMessage;
        if (parsed.type === type) {
          ws.off('message', onMsg);
          resolve(parsed);
        }
      };
      ws.on('message', onMsg);
    });

  await Promise.all([
    new Promise<void>((r) => ws1.once('open', () => r())),
    new Promise<void>((r) => ws2.once('open', () => r())),
  ]);

  const p1Joined = waitMessage(ws1, 'room_joined');
  ws1.send(JSON.stringify({ type: 'create_room', playerName: 'WS1' }));
  const j1 = (await p1Joined) as Extract<ServerToClientMessage, { type: 'room_joined' }>;

  const p2Joined = waitMessage(ws2, 'room_joined');
  ws2.send(JSON.stringify({ type: 'join_room', roomCode: j1.room.roomCode, playerName: 'WS2' }));
  const j2 = (await p2Joined) as Extract<ServerToClientMessage, { type: 'room_joined' }>;
  assert.equal(j2.slot, 'p2');

  // WebRTC signaling relay check over live WS
  const p2Signal = waitMessage(ws2, 'rtc_signal');
  ws1.send(JSON.stringify({ type: 'rtc_signal', signalType: 'offer', payload: { sdp: 'v=0' } }));
  const relayed = (await p2Signal) as Extract<ServerToClientMessage, { type: 'rtc_signal' }>;
  assert.equal(relayed.fromSlot, 'p1');
  assert.equal(relayed.signalType, 'offer');

  ws1.close();
  ws2.close();
  await handle.close();
});

test('Ephemeral Coturn HMAC-SHA1 TURN credentials & env validation without leaking secrets', () => {
  const secret = 'super_secret_coturn_key_for_unit_test';
  const cfg = buildIceConfig({
    TURN_URLS: 'turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349?transport=tcp',
    TURN_SHARED_SECRET: secret,
    TURN_CREDENTIAL_TTL_SEC: '1800',
  });
  const diag = inspectIceEnv({
    TURN_URLS: 'turn:turn.example.com:3478?transport=udp',
    TURN_SHARED_SECRET: secret,
  });
  assert.equal(cfg.turnConfigured, true);
  assert.equal(diag.turnMode, 'ephemeral');
  assert.equal(cfg.iceServers.length, 2);
  const turnEntry = cfg.iceServers[1];
  assert.ok(turnEntry.username && turnEntry.username.endsWith(':amazonas'));
  assert.ok(turnEntry.credential && turnEntry.credential !== secret);

  const report = validateServerEnvironment({
    NODE_ENV: 'production',
    PORT: '8080',
    TURN_URLS: 'turn:only-url.example.com:3478',
  });
  assert.equal(report.turnConfigured, false);
  assert.equal(report.port, 8080);
  assert.ok(report.warnings.some((w) => w.includes('Configuração TURN incompleta')));
});

test('Multi-room isolation: simultaneous matches stay strictly separated', () => {
  const mgr = new OnlineRoomManager({ autoTick: false });
  const a1 = new MockClient();
  const a2 = new MockClient();
  const b1 = new MockClient();
  const b2 = new MockClient();
  [a1, a2, b1, b2].forEach((c) => mgr.registerSocket(c));

  mgr.handleRawMessage(a1, JSON.stringify({ type: 'create_room', playerName: 'SalaA_P1' }));
  const codeA = a1.lastOf('room_joined')!.room.roomCode;
  mgr.handleRawMessage(a2, JSON.stringify({ type: 'join_room', roomCode: codeA, playerName: 'SalaA_P2' }));

  mgr.handleRawMessage(b1, JSON.stringify({ type: 'create_room', playerName: 'SalaB_P1' }));
  const codeB = b1.lastOf('room_joined')!.room.roomCode;
  assert.notEqual(codeA, codeB);
  mgr.handleRawMessage(b2, JSON.stringify({ type: 'join_room', roomCode: codeB, playerName: 'SalaB_P2' }));

  mgr.handleRawMessage(a1, JSON.stringify({ type: 'select_fighter', fighterId: 'lutadora_amazonica' }));
  mgr.handleRawMessage(b1, JSON.stringify({ type: 'select_fighter', fighterId: 'mestre_do_boxe' }));
  mgr.handleRawMessage(a1, JSON.stringify({ type: 'set_ready', ready: true }));
  mgr.handleRawMessage(a2, JSON.stringify({ type: 'set_ready', ready: true }));
  mgr.handleRawMessage(b1, JSON.stringify({ type: 'set_ready', ready: true }));
  mgr.handleRawMessage(b2, JSON.stringify({ type: 'set_ready', ready: true }));

  const snapA = a1.lastOf('match_snapshot')?.snapshot;
  const snapB = b1.lastOf('match_snapshot')?.snapshot;
  assert.equal(snapA?.roomCode, codeA);
  assert.equal(snapB?.roomCode, codeB);
  assert.equal(snapA?.p1.fighterId, 'lutadora_amazonica');
  assert.equal(snapB?.p1.fighterId, 'mestre_do_boxe');

  const stats = mgr.getStats();
  assert.equal(stats.activeRooms, 2);
  assert.equal(stats.activeMatches, 2);
});

test('Production static build serving, CORS allowlist, and WS origin security', async () => {
  const handle = await createAppServer({
    port: 0,
    withVite: false,
    allowedOrigins: ['https://jogo.amazonas.example'],
    silentStartupLog: true,
  });
  await new Promise<void>((resolve) => handle.server.listen(0, '127.0.0.1', resolve));
  const addr = handle.server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const indexRes = await fetch(`${baseUrl}/`);
  assert.equal(indexRes.status, 200);
  const html = await indexRes.text();
  assert.ok(html.includes('Chefões do Amazonas'));

  const healthRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://jogo.amazonas.example' },
  });
  assert.equal(healthRes.status, 200);
  assert.equal(
    healthRes.headers.get('access-control-allow-origin'),
    'https://jogo.amazonas.example'
  );
  const healthJson = (await healthRes.json()) as { ok: boolean; wsRelayReady: boolean; mode: string };
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.wsRelayReady, true);
  assert.equal(healthJson.mode, 'production');

  const blockedWs = new WebSocket(wsUrl, {
    headers: { Origin: 'https://evil-site.example' },
  });
  await new Promise<void>((resolve) => {
    blockedWs.once('unexpected-response', (_req, res) => {
      assert.equal(res.statusCode, 403);
      resolve();
    });
    blockedWs.once('error', () => resolve());
  });

  await handle.close();
});

