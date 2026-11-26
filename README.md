# SafeRoute AI

Conversational AI safety navigation agent powered by React, Vite, Tailwind CSS, Leaflet, FastAPI, Groq Function Calling, OSRM, and OpenStreetMap Overpass API.

## Running Locally

### 1. Backend (FastAPI + Groq Function Calling)

```bash
cd backend
pip install -r requirements.txt
```

Add your Groq API key to `backend/.env`:

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
```

Start the FastAPI server:

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend (React + Vite + Leaflet)

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.
