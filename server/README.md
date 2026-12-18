# Maihar Nagar Palika Seva — Node.js + PostgreSQL API (`server/`)

Production REST backend for both the **Citizen App/Web** and **Officer/Admin/CMO App/Web**, designed for **AWS ECS Fargate / App Runner** and **Amazon RDS PostgreSQL 16**.

## Setup Locally

```bash
cd server
npm install
cp .env.example .env
# Edit DATABASE_URL in .env to point to your PostgreSQL instance
npm run db:init
npm run dev
```

## Health Check
`GET http://localhost:4000/health` → `{ "ok": true, "database": "connected" }`

## Production Build
```bash
npm run build
npm start
```
