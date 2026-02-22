package com.longevity.planner;

import io.grpc.Server;
import io.grpc.ServerBuilder;
import java.io.IOException;

public class PlannerServer {
  public static void main(String[] args) throws IOException, InterruptedException {
    int port = Integer.parseInt(System.getenv().getOrDefault("PLANNER_PORT", "50051"));
    Server server = ServerBuilder.forPort(port).addService(new PlannerServiceImpl()).build().start();
    System.out.println("planner-java listening on :" + port);
    server.awaitTermination();
  }
}

