# Dhandho Investor Decision Lab — Backend

This is the backend for Dhandho Investor Decision Lab. It uses Finnhub (recommended) for live market data.

## Quick start (local)
1. copy `.env.example` -> `.env` and fill `FINNHUB_API_KEY` (get from https://finnhub.io)
2. npm install
3. npm start
4. Backend runs on http://localhost:4000

## Endpoints
- GET /api/search?query=TEXT
- GET /api/quote?symbol=SYMBOL
- GET /api/ohlcv?symbol=SYMBOL&range=90
- GET /api/analyze?symbol=SYMBOL
- GET /api/sentiment?symbol=SYMBOL

## Deploy to Render
1. Push repo to GitHub.
2. Click the Render deploy link (provided below) to create an auto-deploying service.
3. Add FINNHUB_API_KEY in Render environment variables.
