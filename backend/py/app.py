from fastapi import FastAPI, Depends, HTTPException, Header, Query
from fastapi import APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import os
import asyncio
import random
import httpx
import secrets
import smtplib
from email.mime.text import MIMEText
from datetime import datetime, timedelta
from pymongo import MongoClient
from typing import List, Dict, Any, Optional

# --- Pydantic models ---
class ChatReq(BaseModel):
    userId: str
    message: str
    country: str
    countryName: str | None = None

class ChatResp(BaseModel):
    reply: str

class RequestOtpReq(BaseModel):
    email: str

class VerifyOtpReq(BaseModel):
    email: str
    code: str

class AccountUpdate(BaseModel):
    weightKg: Optional[float] = None
    heightCm: Optional[float] = None

class ChecklistPost(BaseModel):
    userId: str
    items: Dict[str, bool]

class LogPost(BaseModel):
    userId: str
    date: str
    sleepHours: Optional[float] = None
    exerciseMinutes: Optional[int] = None
    mood: Optional[int] = None
    notes: Optional[str] = None

class FeedbackPost(BaseModel):
    email: Optional[str] = None
    message: Optional[str] = None
    page: Optional[str] = None

# In-memory when no MongoDB
_logs_store: Dict[str, Dict[str, Dict[str, Any]]] = {}  # userId -> date -> entry
_feedback_list: List[Dict[str, Any]] = []
_checklists_store: Dict[str, Dict[str, bool]] = {}  # userId -> { itemId: bool }
_accounts_store: Dict[str, Dict[str, Any]] = {}  # email -> { weightKg, heightCm }
PROTOCOL_ITEMS = [
    {"id": "drive_safety", "label": "ขับขี่ปลอดภัย: คาดเข็มขัด/หมวกกันน็อค, ไม่เล่นมือถือ"},
    {"id": "no_drunk", "label": "งดเมาแล้วขับ / จำกัดแอลกอฮอล์"},
    {"id": "fall_prevent", "label": "ป้องกันการหกล้ม: รองเท้า/ไฟสว่าง/เก็บพื้นที่"},
    {"id": "sun_protect", "label": "กันแดดและตรวจผิวหนังเป็นประจำ"},
    {"id": "med_adherence", "label": "ทานยา/เสริมอาหารตามแพทย์สั่ง"},
    {"id": "exercise", "label": "ออกกำลังกาย: แรงต้าน + แอโรบิก รวม ≥150 นาที/สัปดาห์"},
    {"id": "sleep", "label": "นอน 7–9 ชั่วโมง คุณภาพดี สม่ำเสมอ"},
    {"id": "dental", "label": "ดูแลสุขภาพช่องปาก: แปรง/ไหมขัดฟัน/พบทันตแพทย์"},
    {"id": "vaccination", "label": "รับวัคซีนตามคำแนะนำอายุและความเสี่ยง"},
    {"id": "relationships", "label": "รักษาความสัมพันธ์/สุขภาพจิต: พูดคุย เชื่อมโยง"},
]
TIPS = [
    "นอน 7–9 ชม. สม่ำเสมอ ช่วยการฟื้นตัวและฮอร์โมน",
    "ออกกำลังแรงต้าน 2–3 ครั้ง/สัปดาห์ รักษามวลกล้ามเนื้อและกระดูก",
    "กินผักผลไม้หลากสี เพิ่มไฟโตนิวเทรียนต์",
    "จำกัดน้ำตาลและอาหาร ultra-processed",
    "ดื่มน้ำให้พอ ตรวจสีปัสสาวะ",
    "กันแดดและตรวจผิวผิดปกติเป็นประจำ",
    "คาดเข็มขัดและหมวกกันน็อคทุกครั้ง",
    "พบทันตแพทย์และตรวจสุขภาพประจำปี",
    "รักษาความสัมพันธ์และกิจกรรมทางสังคม",
    "จัดการความเครียด: หายใจลึก ออกกำลัง เดิน",
]

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

mongo_uri = os.getenv("MONGO_URI")
db_name = os.getenv("DB_NAME", "longevity")
client = None
db = None
if mongo_uri:
    client = MongoClient(mongo_uri)
    db = client[db_name]

# In-memory OTP store (use MongoDB for multi-instance). Key: email, Value: { code, expires }
_otp_store: Dict[str, Dict[str, Any]] = {}
OTP_TTL_MINUTES = 10

def _send_otp_email(to_email: str, code: str) -> bool:
    """Send OTP via SMTP if configured; otherwise log and return True (dev mode)."""
    smtp_host = os.getenv("SMTP_HOST")
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASS")
    smtp_from = os.getenv("SMTP_FROM", smtp_user or "noreply@longevity.local")
    if smtp_host and smtp_user and smtp_pass:
        try:
            msg = MIMEText(f"รหัส OTP สำหรับ Longevity: {code}\n\nใช้ได้ 10 นาที")
            msg["Subject"] = "รหัส OTP - Longevity"
            msg["From"] = smtp_from
            msg["To"] = to_email
            with smtplib.SMTP(smtp_host, int(os.getenv("SMTP_PORT", "587"))) as s:
                s.starttls()
                s.login(smtp_user, smtp_pass)
                s.sendmail(smtp_from, [to_email], msg.as_string())
            return True
        except Exception:
            return False
    print(f"[DEV] OTP for {to_email}: {code}")
    return True

def _get_email_from_token(authorization: Optional[str] = Header(None)) -> Optional[str]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization[7:].strip()
    if not token:
        return None
    if db:
        sess = db["sessions"].find_one({"token": token})
        if sess:
            return sess.get("email")
    return None

API = "https://api.worldbank.org/v2"
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY")

WB_INDICATORS = {
    "lifeExpectancy": "SP.DYN.LE00.IN",
    "mortalityUnder5": "SH.DYN.MORT",
    "healthSpendPerCapita": "SH.XPD.CHEX.PC.CD",
    "obesity18plus": "SH.STA.OB18.ZS",
    "population": "SP.POP.TOTL",
}

async def latest_indicator(country: str, ind: str):
    url = f"{API}/country/{country}/indicator/{ind}?format=json&per_page=60"
    try:
        async with httpx.AsyncClient(timeout=15) as cli:
            r = await cli.get(url)
            r.raise_for_status()
            data = r.json()
            arr = data[1] if isinstance(data, list) and len(data) > 1 else []
            with_val = [x for x in arr if x.get("value") is not None]
            if not with_val:
                return {"value": None, "date": None, "series": []}
            latest = with_val[0]
            series = [{"date": x.get("date"), "value": x.get("value")} for x in with_val]
            return {"value": latest.get("value"), "date": latest.get("date"), "series": series}
    except Exception:
        pass
    return {"value": None, "date": None, "series": []}

async def fetch_countries():
    url = f"{API}/country?format=json&per_page=400"
    async with httpx.AsyncClient(timeout=15) as cli:
        r = await cli.get(url)
        r.raise_for_status()
        data = r.json()
        arr = data[1] if isinstance(data, list) and len(data) > 1 else []
        return [{"id": c.get("id"), "name": c.get("name"), "region": c.get("region", {}).get("value")} for c in arr if c.get("region", {}).get("value") != "Aggregates"]

async def multi_latest_indicators(country: str):
    inds = list(WB_INDICATORS.values())
    results = await asyncio.gather(*[latest_indicator(country, i) for i in inds])
    return {
        "lifeExpectancy": results[0],
        "mortalityUnder5": results[1],
        "healthSpendPerCapita": results[2],
        "obesity18plus": results[3],
        "population": results[4],
    }

async def brain(msg: str, country: str, country_name: str | None):
    q = msg.lower()
    if "สวัสดี" in q or "hello" in q:
        return "สวัสดี ฉันคือผู้ช่วยด้านอายุยืน"
    if "โปรโตคอล" in q or "don't" in q or "protocol" in q or "ไม่ตาย" in q:
        return "หลัก: ความปลอดภัยการขับขี่, ป้องกันหกล้ม, กันแดด, ออกกำลังกาย, นอน, วัคซีน, ทันตกรรม, สุขภาพจิต"
    if "life" in q or "อายุขัย" in q:
        data = await latest_indicator(country, "SP.DYN.LE00.IN")
        if data["value"] is not None:
            name = country_name or country
            return f"อายุคาดเฉลี่ยใน {name} ≈ {round(float(data['value']),1)} ปี (ปี {data['date']})"
        return "ยังหาค่า life expectancy ไม่ได้"
    if "mortality" in q or "ตาย" in q or "ทารก" in q:
        data = await latest_indicator(country, "SH.DYN.MORT")
        if data["value"] is not None:
            name = country_name or country
            return f"Under-5 mortality ใน {name} ≈ {round(float(data['value']),1)} ต่อ 1,000 (ปี {data['date']})"
        return "ยังหาค่า mortality ไม่ได้"
    if "obes" in q or "อ้วน" in q:
        data = await latest_indicator(country, "SH.STA.OB18.ZS")
        if data["value"] is not None:
            name = country_name or country
            return f"Obesity 18+ ใน {name} ≈ {round(float(data['value']),1)}% (ปี {data['date']})"
        return "ยังหาค่า obesity ไม่ได้"
    if "spend" in q or "ค่าใช้จ่าย" in q or "รายหัว" in q:
        data = await latest_indicator(country, "SH.XPD.CHEX.PC.CD")
        if data["value"] is not None:
            name = country_name or country
            return f"Health spend/Capita ใน {name} ≈ ${round(float(data['value'])):,} USD (ปี {data['date']})"
        return "ยังหาค่า spend ไม่ได้"
    if "อาหาร" in q or "diet" in q:
        return "หลักการอาหาร: โปรตีนพอดี ใยอาหารสูง จำกัด ultraprocessed คุมแคลอรี น้ำตาล โซเดียม"
    if "ออกกำลังกาย" in q or "exercise" in q or "workout" in q:
        return "แนะนำ: แรงต้าน 2–3 วัน/สัปดาห์ แอโรบิก 150–300 นาที/สัปดาห์ HIIT เป็นครั้งคราว เดินให้เยอะ"
    return "ลองถามเรื่อง life expectancy, mortality, obesity, diet, exercise หรือโปรโตคอลไม่ตาย"

def build_system_prompt(country_name: str | None, snapshot: Dict[str, Dict[str, Any]] | None, citations: List[Dict[str, str]] | None = None) -> str:
    name = country_name or "your country"
    lines = [
        "คุณคือโค้ชอายุยืน ช่วยแนะนำเชิงปฏิบัติได้จริง แบบปลอดภัยและรับผิดชอบ",
        "ตอบสั้น กระชับ มีหัวข้อย่อย และอ้างอิงตัวชี้วัดเมื่อเกี่ยวข้อง",
        "ไม่ให้คำแนะนำทางการแพทย์เฉพาะบุคคล และแนะนำพบแพทย์เมื่อจำเป็น",
    ]
    if snapshot:
        def fmt(k):
            v = snapshot.get(k, {})
            val = v.get("value")
            d = v.get("date")
            return f"{val} (ปี {d})" if val is not None else "-"
        lines += [
            f"บริบท World Bank ของ {name}:",
            f"- Life expectancy: {fmt('SP.DYN.LE00.IN')}",
            f"- Under-5 mortality: {fmt('SH.DYN.MORT')}",
            f"- Health spend/capita: {fmt('SH.XPD.CHEX.PC.CD')}",
            f"- Obesity 18+: {fmt('SH.STA.OB18.ZS')}",
            f"- Population: {fmt('SP.POP.TOTL')}",
        ]
    if citations:
        lines.append("แหล่งอ้างอิงล่าสุด:")
        for c in citations[:5]:
            title = c.get("title") or c.get("url")
            lines.append(f"- {title}: {c.get('url')}")
    return "\n".join(lines)

async def pull_snapshot(country: str) -> Dict[str, Dict[str, Any]]:
    inds = ["SP.DYN.LE00.IN","SH.DYN.MORT","SH.XPD.CHEX.PC.CD","SH.STA.OB18.ZS","SP.POP.TOTL"]
    out: Dict[str, Dict[str, Any]] = {}
    for ind in inds:
        out[ind] = await latest_indicator(country, ind)
    return out

async def llm_chat(messages: list[dict], api_key: str, model: str) -> str:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.4,
    }
    async with httpx.AsyncClient(timeout=30) as cli:
        r = await cli.post("https://api.openai.com/v1/chat/completions", headers=headers, json=payload)
        r.raise_for_status()
        data = r.json()
        return data["choices"][0]["message"]["content"]

def need_web_search(text: str) -> bool:
    t = text.lower()
    keywords = ["ข่าว", "ล่าสุด", "วันนี้", "อัปเดต", "trend", "update", "new", "เมื่อไร", "ปีไหน", "เทรนด์", "ปัจจุบัน"]
    return any(k in t for k in keywords)

async def tavily_search(query: str) -> List[Dict[str, str]]:
    if not TAVILY_API_KEY:
        return []
    url = "https://api.tavily.com/search"
    payload = {
        "api_key": TAVILY_API_KEY,
        "query": query,
        "search_depth": "basic",
        "max_results": 5,
    }
    async with httpx.AsyncClient(timeout=20) as cli:
        r = await cli.post(url, json=payload)
        r.raise_for_status()
        j = r.json()
        res = []
        for item in j.get("results", []):
            res.append({"title": item.get("title",""), "url": item.get("url","")})
        return res

async def _chat_impl(req: ChatReq) -> ChatResp:
    if OPENAI_API_KEY:
        try:
            snapshot = await pull_snapshot(req.country)
            citations: List[Dict[str,str]] = []
            if need_web_search(req.message):
                try:
                    citations = await tavily_search(req.message)
                except Exception:
                    citations = []
            history_msgs = []
            if db:
                cur = db["chats"].find({"userId": req.userId}).sort("ts", -1).limit(6)
                hist = list(cur)[::-1]
                for h in hist:
                    history_msgs.append({"role": "user", "content": h.get("message", "")})
                    history_msgs.append({"role": "assistant", "content": h.get("reply", "")})
            system_prompt = build_system_prompt(req.countryName, {
                "SP.DYN.LE00.IN": snapshot["SP.DYN.LE00.IN"],
                "SH.DYN.MORT": snapshot["SH.DYN.MORT"],
                "SH.XPD.CHEX.PC.CD": snapshot["SH.XPD.CHEX.PC.CD"],
                "SH.STA.OB18.ZS": snapshot["SH.STA.OB18.ZS"],
                "SP.POP.TOTL": snapshot["SP.POP.TOTL"],
            }, citations)
            messages = [{"role": "system", "content": system_prompt}] + history_msgs + [{"role": "user", "content": req.message}]
            reply = await llm_chat(messages, OPENAI_API_KEY, OPENAI_MODEL)
            if db:
                db["chats"].insert_one({
                    "userId": req.userId,
                    "message": req.message,
                    "reply": reply,
                    "country": req.country,
                    "countryName": req.countryName,
                    "ts": datetime.utcnow(),
                })
            return ChatResp(reply=reply)
        except Exception:
            pass
    reply = await brain(req.message, req.country, req.countryName)
    if db:
        db["chats"].insert_one({
            "userId": req.userId,
            "message": req.message,
            "reply": reply,
            "country": req.country,
            "countryName": req.countryName,
            "ts": datetime.utcnow(),
        })
    return ChatResp(reply=reply)

@app.post("/chat", response_model=ChatResp)
async def chat(req: ChatReq):
    return await _chat_impl(req)

# --- API router (prefix /api for frontend) ---
api = APIRouter(prefix="/api", tags=["api"])

@api.post("/chat", response_model=ChatResp)
async def api_chat(req: ChatReq):
    return await _chat_impl(req)

@api.post("/auth/request-otp")
async def request_otp(body: RequestOtpReq):
    email = (body.email or "").strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Invalid email")
    code = "".join(secrets.choice("0123456789") for _ in range(6))
    expires = datetime.utcnow() + timedelta(minutes=OTP_TTL_MINUTES)
    _otp_store[email] = {"code": code, "expires": expires}
    if not _send_otp_email(email, code):
        raise HTTPException(status_code=503, detail="Failed to send email")
    return {}

@api.post("/auth/verify-otp")
async def verify_otp(body: VerifyOtpReq):
    email = (body.email or "").strip().lower()
    code = (body.code or "").strip()
    if not email or not code:
        raise HTTPException(status_code=400, detail="email and code required")
    entry = _otp_store.get(email)
    if not entry:
        raise HTTPException(status_code=400, detail="Invalid or expired code")
    if entry["expires"] < datetime.utcnow():
        del _otp_store[email]
        raise HTTPException(status_code=400, detail="Code expired")
    if entry["code"] != code:
        raise HTTPException(status_code=400, detail="Invalid code")
    del _otp_store[email]
    token = secrets.token_urlsafe(32)
    if db:
        db["sessions"].insert_one({
            "token": token,
            "email": email,
            "createdAt": datetime.utcnow(),
        })
    return {"token": token, "email": email}

@api.get("/account")
async def get_account(authorization: Optional[str] = Header(None)):
    email = _get_email_from_token(authorization)
    if not email:
        raise HTTPException(status_code=401, detail="Not authenticated")
    if db:
        acc = db["accounts"].find_one({"email": email})
        if not acc:
            return {"weightKg": None, "heightCm": None}
        return {"weightKg": acc.get("weightKg"), "heightCm": acc.get("heightCm")}
    acc = _accounts_store.get(email) or {}
    return {"weightKg": acc.get("weightKg"), "heightCm": acc.get("heightCm")}

@api.post("/account")
async def post_account(body: AccountUpdate, authorization: Optional[str] = Header(None)):
    email = _get_email_from_token(authorization)
    if not email:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = {"email": email, "updatedAt": datetime.utcnow()}
    if body.weightKg is not None:
        payload["weightKg"] = body.weightKg
    if body.heightCm is not None:
        payload["heightCm"] = body.heightCm
    if db:
        db["accounts"].update_one(
            {"email": email},
            {"$set": payload},
            upsert=True,
        )
    else:
        acc = _accounts_store.setdefault(email, {})
        if body.weightKg is not None:
            acc["weightKg"] = body.weightKg
        if body.heightCm is not None:
            acc["heightCm"] = body.heightCm
    return {}

@api.get("/checklist")
async def get_checklist(userId: str):
    if not userId:
        raise HTTPException(status_code=400, detail="userId required")
    if db:
        doc = db["checklists"].find_one({"userId": userId})
        if doc and doc.get("items"):
            return {"items": doc["items"]}
    else:
        items = _checklists_store.get(userId)
        if items:
            return {"items": items}
    return {"items": {}}

@api.post("/checklist")
async def post_checklist(body: ChecklistPost):
    if not body.userId:
        raise HTTPException(status_code=400, detail="userId required")
    if db:
        db["checklists"].update_one(
            {"userId": body.userId},
            {"$set": {"items": body.items, "updatedAt": datetime.utcnow()}},
            upsert=True,
        )
    else:
        _checklists_store[body.userId] = body.items
    return {}

def _plan_for_country(country: str) -> Dict[str, List[str]]:
    """Return short-term and long-term longevity plan suggestions by country."""
    # Base suggestions; could be extended with World Bank data
    short_term = [
        "ตรวจสอบและคาดเข็มขัด/หมวกกันน็อคทุกครั้ง",
        "ตั้งเป้านอน 7–9 ชม. และปิดจอก่อนนอน 1 ชม.",
        "เดินหรือออกกำลังเบาๆ อย่างน้อย 10 นาทีวันนี้",
        "ดื่มน้ำให้เพียงพอ และจำกัดเครื่องดื่มหวาน",
        "นัดวัคซีน/ตรวจสุขภาพประจำปีถ้ายังไม่ทำ",
    ]
    long_term = [
        "ออกกำลังแรงต้าน 2–3 ครั้ง/สัปดาห์ และแอโรบิก 150 นาที/สัปดาห์",
        "รับประทานอาหารหลากหลาย เน้นผักผลไม้และโปรตีนคุณภาพ",
        "จัดการความเครียดและรักษาความสัมพันธ์ทางสังคม",
        "ป้องกันหกล้ม: ไฟสว่าง รองเท้าเหมาะสม เก็บของให้เป็นที่",
        "พบทันตแพทย์และตรวจผิวหนังเป็นประจำ",
    ]
    return {"shortTerm": short_term, "longTerm": long_term}

@api.get("/plan")
async def get_plan(country: str = "THA"):
    return _plan_for_country(country)

# --- Health & Version ---
@api.get("/health")
async def api_health():
    return {"status": "ok", "ts": datetime.utcnow().isoformat() + "Z", "db": db is not None}

@api.get("/version")
async def api_version():
    return {"version": "1.0.0", "name": "longevity-api"}

# --- Countries & Indicators ---
@api.get("/countries")
async def api_countries():
    try:
        return await fetch_countries()
    except Exception:
        raise HTTPException(status_code=502, detail="Failed to fetch countries")

@api.get("/health/indicators")
async def api_health_indicators(country: str = "THA"):
    try:
        return await multi_latest_indicators(country)
    except Exception:
        raise HTTPException(status_code=502, detail="Failed to fetch indicators")

@api.get("/health/trend")
async def api_health_trend(country: str = "THA", indicator: str = "SP.DYN.LE00.IN"):
    try:
        out = await latest_indicator(country, indicator)
        return {"value": out.get("value"), "date": out.get("date"), "series": out.get("series") or []}
    except Exception:
        raise HTTPException(status_code=502, detail="Failed to fetch trend")

# --- Me & Profile ---
@api.get("/me")
async def api_me(authorization: Optional[str] = Header(None)):
    email = _get_email_from_token(authorization)
    if not email:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"email": email}

@api.get("/profile")
async def api_profile(authorization: Optional[str] = Header(None)):
    email = _get_email_from_token(authorization)
    if not email:
        raise HTTPException(status_code=401, detail="Not authenticated")
    if db:
        acc = db["accounts"].find_one({"email": email})
        acc = acc or {}
    else:
        acc = _accounts_store.get(email) or {}
    return {"email": email, "weightKg": acc.get("weightKg"), "heightCm": acc.get("heightCm")}

# --- Daily logs ---
@api.get("/logs")
async def api_logs_get(userId: str, from_: Optional[str] = None, to: Optional[str] = None):
    if not userId:
        raise HTTPException(status_code=400, detail="userId required")
    if db:
        q = {"userId": userId}
        if from_ or to:
            q["date"] = {}
            if from_:
                q["date"]["$gte"] = from_
            if to:
                q["date"]["$lte"] = to
        list_ = list(db["logs"].find(q).sort("date", -1).limit(100))
    else:
        list_ = [{"date": d, **v} for d, v in (_logs_store.get(userId) or {}).items()]
        list_.sort(key=lambda x: x["date"], reverse=True)
        if from_:
            list_ = [x for x in list_ if x["date"] >= from_]
        if to:
            list_ = [x for x in list_ if x["date"] <= to]
    return {"logs": list_}

@api.post("/logs")
async def api_logs_post(body: LogPost):
    if not body.userId or not body.date:
        raise HTTPException(status_code=400, detail="userId and date required")
    date = str(body.date)[:10]
    entry = {"date": date, "userId": body.userId, "updatedAt": datetime.utcnow()}
    if body.sleepHours is not None:
        entry["sleepHours"] = body.sleepHours
    if body.exerciseMinutes is not None:
        entry["exerciseMinutes"] = body.exerciseMinutes
    if body.mood is not None:
        entry["mood"] = body.mood
    if body.notes is not None:
        entry["notes"] = (body.notes or "")[:500]
    if db:
        db["logs"].update_one({"userId": body.userId, "date": date}, {"$set": entry}, upsert=True)
    else:
        _logs_store.setdefault(body.userId, {})[date] = entry
    return {"ok": True}

@api.delete("/logs/{date}")
async def api_logs_delete(date: str, userId: Optional[str] = Query(None)):
    if not userId:
        raise HTTPException(status_code=400, detail="userId required")
    date = date[:10]
    if db:
        db["logs"].delete_one({"userId": userId, "date": date})
    else:
        store = _logs_store.get(userId)
        if store and date in store:
            del store[date]
    return {"ok": True}

# --- Protocol items & stats ---
@api.get("/protocol/items")
async def api_protocol_items():
    return {"items": PROTOCOL_ITEMS}

@api.get("/protocol/stats")
async def api_protocol_stats(userId: str):
    if not userId:
        raise HTTPException(status_code=400, detail="userId required")
    total = len(PROTOCOL_ITEMS)
    if db:
        doc = db["checklists"].find_one({"userId": userId})
        items = (doc or {}).get("items") or {}
    else:
        items = _checklists_store.get(userId) or {}
    completed = sum(1 for v in items.values() if v)
    return {"completed": completed, "total": total, "percent": round(100 * completed / total) if total else 0}

# --- Stats summary ---
@api.get("/stats/summary")
async def api_stats_summary(userId: Optional[str] = None, authorization: Optional[str] = Header(None)):
    email = _get_email_from_token(authorization)
    uid = (userId or email or "").strip()
    if not uid:
        raise HTTPException(status_code=400, detail="userId or auth required")
    out = {"bmi": None, "protocolCompleted": 0, "protocolTotal": len(PROTOCOL_ITEMS), "logsLast7": 0}
    week_ago = (datetime.utcnow() - timedelta(days=7)).strftime("%Y-%m-%d")
    if db:
        acc = db["accounts"].find_one({"email": email or uid})
        if acc and acc.get("weightKg") is not None and acc.get("heightCm") is not None:
            m = acc["heightCm"] / 100
            out["bmi"] = round(acc["weightKg"] / (m * m), 1)
        cl = db["checklists"].find_one({"userId": uid})
        if cl and cl.get("items"):
            out["protocolCompleted"] = sum(1 for v in cl["items"].values() if v)
        out["logsLast7"] = db["logs"].count_documents({"userId": uid, "date": {"$gte": week_ago}})
    else:
        acc = _accounts_store.get(email or uid) or {}
        if acc.get("weightKg") is not None and acc.get("heightCm") is not None:
            m = acc["heightCm"] / 100
            out["bmi"] = round(acc["weightKg"] / (m * m), 1)
        items = _checklists_store.get(uid) or {}
        out["protocolCompleted"] = sum(1 for v in items.values() if v)
        logs_map = _logs_store.get(uid) or {}
        out["logsLast7"] = sum(1 for d in logs_map if d >= week_ago)
    return out

# --- Chat history ---
@api.get("/chat/history")
async def api_chat_history(userId: str, limit: int = 20):
    if not userId:
        raise HTTPException(status_code=400, detail="userId required")
    limit = min(50, max(1, limit))
    if db:
        list_ = list(db["chats"].find({"userId": userId}).sort("ts", -1).limit(limit))
        list_.reverse()
        return {"history": list_}
    return {"history": []}

# --- Tips ---
@api.get("/tips")
async def api_tips(random_one: Optional[bool] = Query(None, alias="random")):
    if random_one:
        return {"tip": random.choice(TIPS), "all": None}
    return {"tips": TIPS}

# --- Feedback ---
@api.post("/feedback")
async def api_feedback(body: FeedbackPost):
    entry = {
        "email": (body.email or "")[:200],
        "message": (body.message or "")[:2000],
        "page": (body.page or "")[:100],
        "ts": datetime.utcnow(),
    }
    if db:
        db["feedback"].insert_one(entry)
    else:
        _feedback_list.append(entry)
    return {"ok": True}

app.include_router(api)

# Serve frontend from project root (optional: set SERVE_STATIC=1)
_project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
_static_index = os.path.join(_project_root, "index.html")
if os.getenv("SERVE_STATIC") and os.path.isfile(_static_index):
    app.mount("/web", StaticFiles(directory=os.path.join(_project_root, "web")), name="web")
    @app.get("/")
    def index():
        return FileResponse(_static_index)
    @app.get("/index.html")
    def index_html():
        return FileResponse(_static_index)
