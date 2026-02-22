Proto-first
- ไฟล์ proto: [proto/planner.proto](../proto/planner.proto)
- สร้างบริการ Planner: Plan ให้คำแนะนำระยะสั้น/ยาว

Patterns
- Unary RPC สำหรับคำขอสั้นๆ และ deterministic
- Versioning ผ่าน package และไฟล์ proto เวอร์ชัน
- แยก internal/external contract เพื่อลด coupling
- ใช้ deadline/timeouts ฝั่ง client เสมอ
- ใช้ TLS และ auth เมื่อขึ้น production

Java Service
- อยู่ที่ backend/java พร้อม Maven plugin สร้างโค้ดอัตโนมัติ
- Dockerfile แพ็คเป็น jar พร้อมรัน gRPC บนพอร์ต 50051

การเชื่อมกับ Go
- เพิ่ม client ใน Go เพื่อเรียก Planner gRPC
- เมื่อ PLANNER_GRPC_ADDR ถูกตั้งค่า ให้ Go ใช้ gRPC แทนตรรกะ local
- ตกลง fallback เป็น local เมื่อ gRPC ไม่พร้อมใช้งาน

