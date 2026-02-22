# Longevity Hub (Static SPA)

แอปเดโมแนวคิด "Don't-Die Toolkit" พร้อมแชทบอท และแดชบอร์ดข้อมูลจาก World Bank

โครงสร้าง
- index.html — หน้าเว็บหลักและนาเวกชัน
- web/
  - main.js — บูตระบบและเราท์เตอร์
  - router.js — hash router
  - state.js — เก็บประเทศที่เลือก
  - worldbank.js — ฟังก์ชันดึง World Bank API
  - views/
    - dashboard.js — เลือกประเทศ + สถิติ + กราฟ Life Expectancy
    - protocol.js — เช็คลิสต์ "Don't-Die" เก็บสถานะใน localStorage
    - chat.js — แชทบอทกึ่ง rule-based อ้างอิงข้อมูล World Bank

การใช้งาน (Frontend)
1) เปิดไฟล์ [index.html](./index.html) ด้วยเว็บเบราเซอร์
2) ไปที่แท็บ Dashboard เพื่อเลือกประเทศและดูสถิติ
3) ไปที่แท็บ Protocol เพื่อใช้เช็คลิสต์นิสัยลดความเสี่ยง
4) ไปที่แท็บ Chat เพื่อถามคำถาม เช่น
   - "life expectancy ไทยเท่าไหร่"
   - "โปรโตคอลไม่ตาย"
   - "obesity ในประเทศปัจจุบันเป็นเท่าไหร่"

ข้อมูล
- ใช้ World Bank Open Data API (ไม่ต้องมี API key)
- ตัวชี้วัดที่ใช้:
  - SP.DYN.LE00.IN — Life expectancy at birth
  - SH.DYN.MORT — Under-5 mortality rate
  - SH.XPD.CHEX.PC.CD — Current health expenditure per capita (US$)
  - SH.STA.OB18.ZS — Obesity, 18+, prevalence (%)
  - SP.POP.TOTL — Population

Backend (Python FastAPI — ครบทุก API ที่ frontend ใช้)
- [backend/py/app.py](./backend/py/app.py) รองรับ:
  - **POST /api/chat** — แชทบอท (OpenAI + fallback rule-based, Tavily ถ้ามี)
  - **POST /api/auth/request-otp** — ส่งรหัส OTP ทางอีเมล (หรือพิมพ์ในเทอร์มินัลถ้าไม่ตั้ง SMTP)
  - **POST /api/auth/verify-otp** — ยืนยัน OTP ได้ token
  - **GET /api/account** — โหลดน้ำหนัก/ส่วนสูง (ต้องส่ง Authorization: Bearer &lt;token&gt;)
  - **POST /api/account** — บันทึกน้ำหนัก/ส่วนสูง
  - **GET /api/checklist?userId=** — โหลดสถานะเช็คลิสต์
  - **POST /api/checklist** — บันทึกเช็คลิสต์
  - **GET /api/plan?country=** — แผนระยะสั้น/ระยะยาวตามประเทศ
- ใช้ MongoDB (MONGO_URI) เก็บ sessions, accounts, checklists, chats
- Go API: [backend/go/main.go](./backend/go/main.go) — ทางเลือกเดิม (health, checklist, proxy chat)

ตั้งค่าแวดล้อม
- คัดลอก [.env.example](./.env.example) เป็น .env แล้วแก้ค่า MONGO_URI, DB_NAME, PY_SERVICE_URL, PORT
- ตั้งค่า OpenAI/Tavily ถ้าต้องการให้แชทฉลาดขึ้น:
  - OPENAI_API_KEY, OPENAI_MODEL (เช่น gpt-4o-mini)
  - TAVILY_API_KEY (เปิดให้บอทค้นเว็บล่าสุดและแสดงอ้างอิง)

รันด้วย Docker Compose
```bash
docker compose up --build
```
- Go API ที่ http://localhost:8000
- Python service ที่ http://localhost:8001
- เปิด index.html เป็น frontend ที่เรียกไปยัง /api/*

รันด้วยเครื่องมือท้องถิ่น
- **Python (รันแอป + API ที่เดียว)** — เหมาะสำหรับ dev
```bash
cd backend/py
pip install -r requirements.txt
set SERVE_STATIC=1
set MONGO_URI=mongodb://localhost:27017
uvicorn app:app --host 0.0.0.0 --port 8000
```
  - เปิด http://localhost:8000 จะได้ทั้งหน้าเว็บและ /api/*
  - ถ้าไม่ตั้ง SMTP รหัส OTP จะถูกพิมพ์ในเทอร์มินัล (ใช้กรอกยืนยันได้)
- Python (API อย่างเดียว)
```bash
cd backend/py
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8001
```
- **Node.js (รันแอป + API ที่เดียว)** — ทางเลือกไม่ต้องใช้ Python
```bash
cd backend/node
npm install
set SERVE_STATIC=1
npm start
```
  - เปิด http://localhost:8000 จะได้ทั้งหน้าเว็บและ /api/*
  - รหัส OTP พิมพ์ในเทอร์มินัล (โหมด dev)
  - ดูรายละเอียด [backend/node/README.md](./backend/node/README.md)
- Go
```bash
cd backend/go
go mod download
set MONGO_URI=...
set DB_NAME=longevity
set PY_SERVICE_URL=http://localhost:8001
set OPENAI_API_KEY=...
set OPENAI_MODEL=gpt-4o-mini
set TAVILY_API_KEY=...
set PORT=8000
go run .
```

หมายเหตุ
- โค้ดนี้เป็นเดโมเพื่อการศึกษา ไม่ใช่คำแนะนำทางการแพทย์
- อย่าฝัง API key บนฝั่ง client
