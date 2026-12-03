import { useState } from 'react';
import type { RoomView } from '../../../shared/protocol';
import type { Profile } from '../lib/identity';
import { isMuted, setMuted } from '../lib/sfx';
import { useGame } from '../lib/useGame';
import { ChainView } from './ChainView';
import { Chat } from './Chat';
import { Lobby } from './Lobby';
import { PlayerCards } from './PlayerCards';
import { PlayPanel } from './PlayPanel';
import { RoundEnd } from './RoundEnd';

interface Props {
  code: string;
  create: boolean;
  profile: Profile;
  onLeave: () => void;
}

function Message({ children, onLeave, label }: { children: React.ReactNode; onLeave: () => void; label: string }) {
  return (
    <div className="center-screen">
      <div className="card">
        {children}
        <button className="btn primary" onClick={onLeave}>{label}</button>
      </div>
    </div>
  );
}

function MuteButton() {
  const [muted, setMutedState] = useState(isMuted());
  const toggle = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  return (
    <button className="icon-btn" onClick={toggle} title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

function Topbar({ room, onLeave }: { room: RoomView; onLeave: () => void }) {
  return (
    <header className="topbar">
      <button className="logo" onClick={() => confirm('Rời khỏi phòng?') && onLeave()} title="Rời phòng">
        🔗 <span>Nối Chữ</span>
      </button>
      <div className="round">{room.round > 0 && `Ván ${room.round}`}</div>
      <div className="room-code" title="Mã phòng">#{room.code}</div>
      <MuteButton />
    </header>
  );
}

export function GameScreen({ code, create, profile, onLeave }: Props) {
  const { state, actions } = useGame(code, create, profile);
  const { room, you, status, error } = state;

  if (error) {
    return <Message onLeave={onLeave} label="Về trang chủ"><h2>😕 {error}</h2></Message>;
  }
  if (!room) {
    const text = status === 'reconnecting' ? 'Không kết nối được tới server, đang thử lại…' : 'Đang vào phòng…';
    return <Message onLeave={onLeave} label="Hủy"><div className="spinner" /><p>{text}</p></Message>;
  }

  return (
    <div className="game">
      <Topbar room={room} onLeave={onLeave} />

      {status !== 'open' && <div className="net-banner">Mất kết nối, đang kết nối lại…</div>}

      <main className="arena">
        <PlayerCards room={room} you={you} offset={state.offset} />
        {room.phase === 'lobby' ? (
          <Lobby room={room} you={you} onSettings={actions.updateSettings} onStart={actions.start} />
        ) : (
          <>
            <ChainView room={room} you={you} />
            {room.phase === 'playing' && <PlayPanel room={room} you={you} rejection={state.rejection} actions={actions} offset={state.offset} />}
            {room.phase === 'roundEnd' && <RoundEnd room={room} you={you} onNext={actions.next} onLobby={actions.toLobby} />}
          </>
        )}
      </main>

      <aside className="side-chat">
        <Chat messages={state.chat} onSend={actions.chat} />
      </aside>
    </div>
  );
}
