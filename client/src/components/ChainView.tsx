import { useEffect, useRef } from 'react';
import type { ChainItem, RoomView } from '../../../shared/protocol';
import { splitPhrase } from '../../../shared/text';

interface Props {
  room: RoomView;
  you: string | null;
}

function Bubble({ item, room, you, index }: { item: ChainItem; room: RoomView; you: string | null; index: number }) {
  const [first, second] = splitPhrase(item.text);
  const author = room.players.find((p) => p.id === item.by);
  const linked = index > 0;
  return (
    <li className={`bubble ${item.by === you ? 'mine' : 'theirs'}`}>
      <span className="bubble-avatar" title={author?.name}>{author?.avatar ?? '🙂'}</span>
      <span className="bubble-text">
        <span className={linked ? 'link-word' : ''}>{first}</span> <b>{second}</b>
      </span>
    </li>
  );
}

function EmptyChain({ room, you }: Props) {
  const starter = room.players.find((p) => p.id === room.turnId);
  const text = room.turnId === you ? 'Bạn ra chữ đầu tiên nhé!' : `${starter?.name ?? 'Đối thủ'} đang nghĩ chữ đầu tiên…`;
  return <div className="chain-empty muted">{text}</div>;
}

export function ChainView({ room, you }: Props) {
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [room.chain.length]);

  return (
    <section className="chain-wrap">
      <div className="chain-count">{room.chain.length} chữ đã nối</div>
      {room.chain.length === 0 ? (
        <EmptyChain room={room} you={you} />
      ) : (
        <ol className="chain" ref={listRef}>
          {room.chain.map((item, i) => (
            <Bubble key={`${i}-${item.text}`} item={item} room={room} you={you} index={i} />
          ))}
        </ol>
      )}
    </section>
  );
}
