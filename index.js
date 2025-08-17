import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ALLOW_DEMO = String(process.env.ALLOW_DEMO || 'true') === 'true';

const DB_PATH = path.join(process.cwd(), 'db.json');
function readDB() {
  try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); }
  catch { return { users: {}, referrals: {} }; }
}
function writeDB(db) { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }

// ---- Базовые данные кейса (совпадают с фронтом) ----
const PRICE = 5;
const PRIZES = [
  { emoji:"🏆", name:"Трофей",    value:100, chance:0.806 },
  { emoji:"🌹", name:"Роза",      value:25,  chance:25    },
  { emoji:"🎂", name:"Торт",      value:50,  chance:1.21  },
  { emoji:"💍", name:"Кольцо",    value:100, chance:0.806 },
  { emoji:"🍾", name:"Шампанское",value:50,  chance:1.21  },
  { emoji:"🐱", name:"Кот",       value:10,  chance:10    },
  { emoji:"📅", name:"День рождения", value:30, chance:3 },
  { emoji:"🧸", name:"Мишка",     value:15,  chance:8     },
  { emoji:"🎯", name:"Меткость",  value:5,   chance:50    },
  { emoji:"🧿", name:"NFT: Lucky Charm", value:0, chance:0.05, type:"nft", rarity:"legendary", nftId:"lucky-charm-001" }
];
function pickPrizeIndex() {
  const sum = PRIZES.reduce((s,p)=>s+p.chance,0);
  let r = Math.random()*sum;
  for (let i=0;i<PRIZES.length;i++){ r-=PRIZES[i].chance; if(r<=0) return i; }
  return PRIZES.length-1;
}

// ---- helpers ----
function ensureUser(db, userId) {
  if (!db.users[userId]) {
    db.users[userId] = {
      id: userId,
      balance: 20,
      inventory: [],  // {id, ts, claimed, prize}
      createdAt: Date.now()
    };
  }
  return db.users[userId];
}

// very‑simple validation while ngrok banner blocks initData
function getUserId(req) {
  // 1) из тела
  if (req.body?.userId) return String(req.body.userId);
  // 2) из query
  if (req.query?.userId) return String(req.query.userId);
  // 3) без Telegram разрешаем демо?
  if (ALLOW_DEMO) return 'demo-user';
  return null;
}

// ---- API ----

// получить пользователя + призы/цену (для фронта при загрузке)
app.get('/api/user', (req,res)=>{
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ok:false, error:'NO_USER'});
  const db = readDB();
  const u = ensureUser(db, userId);
  writeDB(db);
  res.json({ ok:true, user:{ id:u.id, balance:u.balance }, price: PRICE, prizes: PRIZES });
});

// инвентарь
app.get('/api/inventory', (req,res)=>{
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ok:false, error:'NO_USER'});
  const db = readDB(); ensureUser(db, userId);
  res.json({ ok:true, items: db.users[userId].inventory });
});

// забрать предмет (например, NFT)
app.post('/api/claim', (req,res)=>{
  const userId = getUserId(req);
  const { itemId } = req.body || {};
  if (!userId) return res.status(401).json({ok:false, error:'NO_USER'});
  if (!itemId) return res.json({ ok:false, error:'NO_ITEM' });

  const db = readDB(); const u = ensureUser(db, userId);
  const item = u.inventory.find(x=>x.id===itemId);
  if (!item) return res.json({ ok:false, error:'NOT_FOUND' });
  if (item.claimed) return res.json({ ok:false, error:'ALREADY' });

  item.claimed = true;
  writeDB(db);
  // здесь можно дернуть внешнюю выдачу NFT
  res.json({ ok:true, item });
});

// прокрутка
app.post('/api/spin', (req,res)=>{
  const userId = getUserId(req);
  const { demo } = req.body || {};
  if (!userId) return res.status(401).json({ok:false, error:'NO_USER'});

  const db = readDB();
  const u = ensureUser(db, userId);

  if (!demo) {
    if (u.balance < PRICE) return res.json({ ok:false, error:'NO_FUNDS' });
    u.balance -= PRICE;
  }

  const idx = pickPrizeIndex();
  const prize = PRIZES[idx];

  if (prize.type === 'nft') {
    u.inventory.unshift({
      id: `${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
      ts: Date.now(),
      claimed: false,
      prize
    });
  }
  writeDB(db);

  res.json({ ok:true, index: idx, prize, balance: u.balance });
});

// создать/получить реф‑ссылку
app.get('/api/ref-link', (req,res)=>{
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ok:false, error:'NO_USER'});

  const db = readDB(); ensureUser(db, userId);
  // в реале сюда подставляешь своё @bot_username и startapp параметр
  const link = `https://t.me/your_bot_username?startapp=ref_${userId}`;
  res.json({ ok:true, link });
});

// начисление по рефералке (вызывается твоим ботом, когда новый юзер стартанул с параметром)
app.post('/api/ref-track', (req,res)=>{
  const { referrerId, newUserId } = req.body || {};
  if (!referrerId || !newUserId) return res.json({ ok:false, error:'BAD_PARAMS' });

  const db = readDB();
  const refKey = `${referrerId}_${newUserId}`;
  if (db.referrals[refKey]) return res.json({ ok:false, error:'ALREADY_TRACKED' });

  ensureUser(db, referrerId);
  ensureUser(db, newUserId);

  db.referrals[refKey] = { referrerId, newUserId, ts: Date.now() };
  db.users[referrerId].balance += 5; // +5 🌟 за приглашение
  writeDB(db);

  res.json({ ok:true, balance: db.users[referrerId].balance });
});

app.listen(PORT, ()=> console.log(`API on http://localhost:${PORT}`));
