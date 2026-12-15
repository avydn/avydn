# Novis Frontend

Next.js app for **Novis** — AI tutoring aligned with Iranian Ministry textbooks for grades 1–12 (پایه‌های اول تا دوازدهم).

## Getting Started

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Auth talks to the Nest API (`NEXT_PUBLIC_API_URL`, default `http://localhost:3001/api/v1`) via Axios. Session state is managed with Zustand (`src/stores/auth-store.ts`).

To run the frontend with the API and infrastructure in Docker, use the root `docker-compose.yml` (`docker compose up --build`).

## Curriculum

Grades and official textbooks: `src/lib/curriculum` (ابتدایی، متوسطه اول، متوسطه دوم).
