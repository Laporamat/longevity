การออกแบบระดับองค์กร
- Clean architecture และ domain-driven boundaries
- 12-factor app: config via env, build/run/release แยกชัดเจน
- Idempotency, retry, timeouts, circuit breaker ที่ชั้น integration
- API versioning, backward compatibility, deprecation policy
- Security best practices: input validation, least privilege, secret management
- Observability: structured logs, traces, metrics, alerts

แนวคิดตรรกะ (Logical Thinking)
- แยก Short-term vs Long-term goals ชัดเจน
- Short-term: ความปลอดภัย, พฤติกรรมพื้นฐาน, quick wins
- Long-term: ความคงเส้นคงวา, screening, ป้องกันโรคเรื้อรัง
- ตัดสินใจบนข้อมูล: ตัวชี้วัด WB + ข้อมูลผู้ใช้

กติกา Git
- main ป้องกัน push, ใช้ PR และ code review
- feature branches: feature/xxx, fix/xxx, chore/xxx
- Conventional commits: feat, fix, chore, docs, refactor
- CI ตรวจ build, test, lint ก่อน merge

