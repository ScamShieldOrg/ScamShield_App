# ScamShield App

ScamShield is a web application that helps users in Vietnam check phone numbers, URLs, messages, and evidence files for scam signs. Users can also submit community reports and browse scam alerts. The platform enforces role-based access for guests, signed-in users, moderators, administrators, and partners.

## System components

This repository contains three core modules:

- `UI/`: Next.js web client for scam checks, report submission with evidence uploads, and moderation workflows.
- `Server/scamshield-backend/`: Spring Boot REST API that handles authentication, authorization, reports, whitelists, check quotas, and scam-check orchestration.
- `DataCollector/`: Node.js and Playwright CLI that crawls, filters, and normalizes Vietnamese community scam phone data for moderation review.

Outside this repository, the backend calls a separate AI service over HTTP with masked input.

## Tech stack

<p align="left">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/shadcn%2Fui-Components-000000?logo=shadcnui&logoColor=white" alt="shadcn/ui" />
  <img src="https://img.shields.io/badge/Zustand-5-443E38" alt="Zustand 5" />
  <img src="https://img.shields.io/badge/Tesseract.js-OCR-2B5B84" alt="Tesseract.js OCR" />
</p>

<p align="left">
  <img src="https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white" alt="Java 21" />
  <img src="https://img.shields.io/badge/Spring_Boot-4-6DB33F?logo=springboot&logoColor=white" alt="Spring Boot 4" />
  <img src="https://img.shields.io/badge/Spring_Security-JWT-6DB33F?logo=springsecurity&logoColor=white" alt="Spring Security JWT" />
  <img src="https://img.shields.io/badge/PostgreSQL-Core_DB-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-Cache_%26_Quotas-DC382D?logo=redis&logoColor=white" alt="Redis" />
</p>

<p align="left">
  <img src="https://img.shields.io/badge/S3_Storage-Supabase_Storage-3FCF8E?logo=supabase&logoColor=white" alt="Supabase Storage S3" />
  <img src="https://img.shields.io/badge/Firebase-Phone_OTP-DD2C00?logo=firebase&logoColor=white" alt="Firebase Phone OTP" />
  <img src="https://img.shields.io/badge/Resend_%2F_SMTP-Email-000000?logo=resend&logoColor=white" alt="Resend and SMTP" />
  <img src="https://img.shields.io/badge/Node.js-DataCollector-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js DataCollector" />
  <img src="https://img.shields.io/badge/Playwright-Crawler-2EAD33" alt="Playwright Crawler" />
</p>

## Setup and docs

Run `./start-local.sh` to start the full local environment, including Docker containers for PostgreSQL and Redis, the backend, the frontend, and the `Scamshield-AI-Pipeline` service.

Read the module docs for setup and architecture details:

- System architecture and data flows: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)
- Backend setup and environment variables: [Server/scamshield-backend/README.md](Server/scamshield-backend/README.md)
- Frontend development and scripts: [UI/README.md](UI/README.md)
- Community crawler usage: [DataCollector/README.md](DataCollector/README.md)
