import type { RoomView } from '../../../shared/protocol';

interface Props {
  room: RoomView;
  you: string | null;
  onNext: () => void;
  onLobby: () => void;
}

function resultText(room: RoomView, you: string | null) {
  const r = room.result;
  if (!r) return { title: 'Hết ván', detail: '' };
  const loser = room.players.find((p) => p.id === r.loserId);
  const who = r.loserId === you ? 'Bạn' : loser?.name ?? 'Đối thủ';
  const detail = r.reason === 'timeout' ? `${who} hết giờ.` : `${who} chịu thua.`;
  const title = r.winnerId === you ? '🎉 Bạn thắng!' : '😢 Bạn thua rồi';
  return { title, detail };
}

export function RoundEnd({ room, you, onNext, onLobby }: Props) {
  const { title, detail } = resultText(room, you);
  const ready = room.players.length === 2 && room.players.every((p) => p.connected);
  return (
    <section className={`play round-end ${room.result?.winnerId === you ? 'won' : 'lost'}`}>
      <h2>{title}</h2>
      <p className="muted">{detail} Chuỗi dài {room.chain.length} chữ.</p>
      <div className="play-actions">
        <button className="btn primary" disabled={!ready} onClick={onNext}>▶ Ván tiếp</button>
        {you === room.hostId && <button className="btn" onClick={onLobby}>⚙ Đổi cài đặt</button>}
      </div>
    </section>
  );
}
