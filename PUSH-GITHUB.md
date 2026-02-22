# Push โปรเจกต์ขึ้น GitHub (ชื่อ repo: longevity)

ทำตามขั้นตอนด้านล่างใน **Terminal / PowerShell** (ที่ติดตั้ง Git แล้ว)

## 1. สร้าง repo บน GitHub

1. ไปที่ [github.com/new](https://github.com/new)
2. ตั้ง **Repository name** เป็น `longevity`
3. เลือก Public (หรือ Private ตามต้องการ)
4. **ไม่ต้อง** เลือก Add README / .gitignore (โปรเจกต์มีอยู่แล้ว)
5. กด Create repository

## 2. รันคำสั่งในโฟลเดอร์โปรเจกต์

เปิด Terminal/PowerShell แล้วไปที่โฟลเดอร์โปรเจกต์:

```powershell
cd c:\Users\Poramat\Documents\trae_projects\longevity
```

จากนั้นรันตามลำดับ (แทนที่ `YOUR_GITHUB_USERNAME` ด้วย username จริงของคุณ):

```powershell
# สร้าง repo (ถ้ายังไม่มี .git)
git init

# เพิ่มไฟล์ทั้งหมด
git add .

# commit ครั้งแรก
git commit -m "Initial commit: Longevity Hub - health dashboard, protocol, tracker, chat, APIs"

# ตั้ง remote (เปลี่ยน YOUR_GITHUB_USERNAME เป็น username ของคุณ)
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/longevity.git

# ใช้ branch ชื่อ main
git branch -M main

# push ขึ้น GitHub
git push -u origin main
```

ถ้ามี repo อยู่แล้ว (มี .git แล้ว) แค่เพิ่มและ push:

```powershell
git add .
git commit -m "Update Longevity Hub"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/longevity.git
git branch -M main
git push -u origin main
```

ถ้า remote มีอยู่แล้วและอยากเปลี่ยน URL:

```powershell
git remote set-url origin https://github.com/YOUR_GITHUB_USERNAME/longevity.git
git push -u origin main
```

## หมายเหตุ

- ถ้า GitHub ขอให้ login ให้ใช้ Personal Access Token แทนรหัสผ่าน (Settings → Developer settings → Personal access tokens)
- ไฟล์ `.env` ถูกใส่ใน `.gitignore` อยู่แล้ว จะไม่ถูก push ขึ้นไป
