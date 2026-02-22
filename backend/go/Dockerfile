FROM golang:1.22-alpine AS build
WORKDIR /src
COPY backend/go/go.mod .
RUN go mod download
COPY backend/go /src
RUN go build -o /out/go-api

FROM alpine:3.19
WORKDIR /app
COPY --from=build /out/go-api /app/go-api
EXPOSE 8000
CMD ["/app/go-api"]
