import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../server/src/game';
import { LIMITS, type RoomView, type ServerMsg } from '../shared/protocol';

function setup() {
  const inbox = new Map<string, ServerMsg[]>();
  const game = new Game(
    'ABCD',
    {
      send: (id, msg) => {
        if (!inbox.has(id)) inbox.set(id, []);
        inbox.get(id)!.push(msg);
      },
    },
    () => 0, // người vào đầu tiên luôn đi trước → kết quả xác định
  );
  const msgs = (id: string) => inbox.get(id) ?? [];
  const last = <T extends ServerMsg['t']>(id: string, t: T) =>
    [...msgs(id)].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
  const room = (id = 'a'): RoomView => last(id, 'room')!.room;
  return { game, msgs, last, room };
}

/** Phòng có 2 người a (chủ phòng) và b, đã bắt đầu ván 1, a đi trước */
function started() {
  const s = setup();
  s.game.join('a', 'An', '🐱', true);
  s.game.join('b', 'Bình', '🐶', false);
  s.game.handle('a', { t: 'start' });
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('vào phòng', () => {
  it('không tạo phòng thì không vào được', () => {
    const { game, last } = setup();
    expect(game.join('x', 'X', '🙂', false)).toBe(false);
    expect(last('x', 'error')?.code).toBe('not_found');
  });

  it('tối đa 2 người', () => {
    const { game, last } = setup();
    game.join('a', 'An', '🐱', true);
    game.join('b', 'Bình', '🐶', false);
    expect(game.join('c', 'Cường', '🐸', false)).toBe(false);
    expect(last('c', 'error')?.code).toBe('full');
  });

  it('chỉ chủ phòng bắt đầu được và cần đủ 2 người', () => {
    const { game, room } = setup();
    game.join('a', 'An', '🐱', true);
    game.handle('a', { t: 'start' });
    expect(room().phase).toBe('lobby');
    game.join('b', 'Bình', '🐶', false);
    game.handle('b', { t: 'start' });
    expect(room().phase).toBe('lobby');
    game.handle('a', { t: 'start' });
    expect(room().phase).toBe('playing');
    expect(room().turnId).toBe('a');
  });
});

describe('nối chữ', () => {
  it('nối đúng thì chuyển lượt', () => {
    const { game, room } = started();
    game.handle('a', { t: 'play', text: 'Trời mưa' });
    expect(room().chain).toEqual([{ text: 'trời mưa', by: 'a' }]);
    expect(room().turnId).toBe('b');
    game.handle('b', { t: 'play', text: 'mưa rào' });
    expect(room().chain.map((c) => c.text)).toEqual(['trời mưa', 'mưa rào']);
    expect(room().turnId).toBe('a');
  });

  it('nối sai hoặc chưa tới lượt thì bị từ chối', () => {
    const { game, room, last } = started();
    game.handle('b', { t: 'play', text: 'trời mưa' });
    expect(last('b', 'rejected')?.reason).toBe('Chưa đến lượt bạn.');
    game.handle('a', { t: 'play', text: 'trời mưa' });
    game.handle('b', { t: 'play', text: 'rào chắn' });
    expect(last('b', 'rejected')?.reason).toContain('mưa');
    expect(room().turnId).toBe('b');
  });

  it('không dùng lại cụm đã có', () => {
    const { game, last } = started();
    game.handle('a', { t: 'play', text: 'mưa mưa' });
    game.handle('b', { t: 'play', text: 'mưa mưa' });
    expect(last('b', 'rejected')?.reason).toContain('đã được dùng');
  });

  it('hết giờ thì thua ván, đối thủ +1 điểm', () => {
    const { game, room } = started();
    game.handle('a', { t: 'play', text: 'trời mưa' });
    vi.advanceTimersByTime(20_000);
    const r = room();
    expect(r.phase).toBe('roundEnd');
    expect(r.result).toEqual({ winnerId: 'a', loserId: 'b', reason: 'timeout' });
    expect(r.players.find((p) => p.id === 'a')?.score).toBe(1);
  });

  it('chữ đầu tiên được cộng thêm thời gian', () => {
    const { room } = started();
    vi.advanceTimersByTime(20_000);
    expect(room().phase).toBe('playing');
    vi.advanceTimersByTime(LIMITS.firstTurnBonus);
    expect(room().phase).toBe('roundEnd');
  });

  it('chịu thua', () => {
    const { game, room } = started();
    game.handle('a', { t: 'surrender' });
    expect(room().result).toMatchObject({ winnerId: 'b', loserId: 'a', reason: 'surrender' });
  });

  it('người thua đi trước ở ván sau', () => {
    const { game, room } = started();
    game.handle('a', { t: 'play', text: 'trời mưa' });
    game.handle('b', { t: 'surrender' });
    game.handle('a', { t: 'next' });
    expect(room().phase).toBe('playing');
    expect(room().round).toBe(2);
    expect(room().turnId).toBe('b');
    expect(room().chain).toEqual([]);
  });
});

describe('bác bỏ', () => {
  it('bác bỏ thì đối thủ phải nối lại, không được dùng lại chữ cũ', () => {
    const { game, room, last } = started();
    game.handle('a', { t: 'play', text: 'trời mưa' });
    game.handle('b', { t: 'play', text: 'mưa xyz' });
    game.handle('a', { t: 'challenge' });
    expect(room().chain.map((c) => c.text)).toEqual(['trời mưa']);
    expect(room().turnId).toBe('b');
    expect(room().players.find((p) => p.id === 'a')?.challengesLeft).toBe(1);
    game.handle('b', { t: 'play', text: 'mưa xyz' });
    expect(last('b', 'rejected')?.reason).toContain('đã được dùng');
  });

  it('không bác bỏ được khi hết lượt hoặc không phải lượt mình', () => {
    const { game, room } = started();
    game.handle('a', { t: 'play', text: 'trời mưa' });
    game.handle('a', { t: 'challenge' }); // không phải lượt a
    expect(room().chain).toHaveLength(1);
    game.handle('b', { t: 'challenge' });
    game.handle('a', { t: 'play', text: 'trời gió' });
    game.handle('b', { t: 'challenge' });
    game.handle('a', { t: 'play', text: 'trời nắng' });
    game.handle('b', { t: 'challenge' }); // hết 2 lượt
    expect(room().chain.map((c) => c.text)).toEqual(['trời nắng']);
  });
});

describe('mất kết nối', () => {
  it('rời phòng giữa ván thì đối thủ thắng và về phòng chờ', () => {
    const { game, room } = setup();
    game.join('a', 'An', '🐱', true);
    game.join('b', 'Bình', '🐶', false);
    game.handle('a', { t: 'settings', settings: { turnTime: 60 } });
    game.handle('a', { t: 'start' });
    game.disconnect('b');
    expect(room().players.find((p) => p.id === 'b')?.connected).toBe(false);
    vi.advanceTimersByTime(LIMITS.reconnectGrace);
    const r = room();
    expect(r.phase).toBe('lobby');
    expect(r.players).toHaveLength(1);
    expect(r.players[0].score).toBe(1);
  });

  it('kết nối lại kịp thì giữ nguyên ván', () => {
    const { game, room } = started();
    game.handle('a', { t: 'play', text: 'trời mưa' });
    game.disconnect('b');
    vi.advanceTimersByTime(5_000);
    game.join('b', 'Bình', '🐶', false);
    expect(room().phase).toBe('playing');
    expect(room().players.every((p) => p.connected)).toBe(true);
  });
});
