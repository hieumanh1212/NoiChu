// Logic game Nối Chữ — thuần TypeScript, không phụ thuộc Cloudflare để dễ test.
import {
  DEFAULT_SETTINGS,
  LIMITS,
  type ChainItem,
  type ChatMsg,
  type ClientMsg,
  type EndReason,
  type ErrorCode,
  type Phase,
  type RoomView,
  type ServerMsg,
  type Settings,
} from '../../shared/protocol';
import { checkPlay, phraseKey, splitPhrase, type PlayCheck } from '../../shared/text';
import { inDictionary } from './dictionary';

export interface Transport {
  /** Gửi tin cho 1 người chơi (bỏ qua nếu đang mất kết nối) */
  send(playerId: string, msg: ServerMsg): void;
}

interface Player {
  id: string;
  name: string;
  avatar: string;
  score: number;
  connected: boolean;
  challengesLeft: number;
  leaveTimer: Timer | null;
  msgWindowStart: number;
  msgCount: number;
}

type Timer = ReturnType<typeof setTimeout>;

/** Chữ đang chờ đối thủ duyệt */
interface Pending {
  by: string;
  phrase: string;
  /** khóa chống trùng trong ván (theo cài đặt khớp dấu) */
  key: string;
  /** thời gian lượt còn lại lúc tạm dừng */
  remaining: number;
  endsAt: number;
}

const MSG_PER_SECOND = 20;

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
};

const cleanName = (raw: unknown) => String(raw ?? '').trim().slice(0, LIMITS.nameLength) || 'Người chơi';
const cleanAvatar = (raw: unknown) => Array.from(String(raw ?? '')).slice(0, 4).join('') || '🙂';

export class Game {
  readonly code: string;
  private created = false;
  private hostId: string | null = null;
  private players = new Map<string, Player>();
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private phase: Phase = 'lobby';
  private round = 0;
  private turnId: string | null = null;
  private chain: ChainItem[] = [];
  private used = new Set<string>();
  private endsAt = 0;
  private result: RoomView['result'] = null;
  private lastLoser: string | null = null;
  private turnTimer: Timer | null = null;
  private pending: Pending | null = null;
  private appealTimer: Timer | null = null;
  /** Chữ đối thủ đã duyệt "có nghĩa" — phòng nhớ luôn (khóa phraseKey strict) */
  private learned = new Set<string>();
  /** Chữ đã bị từ chối duyệt trong ván này — không nhờ duyệt lại được */
  private denied = new Set<string>();

  constructor(
    code: string,
    private transport: Transport,
    private rng: () => number = Math.random,
    /** Từ điển: cụm (đã tách tiếng) có nghĩa không */
    private dictionary: (syllables: string[]) => boolean = inDictionary,
  ) {
    this.code = code;
  }

  get isEmpty() {
    return this.players.size === 0;
  }

  // ───────────────────────── Kết nối ─────────────────────────

  /** Người chơi gửi 'hello'. Trả về false nếu bị từ chối. */
  join(id: string, rawName: string, rawAvatar: string, create: boolean): boolean {
    if (!this.admit(id, create)) return false;
    const name = cleanName(rawName);
    const avatar = cleanAvatar(rawAvatar);
    const existing = this.players.get(id);
    if (existing) this.reconnect(existing, name, avatar);
    else this.addPlayer(id, name, avatar);
    this.hostId ??= id;
    this.transport.send(id, { t: 'welcome', you: id, room: this.view() });
    this.broadcastRoom();
    return true;
  }

  private admit(id: string, create: boolean): boolean {
    if (this.players.has(id)) return true;
    if (!this.created) {
      if (!create) return this.reject(id, 'not_found', 'Phòng không tồn tại hoặc đã đóng.');
      this.created = true;
    }
    if (this.players.size >= LIMITS.maxPlayers) return this.reject(id, 'full', 'Phòng đã đủ 2 người chơi.');
    return true;
  }

  private reject(id: string, code: ErrorCode, message: string): false {
    this.transport.send(id, { t: 'error', code, message });
    return false;
  }

  private reconnect(p: Player, name: string, avatar: string) {
    if (p.leaveTimer) clearTimeout(p.leaveTimer);
    p.leaveTimer = null;
    if (!p.connected) this.chatAll({ kind: 'system', text: `${name} đã kết nối lại` });
    p.connected = true;
    p.name = name;
    p.avatar = avatar;
  }

  private addPlayer(id: string, name: string, avatar: string) {
    this.players.set(id, {
      id, name, avatar, score: 0, connected: true, challengesLeft: this.settings.challenges,
      leaveTimer: null, msgWindowStart: 0, msgCount: 0,
    });
    this.chatAll({ kind: 'join', text: `${name} đã vào phòng` });
  }

  /** Socket đóng. Giữ chỗ một lúc để người chơi có thể kết nối lại. */
  disconnect(id: string) {
    const p = this.players.get(id);
    if (!p?.connected) return;
    p.connected = false;
    p.leaveTimer = setTimeout(() => this.remove(id), LIMITS.reconnectGrace);
    this.chatAll({ kind: 'system', text: `${p.name} mất kết nối…` });
    this.broadcastRoom();
  }

  remove(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.leaveTimer) clearTimeout(p.leaveTimer);
    this.players.delete(id);
    if (this.players.size === 0) {
      this.reset();
      return;
    }
    this.chatAll({ kind: 'leave', text: `${p.name} đã rời phòng` });
    if (this.hostId === id) this.hostId = [...this.players.keys()][0];
    if (this.phase === 'playing') this.awardWin(id);
    if (this.phase !== 'lobby') this.toLobby();
    this.broadcastRoom();
  }

  /** Hủy toàn bộ timer (khi Durable Object bị dọn dẹp) */
  dispose() {
    this.stopTurn();
    for (const p of this.players.values()) if (p.leaveTimer) clearTimeout(p.leaveTimer);
  }

  private reset() {
    this.dispose();
    this.created = false;
    this.hostId = null;
    this.settings = { ...DEFAULT_SETTINGS };
    this.lastLoser = null;
    this.learned.clear();
    this.toLobby();
  }

  // ───────────────────────── Tin nhắn ─────────────────────────

  handle(id: string, msg: ClientMsg) {
    const p = this.players.get(id);
    if (!p || !msg || typeof msg !== 'object') return;
    if (!this.allowMessage(p)) return;

    switch (msg.t) {
      case 'settings': return this.updateSettings(id, msg.settings);
      case 'start': return this.start(id);
      case 'next': return this.next();
      case 'lobby': return this.backToLobby(id);
      case 'play': return this.play(p, msg.text);
      case 'challenge': return this.challenge(p);
      case 'surrender': return this.surrender(p);
      case 'appeal': return this.appeal(p, msg.text);
      case 'judge': return this.judge(p, msg.accept);
      case 'chat': return this.chat(p, msg.text);
      default: return;
    }
  }

  /** Chống spam: tối đa MSG_PER_SECOND tin/giây/người */
  private allowMessage(p: Player): boolean {
    const now = Date.now();
    if (now - p.msgWindowStart >= 1000) {
      p.msgWindowStart = now;
      p.msgCount = 0;
    }
    return ++p.msgCount <= MSG_PER_SECOND;
  }

  private updateSettings(id: string, s: Partial<Settings> | undefined) {
    if (id !== this.hostId || this.phase !== 'lobby' || !s || typeof s !== 'object') return;
    const cur = this.settings;
    this.settings = {
      turnTime: clampInt(s.turnTime, LIMITS.minTurnTime, LIMITS.maxTurnTime, cur.turnTime),
      strictTone: typeof s.strictTone === 'boolean' ? s.strictTone : cur.strictTone,
      challenges: clampInt(s.challenges, 0, LIMITS.maxChallenges, cur.challenges),
      dictionary: typeof s.dictionary === 'boolean' ? s.dictionary : cur.dictionary,
    };
    this.broadcastRoom();
  }

  private get readyToPlay() {
    return this.players.size === LIMITS.maxPlayers && [...this.players.values()].every((p) => p.connected);
  }

  private start(id: string) {
    if (id !== this.hostId || this.phase !== 'lobby' || !this.readyToPlay) return;
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    const ids = [...this.players.keys()];
    this.beginRound(ids[Math.floor(this.rng() * ids.length)]);
  }

  private next() {
    if (this.phase !== 'roundEnd' || !this.readyToPlay) return;
    // Người thua ván trước được đi trước
    const first = this.lastLoser && this.players.has(this.lastLoser) ? this.lastLoser : [...this.players.keys()][0];
    this.beginRound(first);
  }

  private backToLobby(id: string) {
    if (id !== this.hostId || this.phase !== 'roundEnd') return;
    this.toLobby();
    this.broadcastRoom();
  }

  private chat(p: Player, raw: unknown) {
    const text = String(raw ?? '').trim().slice(0, LIMITS.chatLength);
    if (text) this.chatAll({ kind: 'chat', name: p.name, text });
  }

  // ───────────────────────── Luật chơi ─────────────────────────

  private beginRound(firstId: string) {
    this.round++;
    this.phase = 'playing';
    this.chain = [];
    this.used.clear();
    this.denied.clear();
    this.result = null;
    for (const p of this.players.values()) p.challengesLeft = this.settings.challenges;
    this.setTurn(firstId);
    this.chatAll({ kind: 'system', text: `Ván ${this.round} bắt đầu — ${this.players.get(firstId)?.name} ra chữ đầu tiên.` });
    this.broadcastRoom();
  }

  /** Lý do không được nối lúc này, null nếu được */
  private turnBlock(p: Player): string | null {
    if (this.phase !== 'playing' || this.turnId !== p.id) return 'Chưa đến lượt bạn.';
    return this.pending ? 'Đang chờ đối thủ duyệt chữ.' : null;
  }

  private check(text: string): PlayCheck {
    const prev = this.chain.at(-1)?.text ?? null;
    const isWord = this.settings.dictionary ? (s: string[]) => this.isWord(s) : undefined;
    return checkPlay(text, prev, this.used, this.settings.strictTone, isWord);
  }

  private isWord(syllables: string[]): boolean {
    return this.dictionary(syllables) || this.learned.has(phraseKey(syllables, true));
  }

  private play(p: Player, raw: unknown) {
    const text = String(raw ?? '').slice(0, LIMITS.phraseLength);
    const block = this.turnBlock(p);
    if (block) return this.transport.send(p.id, { t: 'rejected', text, reason: block });
    const r = this.check(text);
    if (r.ok) return this.accept(p.id, r.phrase, r.key);
    this.transport.send(p.id, { t: 'rejected', text, reason: r.reason, appealable: this.canAppeal(r) });
  }

  private canAppeal(r: PlayCheck): boolean {
    return !r.ok && !!r.appeal && !this.denied.has(r.appeal.key);
  }

  /** Ghi nhận chữ hợp lệ và chuyển lượt */
  private accept(id: string, phrase: string, key: string) {
    this.chain.push({ text: phrase, by: id });
    this.used.add(key);
    this.setTurn(this.opponentOf(id)!.id);
    this.broadcastRoom();
  }

  // ───────── Nhờ duyệt chữ không có trong từ điển ─────────

  private appeal(p: Player, raw: unknown) {
    const text = String(raw ?? '').slice(0, LIMITS.phraseLength);
    if (this.turnBlock(p)) return;
    const r = this.check(text);
    if (r.ok || !r.appeal) return;
    if (this.denied.has(r.appeal.key)) {
      this.transport.send(p.id, { t: 'rejected', text, reason: 'Đối thủ đã không duyệt chữ này rồi.' });
      return;
    }
    const now = Date.now();
    this.clearTurnTimer();
    this.pending = { by: p.id, ...r.appeal, remaining: this.endsAt - now, endsAt: now + LIMITS.appealTime };
    this.appealTimer = setTimeout(() => this.resolveAppeal(false), LIMITS.appealTime);
    this.chatAll({ kind: 'system', text: `${p.name} nhờ duyệt chữ "${r.appeal.phrase}".` });
    this.broadcastRoom();
  }

  private judge(p: Player, accept: unknown) {
    if (!this.pending || this.pending.by === p.id) return;
    this.resolveAppeal(accept === true);
  }

  private resolveAppeal(accepted: boolean) {
    const a = this.pending;
    if (!a) return;
    this.clearAppeal();
    const name = this.players.get(a.by)?.name;
    if (accepted) {
      this.learned.add(phraseKey(splitPhrase(a.phrase), true));
      this.chatAll({ kind: 'system', text: `✔ "${a.phrase}" được công nhận có nghĩa.` });
      this.accept(a.by, a.phrase, a.key);
      return;
    }
    this.denied.add(a.key);
    this.chatAll({ kind: 'system', text: `✘ "${a.phrase}" không được công nhận — ${name} phải nối chữ khác.` });
    this.setTurn(a.by, Math.max(a.remaining, LIMITS.minResumeTime));
    this.broadcastRoom();
    this.transport.send(a.by, { t: 'rejected', text: a.phrase, reason: `"${a.phrase}" không được công nhận.` });
  }

  private clearAppeal() {
    if (this.appealTimer) clearTimeout(this.appealTimer);
    this.appealTimer = null;
    this.pending = null;
  }

  /** Người đang tới lượt bác bỏ chữ vừa rồi của đối thủ → đối thủ phải nối lại */
  private challenge(p: Player) {
    const last = this.chain.at(-1);
    if (this.turnBlock(p) || !last || last.by === p.id) return;
    if (p.challengesLeft <= 0) {
      this.transport.send(p.id, { t: 'rejected', text: '', reason: 'Bạn đã hết lượt bác bỏ trong ván này.' });
      return;
    }
    p.challengesLeft--;
    this.chain.pop(); // vẫn giữ trong `used` để không nối lại được chữ vừa bị bác
    const opp = this.players.get(last.by);
    this.chatAll({ kind: 'system', text: `${p.name} bác bỏ "${last.text}" — ${opp?.name} phải nối chữ khác.` });
    this.setTurn(last.by);
    this.broadcastRoom();
  }

  private surrender(p: Player) {
    if (this.phase !== 'playing') return;
    this.endRound(p.id, 'surrender');
  }

  /** Thời gian một lượt; người ra chữ đầu tiên được cộng thêm */
  private turnMs(): number {
    return this.settings.turnTime * 1000 + (this.chain.length === 0 ? LIMITS.firstTurnBonus : 0);
  }

  private setTurn(id: string, ms = this.turnMs()) {
    this.clearTurnTimer();
    this.turnId = id;
    this.endsAt = Date.now() + ms;
    this.turnTimer = setTimeout(() => this.onTimeout(), ms);
  }

  private onTimeout() {
    this.turnTimer = null;
    if (this.phase === 'playing' && this.turnId) this.endRound(this.turnId, 'timeout');
  }

  private endRound(loserId: string, reason: EndReason) {
    const winner = this.awardWin(loserId);
    this.result = { winnerId: winner?.id ?? null, loserId, reason };
    this.lastLoser = loserId;
    this.phase = 'roundEnd';
    this.stopTurn();
    const loser = this.players.get(loserId)?.name;
    const why = reason === 'timeout' ? 'hết giờ' : 'chịu thua';
    this.chatAll({ kind: 'system', text: `${loser} ${why}. ${winner?.name ?? ''} thắng ván ${this.round}! 🎉` });
    this.broadcastRoom();
  }

  /** Cộng 1 điểm cho đối thủ của người thua */
  private awardWin(loserId: string): Player | undefined {
    const winner = this.opponentOf(loserId);
    if (winner) winner.score++;
    return winner;
  }

  private toLobby() {
    this.phase = 'lobby';
    this.chain = [];
    this.used.clear();
    this.result = null;
    this.stopTurn();
  }

  private stopTurn() {
    this.clearTurnTimer();
    this.clearAppeal();
    this.turnId = null;
    this.endsAt = 0;
  }

  private clearTurnTimer() {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
  }

  private opponentOf(id: string): Player | undefined {
    return [...this.players.values()].find((p) => p.id !== id);
  }

  // ───────────────────────── Gửi trạng thái ─────────────────────────

  view(): RoomView {
    return {
      code: this.code,
      hostId: this.hostId,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, score: p.score, connected: p.connected, challengesLeft: p.challengesLeft,
      })),
      settings: { ...this.settings },
      phase: this.phase,
      round: this.round,
      turnId: this.turnId,
      chain: [...this.chain],
      endsAt: this.endsAt,
      now: Date.now(),
      result: this.result,
      appeal: this.pending && { by: this.pending.by, text: this.pending.phrase, endsAt: this.pending.endsAt },
    };
  }

  private broadcastRoom() {
    const room = this.view();
    for (const id of this.players.keys()) this.transport.send(id, { t: 'room', room });
  }

  private chatAll(msg: ChatMsg) {
    for (const id of this.players.keys()) this.transport.send(id, { t: 'chat', msg });
  }
}
