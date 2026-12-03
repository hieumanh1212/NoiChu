import type { PlayerView, RoomView } from '../../../shared/protocol';
import { Countdown } from './Countdown';

interface Props {
  room: RoomView;
  you: string | null;
  offset: number;
}

function Card({ p, room, you, offset }: Props & { p: PlayerView }) {
  const active = room.phase === 'playing' && room.turnId === p.id;
  const cls = ['pcard', p.id === you ? 'me' : '', active ? 'active' : '', p.connected ? '' : 'offline'].join(' ');
  return (
    <div className={cls}>
      <span className="pcard-avatar">{p.avatar}</span>
      <span className="pcard-info">
        <span className="pcard-name">
          {p.name}
          {p.id === room.hostId && <span title="Chủ phòng"> 👑</span>}
          {p.id === you && <small> (bạn)</small>}
        </span>
        <span className="pcard-sub">{p.connected ? statusText(room, p) : 'mất kết nối…'}</span>
      </span>
      <span className="pcard-score">{p.score}</span>
      {active && room.endsAt > 0 && !room.appeal && (
        <span className="pcard-timer">⏱ <Countdown endsAt={room.endsAt} offset={offset} tick={p.id === you} /></span>
      )}
    </div>
  );
}

function statusText(room: RoomView, p: PlayerView): string {
  if (room.phase !== 'playing') return 'sẵn sàng';
  if (room.turnId === p.id) return 'đang nghĩ…';
  return room.settings.challenges > 0 ? `bác bỏ còn ${p.challengesLeft}` : 'đang chờ';
}

function EmptySlot() {
  return (
    <div className="pcard empty">
      <span className="pcard-avatar">❔</span>
      <span className="pcard-info">
        <span className="pcard-name">Đang chờ đối thủ…</span>
        <span className="pcard-sub">gửi link mời cho bạn bè</span>
      </span>
    </div>
  );
}

export function PlayerCards(props: Props) {
  const [a, b] = props.room.players;
  return (
    <div className="pcards">
      {a ? <Card {...props} p={a} /> : <EmptySlot />}
      <span className="vs">VS</span>
      {b ? <Card {...props} p={b} /> : <EmptySlot />}
    </div>
  );
}
