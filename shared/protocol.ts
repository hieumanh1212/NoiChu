// Giao thức trao đổi giữa client và server (dùng chung cho cả 2 bên)

export type Phase = 'lobby' | 'playing' | 'roundEnd';

export interface Settings {
  /** Thời gian mỗi lượt (giây) */
  turnTime: number;
  /** true: phải khớp cả dấu thanh ("mưa" ≠ "múa"); false: chỉ cần khớp chữ không dấu */
  strictTone: boolean;
  /** Số lần mỗi người được bác bỏ chữ của đối thủ trong một ván */
  challenges: number;
  /** Chữ phải có trong từ điển (hoặc được đối thủ duyệt) */
  dictionary: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  turnTime: 20,
  strictTone: true,
  challenges: 2,
  dictionary: true,
};

export const TURN_TIMES = [10, 15, 20, 30, 45, 60] as const;

export const LIMITS = {
  nameLength: 20,
  chatLength: 120,
  phraseLength: 40,
  maxPlayers: 2,
  maxChallenges: 5,
  minTurnTime: 5,
  maxTurnTime: 120,
  /** Người ra chữ đầu tiên được thêm thời gian để nghĩ */
  firstTurnBonus: 10_000,
  reconnectGrace: 30_000,
  /** Thời gian đối thủ duyệt chữ; hết giờ coi như không duyệt */
  appealTime: 15_000,
  /** Bị từ chối duyệt thì còn ít nhất chừng này thời gian để nối chữ khác */
  minResumeTime: 5_000,
} as const;

export interface PlayerView {
  id: string;
  name: string;
  avatar: string;
  score: number;
  connected: boolean;
  challengesLeft: number;
}

export interface ChainItem {
  /** Cụm 2 tiếng, vd "mưa rào" */
  text: string;
  /** id người chơi đã ra chữ này */
  by: string;
}

export type EndReason = 'timeout' | 'surrender';

export interface RoundResult {
  winnerId: string | null;
  loserId: string;
  reason: EndReason;
}

/** Chữ không có trong từ điển đang chờ đối thủ duyệt (đồng hồ lượt tạm dừng) */
export interface AppealView {
  by: string;
  text: string;
  endsAt: number;
}

export interface RoomView {
  code: string;
  hostId: string | null;
  players: PlayerView[];
  settings: Settings;
  phase: Phase;
  round: number;
  /** Người đang tới lượt (pha playing) */
  turnId: string | null;
  chain: ChainItem[];
  /** Thời điểm (theo đồng hồ server) hết lượt, 0 nếu không có */
  endsAt: number;
  /** Giờ server lúc gửi, để client bù lệch đồng hồ */
  now: number;
  result: RoundResult | null;
  appeal: AppealView | null;
}

export type ChatKind = 'chat' | 'system' | 'join' | 'leave';

export interface ChatMsg {
  kind: ChatKind;
  name?: string;
  text: string;
}

export type ErrorCode = 'not_found' | 'full' | 'replaced';

export type ClientMsg =
  | { t: 'hello'; playerId: string; name: string; avatar: string; create: boolean }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'start' }
  | { t: 'next' }
  | { t: 'lobby' }
  | { t: 'play'; text: string }
  | { t: 'challenge' }
  | { t: 'surrender' }
  /** Nhờ đối thủ duyệt một chữ không có trong từ điển */
  | { t: 'appeal'; text: string }
  /** Đối thủ trả lời: chữ có nghĩa hay không */
  | { t: 'judge'; accept: boolean }
  | { t: 'chat'; text: string }
  | { t: 'ping' };

export type ServerMsg =
  | { t: 'welcome'; you: string; room: RoomView }
  | { t: 'room'; room: RoomView }
  | { t: 'chat'; msg: ChatMsg }
  /** Chữ vừa gửi không hợp lệ (chỉ gửi cho người vừa nối). appealable: được nhờ đối thủ duyệt */
  | { t: 'rejected'; text: string; reason: string; appealable?: boolean }
  | { t: 'error'; code: ErrorCode; message: string };

export const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
