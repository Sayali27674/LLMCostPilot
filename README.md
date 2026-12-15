# Meterline – LLM Cost Optimizer

LLM Cost Optimizer helps developers and engineering teams understand LLM API spending and identify lower-cost alternatives. The planned application converts workload information into explainable cost and savings estimates.

## Day 1 status

Day 1 includes the React landing page, workload calculator, localStorage persistence, React Router routes, the Express health endpoint, and initial Prisma database preparation.

## Target audience

- Startup founders
- Software developers
- Engineering teams
- Technical operations teams

## Technology stack

- React, Vite, JavaScript, JSX
- React Router
- Axios
- Recharts
- Lucide React
- Normal CSS
- Node.js 22
- Express.js ES modules
- PostgreSQL
- Prisma ORM
- Zod
- Vitest
- React Testing Library
- Supertest

## Project structure

```text
LLM_Cost_optimizer/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── config/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── styles/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── routes/
│   ├── services/
│   ├── middleware/
│   ├── validators/
│   ├── utils/
│   ├── tests/
│   ├── prisma/
│   ├── app.js
│   └── server.js
└── README.md
```

## Installation

Use Node.js 22 and npm.

```powershell
cd client
npm install

cd ..\server
npm install
```

## Run the frontend

```powershell
cd client
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

## Run the backend

```powershell
cd server
Copy-Item .env.example .env
npm run dev
```

The API is available at `http://localhost:4000`.

## Test the API

```powershell
curl http://localhost:4000/api/health
```

Expected response:

```json
{
  "success": true,
  "message": "LLM Cost Optimizer API is running"
}
```

## Frontend tests

```powershell
cd client
npm test
npm run build
```

## Backend tests

```powershell
cd server
npm test
```

## PostgreSQL and Prisma

PostgreSQL credentials are not included. Copy `server/.env.example` to `server/.env`, replace the placeholder `DATABASE_URL`, and run:

```powershell
cd server
npx prisma generate
npx prisma migrate dev --name init
```

The schema currently prepares `Report`, `Workload`, `ModelPricing`, and `Lead` models. No database connection or migration has been claimed until credentials are provided.

## Planned features

- Plain-English AI workload intake
- Deterministic cost engine
- Results page and charts
- Lead capture and transactional email
- Public shareable reports
