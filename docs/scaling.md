แนวทางสเกล
- แยกบริการ: gateway, chat, planner, analytics
- Stateless และทำ horizontal scaling
- ใช้ queue และ event สำหรับงาน async
- แคชผลลัพธ์ World Bank และแผน
- เพิ่ม rate limit, quotas และ backpressure
- ใช้ infra as code และ gitops

Observability
- รวม logs แบบ structured
- trace ระหว่างบริการด้วย correlation id
- metrics พื้นฐาน: latency, error rate, throughput

Data
- ใช้ schema versioning และ migration
- กำหนด TTL สำหรับ logs และ analytics ที่ไม่สำคัญ

