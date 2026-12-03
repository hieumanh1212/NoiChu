import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMsg, ClientMsg, RoomView, ServerMsg, Settings } from '../../../shared/protocol';
import { wsUrl } from './config';
import { Connection, type Status } from './connection';
import { getPlayerId, type Profile } from './identity';
import { sfx } from './sfx';

export interface ChatEntry extends ChatMsg {
  id: number;
}

export interface Rejection {
  id: number;
  text: string;
  reason: string;
  appealable: boolean;
}

export interface GameState {
  status: Status;
  you: string | null;
  room: RoomView | null;
  chat: ChatEntry[];
  rejection: Rejection | null;
  error: string | null;
  /** chênh lệch đồng hồ: giờ server - giờ máy */
  offset: number;
}

const initial: GameState = {
  status: 'connecting', you: null, room: null, chat: [], rejection: null, error: null, offset: 0,
};

let seq = 0;

/** Phát âm thanh theo thay đổi trạng thái phòng */
function playSounds(prev: RoomView | null, room: RoomView, you: string | null) {
  if (!prev) return;
  if (prev.phase !== 'roundEnd' && room.phase === 'roundEnd') endSound(room, you);
  else if (room.phase === 'playing') turnSound(prev, room, you);
}

function endSound(room: RoomView, you: string | null) {
  if (room.result?.winnerId === you) sfx.win();
  else sfx.lose();
}

function turnSound(prev: RoomView, room: RoomView, you: string | null) {
  if (room.appeal && !prev.appeal && room.appeal.by !== you) sfx.yourTurn();
  else if (room.chain.length < prev.chain.length) sfx.challenge();
  else if (room.turnId === you && prev.turnId !== you) sfx.yourTurn();
  else if (room.chain.length > prev.chain.length) sfx.played();
}

function chatSound(msg: ChatMsg) {
  if (msg.kind === 'join') sfx.join();
  else if (msg.kind === 'chat') sfx.message();
}

/** Lượt chơi đã đổi (người đi, độ dài chuỗi, trạng thái duyệt) → bỏ thông báo lỗi cũ */
function turnChanged(prev: RoomView | null, room: RoomView): boolean {
  if (!prev) return true;
  return prev.turnId !== room.turnId || prev.chain.length !== room.chain.length || !!prev.appeal !== !!room.appeal;
}

function applyRoom(s: GameState, room: RoomView): GameState {
  playSounds(s.room, room, s.you);
  const rejection = turnChanged(s.room, room) ? null : s.rejection;
  return { ...s, room, offset: room.now - Date.now(), rejection };
}

function reduce(s: GameState, m: ServerMsg): GameState {
  switch (m.t) {
    case 'welcome':
      return { ...s, you: m.you, room: m.room, offset: m.room.now - Date.now(), error: null };
    case 'room':
      return applyRoom(s, m.room);
    case 'chat':
      chatSound(m.msg);
      return { ...s, chat: [...s.chat.slice(-199), { ...m.msg, id: ++seq }] };
    case 'rejected':
      sfx.rejected();
      return { ...s, rejection: { id: ++seq, text: m.text, reason: m.reason, appealable: !!m.appealable } };
    case 'error':
      return { ...s, error: m.message };
    default:
      return s;
  }
}

export function useGame(code: string, create: boolean, profile: Profile) {
  const [state, setState] = useState<GameState>(initial);
  const connRef = useRef<Connection | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    setState(initial);
    const conn = new Connection(
      wsUrl(code),
      () => ({
        t: 'hello',
        playerId: getPlayerId(),
        name: profileRef.current.name,
        avatar: profileRef.current.avatar,
        create,
      }),
      (m) => setState((s) => reduce(s, m)),
      (status) => setState((s) => ({ ...s, status })),
    );
    connRef.current = conn;
    conn.connect();
    return () => {
      conn.close();
      connRef.current = null;
    };
  }, [code, create]);

  const send = useCallback((msg: ClientMsg) => connRef.current?.send(msg), []);

  const actions = useMemo(
    () => ({
      start: () => send({ t: 'start' }),
      next: () => send({ t: 'next' }),
      toLobby: () => send({ t: 'lobby' }),
      play: (text: string) => send({ t: 'play', text }),
      challenge: () => send({ t: 'challenge' }),
      surrender: () => send({ t: 'surrender' }),
      appeal: (text: string) => send({ t: 'appeal', text }),
      judge: (accept: boolean) => send({ t: 'judge', accept }),
      chat: (text: string) => send({ t: 'chat', text }),
      updateSettings: (settings: Partial<Settings>) => send({ t: 'settings', settings }),
    }),
    [send],
  );

  return { state, actions };
}

export type GameActions = ReturnType<typeof useGame>['actions'];
