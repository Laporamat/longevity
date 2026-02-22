FROM maven:3.9.6-eclipse-temurin-17 AS build
WORKDIR /app
COPY backend/java/pom.xml .
COPY backend/java/src /app/src
RUN mvn -q -e -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/*.jar /app/planner-java.jar
EXPOSE 50051
ENV PLANNER_PORT=50051
CMD ["java","-jar","/app/planner-java.jar"]
