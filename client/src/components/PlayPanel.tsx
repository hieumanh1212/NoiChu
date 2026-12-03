import { useEffect, useRef, useState } from 'react';
import type { RoomView } from '../../../shared/protocol';
import { STARTERS } from '../../../shared/starters';
import { composePlay, lastSyllable } from '../../../shared/text';
import type { GameActions, Rejection } from '../lib/useGame';

interface Props {
  room: RoomView;
  you: string | null;
  rejection: Rejection | null;
  actions: GameActions;
}

function WaitingPanel({ room }: { room: RoomView }) {
  const opp = room.players.find((p) => p.id === room.turnId);
  const last = room.chain.at(-1);
  return (
    <section className="play waiting">
      <span className="dots"><i /><i /><i /></span>
      <span>
        {opp?.name ?? 'Đối thủ'} đang nối
        {last && <> chữ <b>“{lastSyllable(last.text)}…”</b></>}
      </span>
    </section>
  );
}

export function PlayPanel({ room, you, rejection, actions }: Props) {
  if (room.turnId !== you) return <WaitingPanel room={room} />;
  return <MyTurn room={room} you={you} rejection={rejection} actions={actions} />;
}

function TurnActions({ room, you, actions }: Omit<Props, 'rejection'>) {
  const last = room.chain.at(-1);
  const me = room.players.find((p) => p.id === you);
  const left = me?.challengesLeft ?? 0;
  const challengeable = last && last.by !== you && left > 0 ? last : null;
  const random = () => actions.play(STARTERS[Math.floor(Math.random() * STARTERS.length)]);
  const surrender = () => confirm('Chịu thua ván này?') && actions.surrender();

  return (
    <div className="play-actions">
      {!last && <button className="btn small" onClick={random}>🎲 Chữ ngẫu nhiên</button>}
      {challengeable && (
        <button className="btn small warn" onClick={actions.challenge} title="Chữ của đối thủ không có nghĩa? Bắt họ nối lại">
          ✋ Bác bỏ “{challengeable.text}” ({left})
        </button>
      )}
      <button className="btn small danger" onClick={surrender}>🏳 Chịu thua</button>
    </div>
  );
}

function MyTurn({ room, you, rejection, actions }: Props) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const last = room.chain.at(-1);
  const prefix = last ? lastSyllable(last.text) : null;

  // Lượt mới hoặc bị bác → xóa ô nhập, focus lại
  useEffect(() => {
    setText('');
    inputRef.current?.focus();
  }, [room.chain.length]);

  useEffect(() => {
    if (rejection) inputRef.current?.select();
  }, [rejection]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = composePlay(prefix, text);
    if (value) actions.play(value);
  };

  return (
    <section className="play mine">
      <form className="play-row" onSubmit={submit}>
        {prefix && <span className="prefix">{prefix}</span>}
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={prefix ? 'gõ tiếng tiếp theo…' : 'ra chữ đầu, vd: trời mưa'}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
        />
        <button className="btn primary" type="submit" disabled={!text.trim()}>Nối</button>
      </form>
      {rejection && <p key={rejection.id} className="error shake">⚠ {rejection.reason}</p>}
      <TurnActions room={room} you={you} actions={actions} />
    </section>
  );
}
