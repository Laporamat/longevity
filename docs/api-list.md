# Longevity API รายการ endpoints

รองรับทั้ง **Node** (`backend/node`) และ **Python** (`backend/py`) — path อยู่ภายใต้ `/api` (ยกเว้น Python ที่มี prefix `/api` อยู่แล้ว)

## สุขภาพเซิร์ฟเวอร์ และเวอร์ชัน
| Method | Path | คำอธิบาย |
|--------|------|----------|
| GET | /api/health | สถานะเซิร์ฟเวอร์ (ok, ts, db) |
| GET | /api/version | เวอร์ชันแอป (version, name) |

## ประเทศ และตัวชี้วัด (World Bank)
| Method | Path | Query | คำอธิบาย |
|--------|------|--------|----------|
| GET | /api/countries | — | รายชื่อประเทศ (id, name, region) |
| GET | /api/health/indicators | country=THA | ตัวชี้วัดล่าสุด (lifeExpectancy, mortalityUnder5, healthSpendPerCapita, obesity18plus, population) |
| GET | /api/health/trend | country=, indicator= | ชุดข้อมูลเวลา (value, date, series) ของตัวชี้วัดหนึ่งตัว |

## Auth
| Method | Path | Body | คำอธิบาย |
|--------|------|------|----------|
| POST | /api/auth/request-otp | { email } | ส่งรหัส OTP (หรือพิมพ์ในเทอร์มินัล) |
| POST | /api/auth/verify-otp | { email, code } | ยืนยัน OTP ได้ { token, email } |

## บัญชี / โปรไฟล์ (ต้องส่ง Authorization: Bearer &lt;token&gt;)
| Method | Path | คำอธิบาย |
|--------|------|----------|
| GET | /api/me | ข้อมูลผู้ใช้ปัจจุบัน { email } |
| GET | /api/account | น้ำหนัก/ส่วนสูง { weightKg, heightCm } |
| GET | /api/profile | โปรไฟล์เต็ม { email, weightKg, heightCm } |
| POST | /api/account | Body: { weightKg?, heightCm? } — บันทึก |

## เช็คลิสต์โปรโตคอล
| Method | Path | Query/Body | คำอธิบาย |
|--------|------|------------|----------|
| GET | /api/checklist | userId= | โหลด { items: { id: bool } } |
| POST | /api/checklist | { userId, items } | บันทึกเช็คลิสต์ |
| GET | /api/protocol/items | — | รายการโปรโตคอลคงที่ (id, label) |
| GET | /api/protocol/stats | userId= | { completed, total, percent } |

## บันทึกประจำวัน (Logs)
| Method | Path | Query/Body | คำอธิบาย |
|--------|------|------------|----------|
| GET | /api/logs | userId=, from=?, to=? | { logs: [ { date, sleepHours?, exerciseMinutes?, mood?, notes? } ] } |
| POST | /api/logs | { userId, date, sleepHours?, exerciseMinutes?, mood?, notes? } | สร้าง/อัปเดตบันทึกวัน |
| DELETE | /api/logs/:date | userId= | ลบบันทึกตามวันที่ |

## สถิติสรุป
| Method | Path | Query | คำอธิบาย |
|--------|------|--------|----------|
| GET | /api/stats/summary | userId= (หรือใช้ token) | { bmi, protocolCompleted, protocolTotal, logsLast7 } |

## แชท
| Method | Path | Query/Body | คำอธิบาย |
|--------|------|------------|----------|
| POST | /api/chat | { userId, message, country, countryName? } | ได้ { reply } (rule-based + World Bank) |
| GET | /api/chat/history | userId=, limit=20 | { history: [ { message, reply, ts, ... } ] } |

## แผนและคำแนะนำ
| Method | Path | Query | คำอธิบาย |
|--------|------|--------|----------|
| GET | /api/plan | country=THA | { shortTerm[], longTerm[] } |
| GET | /api/tips | random= (optional) | { tips[] } หรือ { tip } ถ้า random |
| POST | /api/feedback | { email?, message?, page? } | ส่ง feedback (เก็บในหน่วยความจำหรือ DB) |

---

**หมายเหตุ:**  
- Auth ใช้ OTP ทางอีเมล (หรือโหมด dev พิมพ์ในเทอร์มินัล)  
- Endpoints ที่ต้องใช้ token: `/api/account`, `/api/profile`, `/api/me`, `/api/stats/summary` (ถ้าไม่ส่ง userId)
