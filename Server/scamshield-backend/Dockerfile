FROM maven:3.9.6-eclipse-temurin-21 AS build
WORKDIR /app
COPY Server/scamshield-backend/pom.xml .
COPY Server/scamshield-backend/src ./src
RUN mvn clean package -DskipTests

FROM eclipse-temurin:21-jre-jammy
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV DATA_COLLECTOR_DIR=/app/DataCollector
ENV DATA_COLLECTOR_NODE=/usr/bin/node

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates gnupg \
    tesseract-ocr tesseract-ocr-vie tesseract-ocr-eng fonts-dejavu-core ffmpeg \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/DataCollector
COPY DataCollector/package.json DataCollector/package-lock.json ./
RUN npm ci --omit=dev && npx playwright install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/*
COPY DataCollector/src ./src
COPY DataCollector/config ./config

WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
