require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const NodeCache = require('node-cache');

const app = express();
app.use(cors());
app.use(express.json());

const cache = new NodeCache({ stdTTL: Number(process.env.CACHE_TTL_SECONDS || 60) });

const FINNHUB = process.env.FINNHUB_API_KEY || null;
const NEWSAPI = process.env.NEWSAPI_KEY || null;

async function fetchWithCache(key, fn, ttl=60){
  const v = cache.get(key);
  if(v) return v;
  const val = await fn();
  cache.set(key, val, ttl);
  return val;
}

// /api/search?query=...
app.get('/api/search', async (req, res) => {
  const q = (req.query.query || '').trim();
  if(!q) return res.json({ results: [] });

  try{
    if(FINNHUB){
      const key = `search:${q}`;
      const data = await fetchWithCache(key, async ()=>{
        const r = await axios.get('https://finnhub.io/api/v1/search', { params: { q, token: FINNHUB }});
        return r.data;
      }, 30);
      const results = (data.result || []).slice(0,15).map(item=>({ symbol: item.symbol, name: item.description }));
      return res.json({ results });
    }

    // fallback mock
    const fallback = [
      { symbol: q.toUpperCase().slice(0,8), name: `${q} Industries Ltd` },
      { symbol: q.toUpperCase().slice(0,6)+'X', name: `${q} Holdings` }
    ];
    return res.json({ results: fallback });
  }catch(e){
    console.error('/api/search error', e?.response?.data || e.message);
    return res.json({ results: [] });
  }
});

// /api/quote?symbol=...
app.get('/api/quote', async (req, res) => {
  const symbol = (req.query.symbol || '').trim();
  if(!symbol) return res.status(400).json({ error: 'symbol required' });

  try{
    if(FINNHUB){
      const key = `quote:${symbol}`;
      const data = await fetchWithCache(key, async ()=>{
        const r = await axios.get('https://finnhub.io/api/v1/quote', { params: { symbol, token: FINNHUB }});
        return r.data; // {c, h, l, o, pc, t}
      }, 10);

      const mapped = {
        symbol,
        price: data.c,
        change: data.c && data.pc ? +(((data.c - data.pc) / (data.pc || 1))*100).toFixed(2) : null,
        open: data.o,
        high: data.h,
        low: data.l,
        previousClose: data.pc
      };
      return res.json(mapped);
    }

    // fallback mock
    const mock = { symbol, price: +(20 + Math.random()*300).toFixed(2), change: +(Math.random()*4-2).toFixed(2), open: null, high: null, low: null, previousClose: null };
    return res.json(mock);
  }catch(e){
    console.error('/api/quote error', e?.response?.data || e.message);
    return res.status(500).json({ error: 'failed' });
  }
});

// /api/ohlcv?symbol=...&range=90
app.get('/api/ohlcv', async (req, res) => {
  const symbol = (req.query.symbol || '').trim();
  const range = Number(req.query.range || 90);
  if(!symbol) return res.status(400).json({ error: 'symbol required' });

  try{
    if(FINNHUB){
      const now = Math.floor(Date.now()/1000);
      const from = now - (range*24*60*60);
      const key = `ohlcv:${symbol}:${range}`;
      const data = await fetchWithCache(key, async ()=>{
        const r = await axios.get('https://finnhub.io/api/v1/stock/candle', { params: { symbol, resolution: 'D', from, to: now, token: FINNHUB }});
        return r.data;
      }, 120);

      if(data.s !== 'ok') return res.json({ candles: [] });
      const candles = data.t.map((t,i)=>({ t: data.t[i], o: data.o[i], h: data.h[i], l: data.l[i], c: data.c[i], v: data.v[i] }));
      return res.json({ candles });
    }

    // fallback: synthetic
    const candles = [];
    let price = 100;
    for(let i=0;i<range;i++){
      const o = price;
      const h = o * (1 + Math.random()*0.03);
      const l = o * (1 - Math.random()*0.03);
      const c = l + Math.random()*(h-l);
      const v = Math.round(1000 + Math.random()*9000);
      const t = Math.floor(Date.now()/1000) - ((range-i)*24*60*60);
      candles.push({ t, o:+o.toFixed(2), h:+h.toFixed(2), l:+l.toFixed(2), c:+c.toFixed(2), v });
      price = c;
    }
    return res.json({ candles });
  }catch(e){
    console.error('/api/ohlcv error', e?.response?.data || e.message);
    return res.status(500).json({ error: 'failed' });
  }
});

// /api/analyze?symbol=...
app.get('/api/analyze', async (req, res) => {
  const symbol = (req.query.symbol || '').trim();
  if(!symbol) return res.status(400).json({ error: 'symbol required' });

  try{
    const [quote, ohlcv] = await Promise.all([
      fetchWithCache(`quote:${symbol}`, async ()=>{ if(FINNHUB){ const r = await axios.get('https://finnhub.io/api/v1/quote', { params:{ symbol, token: FINNHUB }}); return r.data; } return { c: null }; }, 15),
      fetchWithCache(`ohlcv:${symbol}:90`, async ()=>{ if(FINNHUB){ const now=Math.floor(Date.now()/1000); const from= now - (90*24*60*60); const r=await axios.get('https://finnhub.io/api/v1/stock/candle',{ params:{ symbol, resolution:'D', from, to: now, token: FINNHUB }}); return r.data; } return { s:'ok', t:[], c:[], o:[], h:[], l:[], v:[] }; }, 60)
    ]);

    const closes = (ohlcv && ohlcv.c && ohlcv.c.length>0) ? ohlcv.c.map(Number).filter(x=>Number.isFinite(x)) : [];
    const recentReturns = closes.length>1 ? closes.slice(-20).map((c,i,arr)=> i===0?0:Math.log(c/arr[i-1])) : [];
    const avgReturn = recentReturns.length? recentReturns.reduce((s,x)=>s+x,0)/recentReturns.length : 0;
    const variance = recentReturns.length? recentReturns.reduce((s,x)=>s+Math.pow(x-avgReturn,2),0)/recentReturns.length : 0;
    const vol = Math.sqrt(variance) * Math.sqrt(252);

    const momentum = avgReturn;
    const volatility = vol || 0.2;

    let winScore = 0.5;
    winScore += Math.max(-0.2, Math.min(0.2, momentum * 4));
    winScore += Math.max(-0.15, Math.min(0.15, (0.4 - volatility)));

    const winProb = Math.round(Math.max(2, Math.min(98, winScore*100))*10)/10;
    const loseProb = Math.round((100-winProb)*10)/10;

    const mos = 0.12;
    const trendStrength = Math.max(0, Math.min(0.5, Math.abs(momentum)*4));

    return res.json({ winProb, loseProb, action: (winProb>65? 'BUY' : (winProb>50?'WATCH':'WAIT')), mos, trendStrength, volatility: volatility, fairValue: null });
  }catch(e){
    console.error('/api/analyze error', e?.response?.data || e.message);
    return res.status(500).json({ error: 'failed' });
  }
});

// /api/sentiment?symbol=...
app.get('/api/sentiment', async (req, res) => {
  const symbol = (req.query.symbol || '').trim();
  if(!symbol) return res.status(400).json({ error: 'symbol required' });

  try{
    if(NEWSAPI){
      const key = `sent:${symbol}`;
      const data = await fetchWithCache(key, async ()=>{
        const q = symbol;
        const r = await axios.get('https://newsapi.org/v2/everything', { params:{ q, apiKey: NEWSAPI, language:'en', pageSize:30 }});
        return r.data;
      }, 300);

      const articles = (data.articles||[]).slice(0,30);
      let positive=0, negative=0, neutral=0;
      const posWords = ['gain','beat','upgrade','positive','profit','surge','soar','strong','rebound'];
      const negWords = ['loss','miss','downgrade','decline','weak','fall','drop','fraud','lawsuit','losses'];
      for(const a of articles){
        const txt = (a.title+' '+a.description || '').toLowerCase();
        let p=0; let n=0;
        for(const w of posWords) if(txt.includes(w)) p++;
        for(const w of negWords) if(txt.includes(w)) n++;
        if(p>n) positive++; else if(n>p) negative++; else neutral++;
      }
      const score = ((positive - negative) / Math.max(1, positive+negative+neutral));
      return res.json({ score, positive, negative, neutral });
    }

    const positive = Math.floor(Math.random()*10);
    const negative = Math.floor(Math.random()*6);
    const neutral = Math.floor(Math.random()*8);
    const score = (positive - negative) / Math.max(1, positive+negative+neutral);
    return res.json({ score, positive, negative, neutral });
  }catch(e){
    console.error('/api/sentiment error', e?.response?.data || e.message);
    return res.status(500).json({ error: 'failed' });
  }
});

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, ()=>console.log(`Dhandho backend running on ${PORT}`));
