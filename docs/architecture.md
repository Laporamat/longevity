# สถาปัตย์ภาพรวม
- Frontend: Static SPA เรียก REST ไปยัง Gateway
- Gateway: Go API รวม endpoints และเชื่อมต่อบริการภายใน
- Chat: Python FastAPI สำหรับตรรกะแชทและบันทึก Mongo
- Planner: Java gRPC สำหรับสร้างแผนระยะสั้น/ระยะยาว (ต่อยอด)
- Data: MongoDB สำหรับ checklist และประวัติแชท
- External: World Bank Open Data

หลักการออกแบบ
- แยก concern ตามโดเมน: health-indicators, checklist, chat, planner
- Stateless services, config ผ่าน env, รองรับแนวนอน
- Contract-first ผ่าน proto สำหรับ gRPC
- Observability: โครงพื้นฐานรองรับ logging และเพิ่ม metrics ได้
- Backward compatibility: เวอร์ชัน API/Proto

การไหลข้อมูล
- FE → Go REST → Python Chat หรือ Java Planner → Go → FE
- Go เรียก World Bank สำหรับ indicators และสร้าง plan เบื้องต้น
- Java Planner รองรับการคำนวนแผนลึกและยืดหยุ่นผ่าน gRPC

ขยายระบบ
- เพิ่มบริการ analytics, personalization, recommendation
- ใช้ message bus เพื่อ decouple กระบวนการหนัก

