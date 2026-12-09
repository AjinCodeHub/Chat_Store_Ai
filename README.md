# ChatStore

A chatbot-based e-commerce platform built with **Django + Django REST Framework** and **React + Vite + Tailwind CSS v4**, styled in the **Fresh Market** design system.

## Design System ("Fresh Market")

- **Palette**: Warm cream background (`#FAF7F2`), white surfaces (`#FFFFFF`), ink (`#1B1F1D`), muted (`#6B726E`), border (`#E7E2D9`), forest green primary (`#1F6F4A` / `#14523A`), tomato accent (`#E8512F`), amber (`#F5B83D`), and danger (`#D13B3B`).
- **Typography**: `Fraunces` (600) for headings and `Plus Jakarta Sans` (400/500/600/700) for UI and body copy.
- **Three Pages**:
  - `/` (**Landing**): Sticky nav, two-column hero with live chat preview mockup, 3-step How It Works cards, filterable "Available today" product grid with stock badges, COD/Digital payment strip, and CTA band.
  - `/chat` (**Chat**): Mobile-first messaging layout (`max-width: 720px` on desktop) with typing dots, product list cards, order summary cards, 4-step order status stepper (`Placed -> Packed -> Out for delivery -> Delivered`), Razorpay digital payment button, and English/Tamil/Malayalam voice input.
  - `/admin` (**Admin**): JWT-protected single-route admin portal (shows sign-in screen when unauthenticated) with sidebar/bottom-tab navigation for **Orders** (stats, filters, detail drawer, 5s new-order sound + toast alerts), **Products** (Voice Add with Undo, Drawer form, multilingual aliases), and **Settings** (store identity, delivery message, payment toggles, sticky save bar).

## Setup & Run

### 1. Environment Variables
```bash
cp .env.example .env
```
Edit `.env` to configure `LLM_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, or PostgreSQL if desired (defaults to SQLite for local dev).

### 2. Backend (Django)
```bash
cd backend
env/bin/python manage.py migrate
env/bin/python manage.py seed_data
env/bin/python manage.py runserver 8000
```
Default seeded admin credentials (from `.env`): `admin` / `admin1234`.

### 3. Frontend (React + Vite + Tailwind v4)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Running Tests

### Backend Unit & Integration Tests
```bash
cd backend
env/bin/python manage.py test
```

### Frontend Production Build
```bash
cd frontend
npm run build
```
