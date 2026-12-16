# BranchIQ — Intelligent Branch Service Load & Customer Experience Optimizer

BranchIQ is a full-stack banking operations intelligence dashboard built with **React + Vite + Tailwind CSS + Recharts** on the frontend and **Python FastAPI + Scikit-learn + Pandas + NumPy + SQLite** on the backend.

> **Note:** All branch telemetry, queue tickets, staffing rosters, and customer feedback are **simulated synthetic data** generated for demonstration purposes.

## Project Structure

- `backend/` — FastAPI REST APIs, SQLite schema/seeding, and Scikit-learn ML models (`RandomForestRegressor` for hourly/7-day traffic & wait-time forecasting, `TfidfVectorizer` + `LogisticRegression` for customer feedback sentiment scoring).
- `frontend/` — Responsive navy/white/light-blue dashboard with sidebar navigation, KPI cards, Recharts visualizations, live queue monitoring, staff reallocation, branch comparison, and feedback analytics.

## Running Locally

### 1. Start the Backend (Port 8000)
```bash
cd backend
./venv/bin/uvicorn main:app --reload --port 8000
```

### 2. Start the Frontend (Port 5173)
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173` in your browser (Vite proxies `/api/*` requests to `http://127.0.0.1:8000`).
