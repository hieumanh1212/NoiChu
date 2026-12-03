import { useEffect, useRef, useState } from 'react';
import type { RoomView } from '../../../shared/protocol';
import { STARTERS } from '../../../shared/starters';
import { composePlay, lastSyllable } from '../../../shared/text';
import type { GameActions, Rejection } from '../lib/useGame';
import { Countdown } from './Countdown';

interface Props {
  room: RoomView;
  you: string | null;
  rejection: Rejection | null;
  actions: GameActions;
  offset: number;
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

/** Chữ không có trong từ điển đang chờ duyệt: người nhờ thì chờ, đối thủ thì bấm duyệt */
function AppealPanel({ room, you, actions, offset }: Omit<Props, 'rejection'>) {
  const appeal = room.appeal!;
  const asker = room.players.find((p) => p.id === appeal.by);
  const timer = <span className="appeal-timer">⏱ <Countdown endsAt={appeal.endsAt} offset={offset} /></span>;
  if (appeal.by === you) {
    return (
      <section className="play waiting">
        <span className="dots"><i /><i /><i /></span>
        <span>Đang chờ đối thủ duyệt chữ <b>“{appeal.text}”</b>… {timer}</span>
      </section>
    );
  }
  return (
    <section className="play mine appeal">
      <p>
        {asker?.name ?? 'Đối thủ'} nối chữ <b className="appeal-word">“{appeal.text}”</b> (không có trong từ điển).
        <br />Chữ này có nghĩa không? {timer}
      </p>
      <div className="play-actions">
        <button className="btn primary" onClick={() => actions.judge(true)}>✔ Có nghĩa</button>
        <button className="btn danger" onClick={() => actions.judge(false)}>✘ Không có nghĩa</button>
      </div>
    </section>
  );
}

export function PlayPanel(props: Props) {
  if (props.room.appeal) return <AppealPanel {...props} />;
  if (props.room.turnId !== props.you) return <WaitingPanel room={props.room} />;
  return <MyTurn {...props} />;
}

function RejectionNote({ rejection, onAppeal }: { rejection: Rejection; onAppeal: (text: string) => void }) {
  return (
    <div className="rejection">
      <p key={rejection.id} className="error shake">⚠ {rejection.reason}</p>
      {rejection.appealable && (
        <button className="btn small" onClick={() => onAppeal(rejection.text)}>
          🙋 Chữ này có nghĩa — nhờ đối thủ duyệt
        </button>
      )}
    </div>
  );
}

function TurnActions({ room, you, actions }: Omit<Props, 'rejection' | 'offset'>) {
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
      {rejection && <RejectionNote key={rejection.id} rejection={rejection} onAppeal={actions.appeal} />}
      <TurnActions room={room} you={you} actions={actions} />
    </section>
  );
}
