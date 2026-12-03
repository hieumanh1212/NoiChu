import { useEffect, useRef, useState } from 'react';
import { LIMITS } from '../../../shared/protocol';
import type { ChatEntry } from '../lib/useGame';

interface Props {
  messages: ChatEntry[];
  onSend: (text: string) => void;
}

export function Chat({ messages, onSend }: Props) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText('');
  };

  return (
    <div className="chat">
      <div className="chat-title">💬 Trò chuyện</div>
      <ul className="chat-list" ref={listRef}>
        {messages.map((m) => (
          <li key={m.id} className={`msg ${m.kind}`}>
            {m.name && <b>{m.name}: </b>}
            {m.text}
          </li>
        ))}
      </ul>
      <form className="chat-form" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhắn gì đó…"
          maxLength={LIMITS.chatLength}
        />
        <button className="btn" type="submit">Gửi</button>
      </form>
    </div>
  );
}
