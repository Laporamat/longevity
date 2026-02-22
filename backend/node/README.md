# Longevity API (Node.js)

Backend ตัวเลือกสำหรับ Longevity Hub ใช้ Express รองรับ API เดียวกับ Python (auth, account, checklist, plan, chat)

## ความต้องการ

- Node.js 18+

## ติดตั้งและรัน

```bash
cd backend/node
npm install
npm start
```

หรือรันพร้อมเสิร์ฟ frontend (แอป + API ที่เดียว):

```bash
set SERVE_STATIC=1
npm start
```

จากนั้นเปิด http://localhost:8000

## ตัวแปรแวดล้อม

| ตัวแปร | คำอธิบาย |
|--------|----------|
| `PORT` | พอร์ต (ค่าเริ่มต้น 8000) |
| `SERVE_STATIC` | ตั้งเป็น 1 หรือ true เพื่อเสิร์ฟ frontend จากโฟลเดอร์โปรเจกต์ |
| `MONGO_URI` | (ถ้ามี) ต่อ MongoDB เก็บ sessions, accounts, checklists, chats |
| `DB_NAME` | ชื่อ DB (ค่าเริ่มต้น longevity) |
| `SMTP_*` | (ถ้ามี) ส่ง OTP จริง; ไม่ตั้งจะพิมพ์รหัสในเทอร์มินัล |

## API ที่รองรับ (รายการเต็มดูที่ [docs/api-list.md](../../docs/api-list.md))

- **Health:** `GET /api/health`, `GET /api/version`
- **World Bank:** `GET /api/countries`, `GET /api/health/indicators?country=`, `GET /api/health/trend?country=&indicator=`
- **Auth:** `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`
- **Account:** `GET /api/me`, `GET /api/account`, `GET /api/profile`, `POST /api/account`
- **Checklist:** `GET /api/checklist`, `POST /api/checklist`, `GET /api/protocol/items`, `GET /api/protocol/stats`
- **Logs:** `GET /api/logs`, `POST /api/logs`, `DELETE /api/logs/:date`
- **Stats:** `GET /api/stats/summary`
- **Chat:** `POST /api/chat`, `GET /api/chat/history`
- **Content:** `GET /api/plan`, `GET /api/tips`, `POST /api/feedback`

เมื่อไม่ใช้ MongoDB ข้อมูลจะเก็บในหน่วยความจำ (รีสตาร์ทแล้วหาย)
