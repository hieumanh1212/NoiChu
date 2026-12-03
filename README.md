# 🔗 Nối Chữ

Game nối chữ tiếng Việt chơi online tay đôi trên trình duyệt:

```
trời mưa → mưa rào → rào chắn → chắn gió → …
```

Không cần đăng ký. Tạo phòng xong gửi link cho bạn là chơi được.

- **Frontend:** React + Vite + TypeScript, host miễn phí trên **GitHub Pages**
- **Server realtime:** Cloudflare Workers + Durable Objects (WebSocket), dùng **gói Free**
- **Chi phí: 0đ**

## Luật chơi

- Mỗi phòng có **2 người**. Mỗi lượt nhập một cụm **2 tiếng**, tiếng đầu phải là tiếng cuối của cụm trước.
- Chỉ cần gõ tiếng thứ hai, tiếng đầu được điền sẵn. Gõ cả cụm cũng được.
- Chữ phải **có nghĩa**. Server kiểm tra bằng từ điển khoảng 48.000 từ 2 tiếng. Nếu chữ có nghĩa nhưng từ điển chưa có (vd "mưa phùn"), bấm **🙋 Nhờ đối thủ duyệt**: đồng hồ tạm dừng, đối thủ bấm *Có nghĩa* hoặc *Không có nghĩa* (15 giây không trả lời thì tính là không). Chữ đã được duyệt thì phòng nhớ luôn cho các ván sau.
- Không được dùng lại cụm đã có trong ván.
- Hết giờ mà chưa nối được, hoặc bấm **Chịu thua**, là thua ván. Đối thủ được 1 điểm.
- **Bác bỏ:** thấy chữ của đối thủ không hợp lý (kể cả chữ có trong từ điển) thì bấm *Bác bỏ* trong lượt của mình. Đối thủ phải nối lại bằng chữ khác. Mỗi ván có giới hạn số lần bác bỏ.
- Người thua ván trước ra chữ đầu ở ván sau. Người ra chữ đầu được thêm 10 giây. Có nút 🎲 để lấy chữ mở đầu ngẫu nhiên.

Chủ phòng chỉnh được trong phòng chờ:

| Cài đặt | Mặc định |
|---|---|
| Thời gian mỗi lượt (10–60 giây) | 20 giây |
| Số lần bác bỏ mỗi ván (0–5) | 2 |
| Phải khớp cả dấu ("mưa" không nối được "múa…") | Bật |
| Chữ phải có nghĩa (kiểm tra từ điển) | Bật |

Server tự kiểm tra: đúng 2 tiếng, chỉ dùng chữ cái tiếng Việt, khớp tiếng nối, không trùng, có trong từ điển. Kiểu bỏ dấu cũ và mới đều được tính là một ("hoà" = "hòa").

Ngoài ra còn có chat, âm thanh, và chơi được trên điện thoại. Rớt mạng hoặc tải lại trang trong vòng 30 giây thì vẫn giữ nguyên ván.

## Cấu trúc

```
noi-chu/
├── client/          React app (giao diện)
│   └── src/
│       ├── components/   Home, Lobby, PlayerCards, ChainView, PlayPanel, RoundEnd, Chat
│       └── lib/          kết nối WebSocket, state game, âm thanh
├── server/          Cloudflare Worker
│   └── src/
│       ├── index.ts      Worker + Durable Object "Room" (mỗi phòng 1 instance)
│       ├── game.ts       toàn bộ luật chơi (thuần TypeScript, có test)
│       ├── dictionary.ts tra từ điển
│       ├── dict-data.ts  dữ liệu từ điển (sinh tự động, đừng sửa tay)
│       └── extra-words.ts  cụm thông dụng bổ sung ← thêm từ ở đây
├── shared/          dùng chung 2 bên
│   ├── protocol.ts       giao thức client ↔ server, cài đặt mặc định
│   ├── text.ts           tách tiếng, so khớp dấu, kiểm tra lượt nối
│   └── starters.ts       cụm mở đầu ngẫu nhiên
├── scripts/build-dict.mjs   tạo lại dict-data.ts từ file Viet74K.txt
└── tests/           unit test (Vitest)
```

## Chạy trên máy

Cần **Node.js 20+**.

```bash
npm install
npm run dev
```

- Giao diện: http://localhost:5173
- Server: http://localhost:8787

Để thử 2 người trên cùng một máy, mở 2 tab (mỗi tab là một người chơi). Các máy dùng chung Wi-Fi có thể vào `http://<IP-máy-bạn>:5173`.

```bash
npm test                 # unit test
npm run typecheck        # kiểm tra kiểu TypeScript
```

## Đưa lên mạng (miễn phí)

Các bước giống hệt dự án `ve-doan`:

1. **Server:** `cd server && npx wrangler login && npx wrangler deploy` → được địa chỉ `https://noi-chu-server.<ten-ban>.workers.dev`.
2. **GitHub:** tạo repo Public `noi-chu`, push code lên.
3. **GitHub Pages:** Settings → Pages → Source = **GitHub Actions**. Thêm biến `VITE_SERVER_URL` = `wss://noi-chu-server.<ten-ban>.workers.dev` trong Settings → Secrets and variables → Actions → Variables. Sau đó chạy workflow *"Deploy client lên GitHub Pages"*.
4. (Tùy chọn) Thêm secret `CLOUDFLARE_API_TOKEN` để server tự deploy khi push.
5. (Tùy chọn) Đặt `ALLOWED_ORIGINS` trong [server/wrangler.jsonc](server/wrangler.jsonc) để chỉ trang của bạn kết nối được.

Server tự đóng phòng sau 30 phút không ai thao tác để tiết kiệm hạn mức gói Free.

## Tùy biến nhanh

| Muốn đổi | Sửa ở đâu |
|---|---|
| Thêm từ vào từ điển | `server/src/extra-words.ts` (cách nhau bằng dấu phẩy), rồi `npm test` |
| Cụm mở đầu ngẫu nhiên | `shared/starters.ts` (phải có trong từ điển, test sẽ báo nếu thiếu) |
| Thời gian mặc định, số lần bác bỏ, thời gian chờ kết nối lại | `DEFAULT_SETTINGS`, `LIMITS` trong `shared/protocol.ts` |
| Cách kiểm tra lượt nối | `checkPlay()` trong `shared/text.ts` |
| Cách tính điểm | `endRound()` / `awardWin()` trong `server/src/game.ts` |
| Màu sắc giao diện | biến CSS trong `:root` của `client/src/styles.css` |

## Nguồn từ điển

Từ điển lấy từ danh sách **Viet74K** của Hồ Ngọc Đức, qua [duyet/vietnamese-wordlist](https://github.com/duyet/vietnamese-wordlist), phát hành theo giấy phép **GNU GPL v2**. Chỉ giữ các từ đúng 2 tiếng. Để tạo lại dữ liệu:

```bash
curl -o Viet74K.txt https://raw.githubusercontent.com/duyet/vietnamese-wordlist/master/Viet74K.txt
node scripts/build-dict.mjs Viet74K.txt
```
