import { useState } from 'react';
import { TURN_TIMES, type RoomView, type Settings } from '../../../shared/protocol';
import { inviteLink } from '../lib/config';

interface Props {
  room: RoomView;
  you: string | null;
  onSettings: (s: Partial<Settings>) => void;
  onStart: () => void;
}

function InviteBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      prompt('Sao chép link này gửi cho bạn bè:', link);
    }
  };
  return (
    <div className="invite">
      <div className="muted small">Gửi link này cho đối thủ của bạn</div>
      <div className="invite-row">
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
        <button className="btn primary" onClick={copy}>{copied ? '✔ Đã chép' : '📋 Chép link'}</button>
      </div>
      <div className="muted small">hoặc nhập mã phòng <b className="code">{code}</b></div>
    </div>
  );
}

function SettingsForm({ settings, editable, onSettings }: { settings: Settings; editable: boolean; onSettings: Props['onSettings'] }) {
  return (
    <div className="settings">
      <label>
        <span>⏱ Thời gian mỗi lượt</span>
        <select disabled={!editable} value={settings.turnTime} onChange={(e) => onSettings({ turnTime: Number(e.target.value) })}>
          {TURN_TIMES.map((t) => <option key={t} value={t}>{t} giây</option>)}
        </select>
      </label>
      <label>
        <span>✋ Lượt bác bỏ mỗi ván</span>
        <select disabled={!editable} value={settings.challenges} onChange={(e) => onSettings({ challenges: Number(e.target.value) })}>
          {[0, 1, 2, 3, 5].map((n) => <option key={n} value={n}>{n === 0 ? 'Không cho bác bỏ' : `${n} lần`}</option>)}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" disabled={!editable} checked={settings.dictionary} onChange={(e) => onSettings({ dictionary: e.target.checked })} />
        <span>Chữ phải có nghĩa <small className="muted">(kiểm tra từ điển; chữ ngoài từ điển thì nhờ đối thủ duyệt)</small></span>
      </label>
      <label className="check">
        <input type="checkbox" disabled={!editable} checked={settings.strictTone} onChange={(e) => onSettings({ strictTone: e.target.checked })} />
        <span>Phải khớp cả dấu <small className="muted">(“mưa” → “mưa…”, không được “múa…”)</small></span>
      </label>
    </div>
  );
}

export function Lobby({ room, you, onSettings, onStart }: Props) {
  const isHost = you === room.hostId;
  const ready = room.players.length === 2 && room.players.every((p) => p.connected);
  const host = room.players.find((p) => p.id === room.hostId);
  return (
    <section className="panel lobby">
      <h2>Phòng chờ</h2>
      {!ready && <InviteBox code={room.code} />}
      <SettingsForm settings={room.settings} editable={isHost} onSettings={onSettings} />
      <Rules />
      {isHost ? (
        <button className="btn primary big" disabled={!ready} onClick={onStart}>
          {ready ? '▶ Bắt đầu' : 'Chờ đủ 2 người…'}
        </button>
      ) : (
        <p className="muted">Chờ {host?.name ?? 'chủ phòng'} bắt đầu…</p>
      )}
    </section>
  );
}

function Rules() {
  return (
    <details className="rules">
      <summary>📖 Luật chơi</summary>
      <ul>
        <li>Mỗi lượt nhập một cụm <b>2 tiếng</b>, tiếng đầu phải là tiếng cuối của cụm trước. Ví dụ: <i>trời mưa → mưa rào → rào chắn…</i></li>
        <li>Chỉ cần gõ tiếng thứ hai, tiếng đầu đã được điền sẵn.</li>
        <li>Chữ phải <b>có nghĩa</b>: được kiểm tra bằng từ điển ~48.000 từ. Chữ có nghĩa mà từ điển chưa có thì bấm <b>Nhờ đối thủ duyệt</b> (đồng hồ tạm dừng trong lúc chờ).</li>
        <li>Không được dùng lại cụm đã có trong ván.</li>
        <li>Hết giờ mà chưa nối được, hoặc bấm <b>Chịu thua</b> → thua ván, đối thủ được 1 điểm.</li>
        <li>Thấy đối thủ bịa chữ? Bấm <b>Bác bỏ</b> trong lượt của bạn để bắt họ nối lại.</li>
        <li>Người thua ván trước sẽ ra chữ đầu ở ván sau.</li>
      </ul>
    </details>
  );
}
