package com.longevity.planner;

import com.longevity.planner.v1.PlannerGrpc;
import com.longevity.planner.v1.PlannerProto;
import io.grpc.stub.StreamObserver;
import java.util.ArrayList;
import java.util.List;

public class PlannerServiceImpl extends PlannerGrpc.PlannerImplBase {
  @Override
  public void plan(PlannerProto.PlanRequest request, StreamObserver<PlannerProto.PlanReply> responseObserver) {
    List<String> shortTerm = new ArrayList<>();
    List<String> longTerm = new ArrayList<>();
    double life = request.getLifeExpectancy();
    double mort = request.getMortalityUnder5();
    double spend = request.getHealthSpendPerCapita();
    double obes = request.getObesity18Plus();
    shortTerm.add("ความปลอดภัยการขับขี่และป้องกันหกล้ม");
    shortTerm.add("การนอน 7–9 ชม. และตารางสม่ำเสมอ");
    shortTerm.add("แรงต้าน 2–3 วัน/สัปดาห์ และแอโรบิก");
    if (obes > 25) {
      shortTerm.add("โภชนาการ: จำกัด ultraprocessed เพิ่มไฟเบอร์ โปรตีนพอดี");
    }
    if (spend < 500) {
      shortTerm.add("โฟกัสป้องกันขั้นต้น ตรวจสุขภาพพื้นฐานกับแพทย์");
    }
    if (mort > 10) {
      shortTerm.add("ใส่ใจสุขภาพเด็ก วัคซีนและโภชนาการ");
    }
    longTerm.add("โปรแกรมคงเส้นคงวา ออกกำลัง อาหาร นอน วัคซีน");
    longTerm.add("ติดตามตัวชี้วัดสุขภาพส่วนบุคคลตามช่วงวัย");
    if (life < 75) {
      longTerm.add("แผนลดปัจจัยเสี่ยงหัวใจและหลอดเลือด");
    }
    PlannerProto.PlanReply reply = PlannerProto.PlanReply.newBuilder()
        .addAllShortTerm(shortTerm)
        .addAllLongTerm(longTerm)
        .build();
    responseObserver.onNext(reply);
    responseObserver.onCompleted();
  }
}

