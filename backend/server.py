import os
import uuid
import hashlib
import random
from datetime import datetime, timezone, timedelta
from typing import Optional
from dotenv import load_dotenv
from contextlib import asynccontextmanager

load_dotenv()

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Form, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient
import jwt
from passlib.context import CryptContext
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from ai_scoring import ai_carbon_score

# Web3 blockchain integration (gracefully degrades if node is unavailable)
try:
    from blockchain import bc as _bc
except Exception:
    _bc = None

MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
JWT_SECRET = os.environ.get("JWT_SECRET")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

users_col = db["users"]
proofs_col = db["proofs"]
tokens_col = db["tokens"]
listings_col = db["listings"]
transactions_col = db["transactions"]
market_data_col = db["market_data"]
offers_col = db["offers"]
favorites_col = db["favorites"]
activities_col = db["activities"]
badges_col = db["badges"]
certificates_col = db["certificates"]
stakes_col = db["stakes"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_data()
    yield


app = FastAPI(title="CarbonChain Marketplace API", lifespan=lifespan)

ALLOWED_ORIGINS = os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# ============ MODELS ============

class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str

class LoginRequest(BaseModel):
    email: str
    password: str

class WalletConnectRequest(BaseModel):
    wallet_address: str

class ProofSubmitRequest(BaseModel):
    proof_type: str
    title: str
    description: str
    evidence_url: str
    quantity_claimed: float
    location: Optional[str] = ""

class VerifyProofRequest(BaseModel):
    status: str
    admin_notes: str = ""
    verified_quantity: Optional[float] = None

class ListingCreateRequest(BaseModel):
    token_id: str
    price_per_unit: float
    quantity: float

class BuyRequest(BaseModel):
    quantity: float

class RetireRequest(BaseModel):
    quantity: float
    reason: str = ""

class MakeOfferRequest(BaseModel):
    price: float
    message: str = ""

class OfferActionRequest(BaseModel):
    action: str  # accept or reject

class StakeRequest(BaseModel):
    token_id: str
    quantity: float

class UnstakeRequest(BaseModel):
    stake_id: str

class FootprintRequest(BaseModel):
    electricity_kwh: float = 0
    car_miles: float = 0
    flights_hours: float = 0
    meat_meals_per_week: float = 0
    household_size: int = 1

# ============ AUTH HELPERS ============

def create_token(user_id: str, role: str):
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("sub")
        user = await users_col.find_one({"user_id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.exceptions.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_admin(user=Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

def generate_blockchain_hash():
    """Generate a blockchain hash. When a Web3 node is available this is
    replaced by real transaction hashes from on-chain calls. This fallback
    produces a deterministic-looking mock hash for development/testing."""
    rand = uuid.uuid4().hex + str(datetime.now(timezone.utc).timestamp())
    return "0x" + hashlib.sha256(rand.encode()).hexdigest()

def calculate_carbon_score(proof_type: str, quantity: float, description: str):
    base_scores = {
        "tree_planting": 0.022,
        "solar_energy": 0.05,
        "wind_energy": 0.04,
        "methane_capture": 0.08,
        "reforestation": 0.03,
        "certificate": 1.0,
        "other": 0.01
    }
    multiplier = base_scores.get(proof_type, 0.01)
    score = quantity * multiplier
    confidence = min(95, 60 + len(description) * 0.5)
    return round(score, 4), round(confidence, 1)

async def get_market_price():
    cursor = market_data_col.find({}, {"_id": 0}).sort("timestamp", -1).limit(1)
    results = await cursor.to_list(length=1)
    if results:
        return results[0]["price"]
    return 28.50

async def calculate_green_score(user_id: str):
    """Dynamic eco reputation score 0-1000 based on multiple factors"""
    u = await users_col.find_one({"user_id": user_id}, {"_id": 0})
    if not u:
        return 0, {}

    credits = u.get("total_credits", 0)
    retired = u.get("total_retired", 0)
    proofs_approved = await proofs_col.count_documents({"user_id": user_id, "status": "approved"})
    buy_count = await transactions_col.count_documents({"buyer_id": user_id, "type": "buy"})
    retire_count = await transactions_col.count_documents({"buyer_id": user_id, "type": "retire"})
    stakes_list = await stakes_col.find({"user_id": user_id, "status": "active"}, {"_id": 0}).to_list(length=None)
    staked = sum(s.get("quantity", 0) for s in stakes_list)
    days_active = 0
    if u.get("created_at"):
        try:
            created = datetime.fromisoformat(u["created_at"].replace("Z", "+00:00"))
            days_active = (datetime.now(timezone.utc) - created).days
        except Exception:
            days_active = 30

    # Score components
    retire_score = min(300, retired * 30)        # Max 300 - retiring is highest value
    proof_score = min(200, proofs_approved * 50)  # Max 200
    hold_score = min(150, credits * 5)            # Max 150
    stake_score = min(150, staked * 20)           # Max 150
    trade_score = min(100, buy_count * 10)        # Max 100
    loyalty_score = min(100, days_active * 0.3)   # Max 100

    total = int(retire_score + proof_score + hold_score + stake_score + trade_score + loyalty_score)
    total = min(1000, total)

    breakdown = {
        "retire": round(retire_score),
        "proofs": round(proof_score),
        "holdings": round(hold_score),
        "staking": round(stake_score),
        "trading": round(trade_score),
        "loyalty": round(loyalty_score),
    }

    return total, breakdown

def get_impact_equivalents(tonnes_co2: float):
    """Convert tonnes CO2 to real-world impact equivalents"""
    return {
        "trees_planted": round(tonnes_co2 * 50),         # ~50 trees absorb 1 tonne/year
        "cars_off_road_days": round(tonnes_co2 * 80),     # avg car = 4.6t/year = ~80 days per tonne
        "flights_offset_hours": round(tonnes_co2 * 4, 1), # ~0.25t per flight hour
        "homes_powered_days": round(tonnes_co2 * 42),     # avg home = ~8.7t/year = ~42 days per tonne
        "ocean_plastic_kg": round(tonnes_co2 * 15),       # rough equivalent
        "meals_offset": round(tonnes_co2 * 400),          # ~2.5kg CO2 per meat meal
    }

BADGE_DEFINITIONS = [
    {"id": "first_proof", "name": "Genesis Prover", "desc": "Submitted your first carbon proof", "icon": "leaf"},
    {"id": "first_retire", "name": "First Burn", "desc": "Retired your first carbon credits", "icon": "flame"},
    {"id": "trader_10", "name": "Active Trader", "desc": "Completed 10 trades", "icon": "arrow-left-right"},
    {"id": "retire_10", "name": "Carbon Warrior", "desc": "Retired 10+ tonnes of CO2", "icon": "shield"},
    {"id": "green_100", "name": "Green Century", "desc": "Reached Green Score of 100+", "icon": "award"},
    {"id": "green_500", "name": "Eco Champion", "desc": "Reached Green Score of 500+", "icon": "crown"},
    {"id": "staker", "name": "Diamond Hands", "desc": "Staked credits for green rewards", "icon": "lock"},
    {"id": "collector_5", "name": "Collector", "desc": "Own 5+ different tokens", "icon": "grid"},
    {"id": "whale", "name": "Carbon Whale", "desc": "Hold 100+ total credits", "icon": "trending-up"},
]

async def check_badge_condition(badge_id: str, uid: str) -> bool:
    if badge_id == "first_proof":
        return await proofs_col.count_documents({"user_id": uid}) >= 1
    elif badge_id == "first_retire":
        return await transactions_col.count_documents({"buyer_id": uid, "type": "retire"}) >= 1
    elif badge_id == "trader_10":
        return await transactions_col.count_documents({"$or": [{"buyer_id": uid}, {"seller_id": uid}], "type": "buy"}) >= 10
    elif badge_id == "retire_10":
        u = await users_col.find_one({"user_id": uid}, {"_id": 0})
        return (u or {}).get("total_retired", 0) >= 10
    elif badge_id == "green_100":
        score, _ = await calculate_green_score(uid)
        return score >= 100
    elif badge_id == "green_500":
        score, _ = await calculate_green_score(uid)
        return score >= 500
    elif badge_id == "staker":
        return await stakes_col.count_documents({"user_id": uid}) >= 1
    elif badge_id == "collector_5":
        return await tokens_col.count_documents({"owner_id": uid}) >= 5
    elif badge_id == "whale":
        u = await users_col.find_one({"user_id": uid}, {"_id": 0})
        return (u or {}).get("total_credits", 0) >= 100
    return False

# ============ SEED DATA ============

async def seed_data():
    await users_col.create_index("user_id", unique=True)
    await users_col.create_index("email", unique=True)
    await proofs_col.create_index("proof_id", unique=True)
    await tokens_col.create_index("token_id", unique=True)
    await listings_col.create_index("listing_id", unique=True)
    await transactions_col.create_index("tx_id", unique=True)
    await offers_col.create_index("offer_id", unique=True)
    await activities_col.create_index("created_at", expireAfterSeconds=604800)
    await favorites_col.create_index([("user_id", 1), ("token_id", 1)], unique=True)
    await badges_col.create_index([("user_id", 1), ("badge_id", 1)], unique=True)
    await certificates_col.create_index("cert_id", unique=True)
    await stakes_col.create_index("stake_id", unique=True)

    if await users_col.count_documents({}) == 0:
        admin_id = str(uuid.uuid4())
        await users_col.insert_one({
            "user_id": admin_id,
            "email": "admin@carbonchain.io",
            "password": pwd_context.hash("admin123"),
            "name": "CarbonChain Admin",
            "role": "admin",
            "wallet_address": "",
            "total_credits": 0,
            "total_retired": 0,
            "created_at": datetime.now(timezone.utc).isoformat()
        })

        demo_users = []
        for i, (name, email) in enumerate([
            ("Alice Green", "alice@example.com"),
            ("Bob Forest", "bob@example.com"),
            ("Carol Solar", "carol@example.com"),
            ("Dave Wind", "dave@example.com"),
        ]):
            uid = str(uuid.uuid4())
            await users_col.insert_one({
                "user_id": uid,
                "email": email,
                "password": pwd_context.hash("password123"),
                "name": name,
                "role": "user",
                "wallet_address": f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
                "total_credits": random.uniform(10, 200),
                "total_retired": random.uniform(0, 50),
                "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(30, 365))).isoformat()
            })
            demo_users.append(uid)

        proof_types = ["tree_planting", "solar_energy", "reforestation", "certificate"]
        token_images = {
            "tree_planting": "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&q=80",
            "solar_energy": "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80",
            "reforestation": "https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&q=80",
            "certificate": "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&q=80",
        }
        collection_names = {
            "tree_planting": "Verdant Canopy",
            "solar_energy": "Solar Harvest",
            "reforestation": "Ancient Forests",
            "certificate": "Gold Standard",
        }

        # Market price defaults to 28.50 since market data not yet seeded
        mp = await get_market_price()

        for i, uid in enumerate(demo_users):
            pt = proof_types[i % len(proof_types)]
            pid = str(uuid.uuid4())
            qty = random.uniform(50, 500)
            score, confidence = calculate_carbon_score(pt, qty, "Demo proof with valid documentation")
            await proofs_col.insert_one({
                "proof_id": pid,
                "user_id": uid,
                "proof_type": pt,
                "title": f"Demo {pt.replace('_', ' ').title()} Project",
                "description": f"Verified {pt.replace('_', ' ')} project with full documentation and satellite imagery.",
                "evidence_url": "https://example.com/evidence",
                "quantity_claimed": qty,
                "location": random.choice(["Amazon Basin, Brazil", "Black Forest, Germany", "Mojave Desert, USA", "Kerala, India"]),
                "status": "approved",
                "ai_score": score,
                "ai_confidence": confidence,
                "admin_notes": "Verified and approved",
                "verified_quantity": score,
                "blockchain_hash": generate_blockchain_hash(),
                "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(10, 90))).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat()
            })

            tid = str(uuid.uuid4())
            created_at = (datetime.now(timezone.utc) - timedelta(days=random.randint(5, 60))).isoformat()
            await tokens_col.insert_one({
                "token_id": tid,
                "proof_id": pid,
                "owner_id": uid,
                "original_owner_id": uid,
                "quantity": score,
                "available_quantity": score * 0.7,
                "retired_quantity": score * 0.1,
                "listed_quantity": score * 0.2,
                "price_at_mint": mp,
                "blockchain_hash": generate_blockchain_hash(),
                "contract_address": f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
                "status": "active",
                "image_url": token_images.get(pt, ""),
                "collection": collection_names.get(pt, "Other"),
                "rarity": random.choice(["common", "uncommon", "rare", "legendary"]),
                "views": random.randint(10, 500),
                "favorites_count": random.randint(0, 50),
                "created_at": created_at,
            })

            lid = str(uuid.uuid4())
            list_qty = score * 0.2
            await listings_col.insert_one({
                "listing_id": lid,
                "token_id": tid,
                "seller_id": uid,
                "price_per_unit": round(mp + random.uniform(-5, 10), 2),
                "quantity": round(list_qty, 4),
                "remaining_quantity": round(list_qty, 4),
                "status": "active",
                "blockchain_hash": generate_blockchain_hash(),
                "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(1, 30))).isoformat()
            })

        now = datetime.now(timezone.utc)
        for d in range(90):
            ts = (now - timedelta(days=90 - d)).isoformat()
            base = 28.50
            price = base + random.uniform(-3, 5) + (d * 0.02)
            volume = random.randint(500, 5000)
            await market_data_col.insert_one({
                "timestamp": ts,
                "price": round(price, 2),
                "volume": volume,
                "high": round(price + random.uniform(0.5, 2), 2),
                "low": round(price - random.uniform(0.5, 2), 2),
            })

        # Refresh market price now that market data is seeded
        mp = await get_market_price()

        for _ in range(20):
            buyer = random.choice(demo_users)
            seller = random.choice([u for u in demo_users if u != buyer])
            qty = round(random.uniform(0.5, 5), 4)
            price = round(mp * qty, 2)
            tx_time = (now - timedelta(days=random.randint(1, 60), hours=random.randint(0, 23))).isoformat()
            tx_type = random.choice(["buy", "sell", "retire"])
            tx_id = str(uuid.uuid4())
            await transactions_col.insert_one({
                "tx_id": tx_id,
                "type": tx_type,
                "buyer_id": buyer,
                "seller_id": seller,
                "quantity": qty,
                "price": price,
                "blockchain_hash": generate_blockchain_hash(),
                "status": "completed",
                "created_at": tx_time,
            })
            buyer_info = await users_col.find_one({"user_id": buyer}, {"_id": 0, "name": 1})
            seller_info = await users_col.find_one({"user_id": seller}, {"_id": 0, "name": 1})
            await activities_col.insert_one({
                "activity_id": str(uuid.uuid4()),
                "type": tx_type,
                "from_user": seller_info["name"] if seller_info else "Unknown",
                "from_id": seller,
                "to_user": buyer_info["name"] if buyer_info else "Unknown",
                "to_id": buyer,
                "quantity": qty,
                "price": price,
                "blockchain_hash": generate_blockchain_hash(),
                "created_at": tx_time,
            })

        # Seed some offers
        for _ in range(8):
            offerer = random.choice(demo_users)
            all_tokens = await tokens_col.find({"owner_id": {"$ne": offerer}}, {"_id": 0, "token_id": 1, "owner_id": 1}).to_list(length=None)
            if all_tokens:
                target = random.choice(all_tokens)
                await offers_col.insert_one({
                    "offer_id": str(uuid.uuid4()),
                    "token_id": target["token_id"],
                    "offerer_id": offerer,
                    "owner_id": target["owner_id"],
                    "price": round(mp * random.uniform(0.8, 1.2), 2),
                    "message": random.choice(["Interested in this credit!", "Great project, would love to acquire.", "Fair offer for quality credits."]),
                    "status": random.choice(["pending", "pending", "accepted", "rejected"]),
                    "blockchain_hash": generate_blockchain_hash(),
                    "created_at": (now - timedelta(days=random.randint(1, 20))).isoformat(),
                })

        # Seed stakes
        for uid in demo_users[:2]:
            user_tokens = await tokens_col.find({"owner_id": uid, "available_quantity": {"$gt": 0.5}}, {"_id": 0}).to_list(length=None)
            if user_tokens:
                t = user_tokens[0]
                stake_qty = round(t["available_quantity"] * 0.3, 4)
                started = (now - timedelta(days=random.randint(5, 30))).isoformat()
                await stakes_col.insert_one({
                    "stake_id": str(uuid.uuid4()),
                    "user_id": uid,
                    "token_id": t["token_id"],
                    "quantity": stake_qty,
                    "apy": 5.0,
                    "rewards_earned": round(stake_qty * 0.05 * random.uniform(0.01, 0.1), 6),
                    "status": "active",
                    "started_at": started,
                    "created_at": started,
                })
                await tokens_col.update_one({"token_id": t["token_id"]}, {"$inc": {"available_quantity": -stake_qty}})

        # Seed retirement certificates
        for uid in demo_users[:2]:
            retired_txns = await transactions_col.find({"buyer_id": uid, "type": "retire"}, {"_id": 0}).limit(1).to_list(length=1)
            if retired_txns:
                tx = retired_txns[0]
                impact = get_impact_equivalents(tx["quantity"])
                await certificates_col.insert_one({
                    "cert_id": str(uuid.uuid4()),
                    "user_id": uid,
                    "tx_id": tx["tx_id"],
                    "quantity": tx["quantity"],
                    "impact": impact,
                    "reason": "Climate action commitment",
                    "blockchain_hash": generate_blockchain_hash(),
                    "serial_number": f"CC-{random.randint(10000, 99999)}-{random.randint(1000, 9999)}",
                    "created_at": tx["created_at"],
                })

        # Seed badges for demo users
        for uid in demo_users:
            for badge_def in BADGE_DEFINITIONS:
                try:
                    if await check_badge_condition(badge_def["id"], uid):
                        await badges_col.insert_one({
                            "user_id": uid,
                            "badge_id": badge_def["id"],
                            "name": badge_def["name"],
                            "desc": badge_def["desc"],
                            "icon": badge_def["icon"],
                            "earned_at": (now - timedelta(days=random.randint(1, 30))).isoformat(),
                        })
                except Exception:
                    pass

# ============ HEALTH ============

@app.get("/api/health")
async def health():
    blockchain_status = "connected" if (_bc and _bc.connected) else "unavailable"
    chain_id = _bc.get_chain_id() if _bc else None
    return {
        "status": "ok",
        "service": "CarbonChain Marketplace",
        "blockchain": blockchain_status,
        "chain_id": chain_id,
    }

# ============ BLOCKCHAIN VERIFICATION ============

@app.get("/api/blockchain/verify/{tx_hash}")
async def verify_transaction(tx_hash: str):
    """Verify any transaction on-chain by its hash."""
    if not _bc:
        raise HTTPException(status_code=503, detail="Blockchain node not available")
    result = _bc.verify_transaction(tx_hash)
    if not result:
        raise HTTPException(status_code=404, detail="Transaction not found or blockchain unavailable")
    return result

@app.get("/api/blockchain/status")
async def blockchain_status():
    """Return the blockchain connection status and deployed contract addresses."""
    return {
        "connected": _bc.connected if _bc else False,
        "chain_id": _bc.get_chain_id() if _bc else None,
        "contracts": {
            "carbon_token":       os.getenv("CARBON_TOKEN_ADDRESS", ""),
            "proof_verification": os.getenv("PROOF_VERIFICATION_ADDRESS", ""),
            "marketplace":        os.getenv("MARKETPLACE_ADDRESS", ""),
            "retirement":         os.getenv("RETIREMENT_ADDRESS", ""),
            "escrow":             os.getenv("ESCROW_ADDRESS", ""),
            "staking":            os.getenv("STAKING_ADDRESS", ""),
        },
    }

# ============ AUTH ROUTES ============

@app.post("/api/auth/register")
@limiter.limit("5/minute")
async def register(request: Request, req: RegisterRequest):
    if await users_col.find_one({"email": req.email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user = {
        "user_id": user_id,
        "email": req.email,
        "password": pwd_context.hash(req.password),
        "name": req.name,
        "role": "user",
        "wallet_address": "",
        "total_credits": 0,
        "total_retired": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await users_col.insert_one(user)
    token = create_token(user_id, "user")
    return {
        "token": token,
        "user": {
            "user_id": user_id,
            "email": req.email,
            "name": req.name,
            "role": "user",
            "wallet_address": "",
            "total_credits": 0,
            "total_retired": 0,
        }
    }

@app.post("/api/auth/login")
@limiter.limit("10/minute")
async def login(request: Request, req: LoginRequest):
    user = await users_col.find_one({"email": req.email}, {"_id": 0})
    if not user or not pwd_context.verify(req.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["user_id"], user["role"])
    return {
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "email": user["email"],
            "name": user["name"],
            "role": user["role"],
            "wallet_address": user.get("wallet_address", ""),
            "total_credits": user.get("total_credits", 0),
            "total_retired": user.get("total_retired", 0),
        }
    }

@app.get("/api/auth/me")
async def get_me(user=Depends(get_current_user)):
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user["name"],
        "role": user["role"],
        "wallet_address": user.get("wallet_address", ""),
        "total_credits": user.get("total_credits", 0),
        "total_retired": user.get("total_retired", 0),
    }

@app.post("/api/wallet/connect")
async def connect_wallet(req: WalletConnectRequest, user=Depends(get_current_user)):
    await users_col.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"wallet_address": req.wallet_address}}
    )
    return {"message": "Wallet connected", "wallet_address": req.wallet_address}

# ============ PROOF ROUTES ============

@app.post("/api/proofs/submit")
@limiter.limit("10/minute")
async def submit_proof(request: Request, req: ProofSubmitRequest, user=Depends(get_current_user)):
    proof_id = str(uuid.uuid4())
    ai_score, ai_confidence = await ai_carbon_score(req.proof_type, req.quantity_claimed, req.description, req.evidence_url)

    # Attempt on-chain proof submission (evidence_url used as the IPFS/hash reference)
    on_chain_tx, on_chain_proof_id = (None, None)
    if _bc:
        on_chain_tx, on_chain_proof_id = _bc.submit_proof(
            evidence_hash=req.evidence_url or proof_id,
            proof_type=req.proof_type,
            location=req.location or "",
            quantity=max(1, int(req.quantity_claimed)),
        )

    proof = {
        "proof_id": proof_id,
        "user_id": user["user_id"],
        "proof_type": req.proof_type,
        "title": req.title,
        "description": req.description,
        "evidence_url": req.evidence_url,
        "quantity_claimed": req.quantity_claimed,
        "location": req.location,
        "status": "pending",
        "ai_score": ai_score,
        "ai_confidence": ai_confidence,
        "admin_notes": "",
        "verified_quantity": None,
        "blockchain_hash": on_chain_tx or "",
        "on_chain_proof_id": on_chain_proof_id,  # sequential on-chain ID for contract calls
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await proofs_col.insert_one(proof)
    return {
        "proof_id": proof_id,
        "ai_score": ai_score,
        "ai_confidence": ai_confidence,
        "status": "pending",
        "blockchain_hash": on_chain_tx or "",
        "message": "Proof submitted. AI score calculated. Awaiting admin verification."
    }

@app.get("/api/proofs")
async def get_user_proofs(user=Depends(get_current_user)):
    proofs = await proofs_col.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(length=None)
    return {"proofs": proofs}

@app.get("/api/proofs/all")
async def get_all_proofs(user=Depends(require_admin)):
    proofs = await proofs_col.find({}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for p in proofs:
        owner = await users_col.find_one({"user_id": p["user_id"]}, {"_id": 0, "name": 1, "email": 1})
        p["owner_name"] = owner["name"] if owner else "Unknown"
        p["owner_email"] = owner["email"] if owner else ""
    return {"proofs": proofs}

@app.put("/api/proofs/{proof_id}/verify")
async def verify_proof(proof_id: str, req: VerifyProofRequest, user=Depends(require_admin)):
    proof = await proofs_col.find_one({"proof_id": proof_id}, {"_id": 0})
    if not proof:
        raise HTTPException(status_code=404, detail="Proof not found")
    if proof["status"] != "pending":
        raise HTTPException(status_code=400, detail="Proof already processed")

    verified_qty = req.verified_quantity if req.verified_quantity else proof["ai_score"]

    # Use the stored on-chain proof ID if available
    on_chain_proof_id = proof.get("on_chain_proof_id")
    on_chain_tx = None
    if _bc and on_chain_proof_id is not None:
        if req.status == "approved":
            token_uri = f"ipfs://carbonchain/{proof_id}"
            on_chain_tx = _bc.approve_proof(on_chain_proof_id, token_uri)
        else:
            on_chain_tx = _bc.reject_proof(on_chain_proof_id, req.admin_notes or "Rejected by admin")

    blockchain_hash = on_chain_tx or generate_blockchain_hash()

    await proofs_col.update_one(
        {"proof_id": proof_id},
        {"$set": {
            "status": req.status,
            "admin_notes": req.admin_notes,
            "verified_quantity": verified_qty if req.status == "approved" else 0,
            "blockchain_hash": blockchain_hash if req.status == "approved" else "",
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )

    if req.status == "approved":
        token_id = str(uuid.uuid4())
        mint_tx = blockchain_hash
        on_chain_token_id = None
        if _bc:
            owner_user = await users_col.find_one({"user_id": proof["user_id"]}, {"_id": 0, "wallet_address": 1})
            wallet = owner_user.get("wallet_address", "") if owner_user else ""
            if wallet:
                mint_tx_hash, on_chain_token_id = _bc.mint_token(
                    to_address=wallet,
                    token_uri=f"ipfs://carbonchain/{proof_id}",
                    proof_id=proof_id,
                    quantity=max(1, int(verified_qty)),
                    proof_type=proof.get("proof_type", "other"),
                    location=proof.get("location", ""),
                )
                if mint_tx_hash:
                    mint_tx = mint_tx_hash

        price_at_mint = await get_market_price()
        await tokens_col.insert_one({
            "token_id": token_id,
            "proof_id": proof_id,
            "owner_id": proof["user_id"],
            "original_owner_id": proof["user_id"],
            "quantity": verified_qty,
            "available_quantity": verified_qty,
            "retired_quantity": 0,
            "listed_quantity": 0,
            "price_at_mint": price_at_mint,
            "blockchain_hash": mint_tx,
            "on_chain_token_id": on_chain_token_id,  # sequential on-chain token ID
            "contract_address": f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        await users_col.update_one(
            {"user_id": proof["user_id"]},
            {"$inc": {"total_credits": verified_qty}}
        )

    return {"message": f"Proof {req.status}", "blockchain_hash": blockchain_hash}

# ============ TOKEN ROUTES ============

@app.get("/api/tokens")
async def get_user_tokens(user=Depends(get_current_user)):
    tokens = await tokens_col.find({"owner_id": user["user_id"]}, {"_id": 0}).to_list(length=None)
    for t in tokens:
        proof = await proofs_col.find_one({"proof_id": t["proof_id"]}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        if proof:
            t["proof_title"] = proof.get("title", "")
            t["proof_type"] = proof.get("proof_type", "")
            t["location"] = proof.get("location", "")
    return {"tokens": tokens, "market_price": await get_market_price()}

@app.post("/api/tokens/{token_id}/retire")
async def retire_token(token_id: str, req: RetireRequest, user=Depends(get_current_user)):
    token = await tokens_col.find_one({"token_id": token_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["available_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient available quantity")

    # Attempt on-chain retirement via CarbonCreditRetirement contract
    # Use the stored on-chain token ID if available
    on_chain_token_id = token.get("on_chain_token_id")
    on_chain_tx = None
    if _bc and on_chain_token_id is not None:
        user_data = await users_col.find_one({"user_id": user["user_id"]}, {"_id": 0, "name": 1})
        beneficiary = (user_data.get("name") or "Anonymous") if user_data else "Anonymous"
        on_chain_tx = _bc.retire_credit(
            token_id=on_chain_token_id,
            beneficiary=beneficiary,
            reason=req.reason or "Carbon offset commitment",
        )

    blockchain_hash = on_chain_tx or generate_blockchain_hash()
    await tokens_col.update_one(
        {"token_id": token_id},
        {"$inc": {"available_quantity": -req.quantity, "retired_quantity": req.quantity}}
    )
    await users_col.update_one(
        {"user_id": user["user_id"]},
        {"$inc": {"total_retired": req.quantity}}
    )
    tx_id = str(uuid.uuid4())
    await transactions_col.insert_one({
        "tx_id": tx_id,
        "type": "retire",
        "buyer_id": user["user_id"],
        "seller_id": user["user_id"],
        "token_id": token_id,
        "quantity": req.quantity,
        "price": 0,
        "reason": req.reason,
        "blockchain_hash": blockchain_hash,
        "status": "completed",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    # Generate retirement certificate
    impact = get_impact_equivalents(req.quantity)
    cert_id = str(uuid.uuid4())
    serial = f"CC-{random.randint(10000, 99999)}-{random.randint(1000, 9999)}"
    await certificates_col.insert_one({
        "cert_id": cert_id,
        "user_id": user["user_id"],
        "tx_id": tx_id,
        "quantity": req.quantity,
        "impact": impact,
        "reason": req.reason or "Carbon offset commitment",
        "blockchain_hash": blockchain_hash,
        "serial_number": serial,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    return {"message": "Credits retired successfully", "blockchain_hash": blockchain_hash, "quantity_retired": req.quantity, "certificate_id": cert_id, "serial_number": serial}

# ============ MARKETPLACE ROUTES ============

@app.get("/api/marketplace")
async def get_marketplace():
    listings = await listings_col.find({"status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for l in listings:
        seller = await users_col.find_one({"user_id": l["seller_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        token = await tokens_col.find_one({"token_id": l["token_id"]}, {"_id": 0})
        proof = None
        if token:
            proof = await proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0, "proof_type": 1, "title": 1, "location": 1})
        l["seller_name"] = seller["name"] if seller else "Unknown"
        l["seller_wallet"] = seller.get("wallet_address", "") if seller else ""
        l["proof_type"] = proof.get("proof_type", "") if proof else ""
        l["proof_title"] = proof.get("title", "") if proof else ""
        l["location"] = proof.get("location", "") if proof else ""
    return {"listings": listings, "market_price": await get_market_price()}

@app.post("/api/marketplace/list")
async def create_listing(req: ListingCreateRequest, user=Depends(get_current_user)):
    token = await tokens_col.find_one({"token_id": req.token_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["available_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient available quantity")

    listing_id = str(uuid.uuid4())

    # Use the stored on-chain token ID if available
    on_chain_token_id = token.get("on_chain_token_id")
    on_chain_tx, on_chain_listing_id = (None, None)
    if _bc and on_chain_token_id is not None:
        price_wei = int(req.price_per_unit * 1e18)  # convert ETH to wei
        on_chain_tx, on_chain_listing_id = _bc.create_listing(
            token_id=on_chain_token_id,
            price_per_unit_wei=price_wei,
            quantity=max(1, int(req.quantity)),
        )

    blockchain_hash = on_chain_tx or generate_blockchain_hash()
    await listings_col.insert_one({
        "listing_id": listing_id,
        "token_id": req.token_id,
        "seller_id": user["user_id"],
        "price_per_unit": req.price_per_unit,
        "quantity": req.quantity,
        "remaining_quantity": req.quantity,
        "status": "active",
        "blockchain_hash": blockchain_hash,
        "on_chain_listing_id": on_chain_listing_id,  # sequential on-chain listing ID
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    await tokens_col.update_one(
        {"token_id": req.token_id},
        {"$inc": {"available_quantity": -req.quantity, "listed_quantity": req.quantity}}
    )
    return {"listing_id": listing_id, "blockchain_hash": blockchain_hash, "message": "Listing created"}

@app.post("/api/marketplace/{listing_id}/buy")
@limiter.limit("20/minute")
async def buy_listing(request: Request, listing_id: str, req: BuyRequest, user=Depends(get_current_user)):
    listing = await listings_col.find_one({"listing_id": listing_id, "status": "active"}, {"_id": 0})
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found")
    if listing["remaining_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient quantity available")
    if listing["seller_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot buy your own listing")

    total_price = listing["price_per_unit"] * req.quantity
    blockchain_hash = generate_blockchain_hash()

    new_remaining = listing["remaining_quantity"] - req.quantity
    update_status = "active" if new_remaining > 0 else "sold"
    await listings_col.update_one(
        {"listing_id": listing_id},
        {"$set": {"remaining_quantity": new_remaining, "status": update_status}}
    )

    seller_token = await tokens_col.find_one({"token_id": listing["token_id"]}, {"_id": 0})
    existing_token = await tokens_col.find_one(
        {"proof_id": seller_token["proof_id"], "owner_id": user["user_id"]},
        {"_id": 0}
    )

    if existing_token:
        await tokens_col.update_one(
            {"token_id": existing_token["token_id"]},
            {"$inc": {"quantity": req.quantity, "available_quantity": req.quantity}}
        )
    else:
        new_token_id = str(uuid.uuid4())
        await tokens_col.insert_one({
            "token_id": new_token_id,
            "proof_id": seller_token["proof_id"],
            "owner_id": user["user_id"],
            "original_owner_id": seller_token["original_owner_id"],
            "quantity": req.quantity,
            "available_quantity": req.quantity,
            "retired_quantity": 0,
            "listed_quantity": 0,
            "price_at_mint": seller_token["price_at_mint"],
            "blockchain_hash": blockchain_hash,
            "contract_address": seller_token["contract_address"],
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })

    await tokens_col.update_one(
        {"token_id": listing["token_id"]},
        {"$inc": {"listed_quantity": -req.quantity, "quantity": -req.quantity}}
    )

    await users_col.update_one({"user_id": user["user_id"]}, {"$inc": {"total_credits": req.quantity}})
    await users_col.update_one({"user_id": listing["seller_id"]}, {"$inc": {"total_credits": -req.quantity}})

    await transactions_col.insert_one({
        "tx_id": str(uuid.uuid4()),
        "type": "buy",
        "buyer_id": user["user_id"],
        "seller_id": listing["seller_id"],
        "listing_id": listing_id,
        "token_id": listing["token_id"],
        "quantity": req.quantity,
        "price": total_price,
        "blockchain_hash": blockchain_hash,
        "status": "completed",
        "created_at": datetime.now(timezone.utc).isoformat()
    })

    return {"message": "Purchase successful", "blockchain_hash": blockchain_hash, "total_price": total_price}

# ============ DASHBOARD ============

@app.get("/api/dashboard")
async def get_dashboard(user=Depends(get_current_user)):
    user_data = await users_col.find_one({"user_id": user["user_id"]}, {"_id": 0})
    tokens = await tokens_col.find({"owner_id": user["user_id"]}, {"_id": 0}).to_list(length=None)
    recent_txns = await transactions_col.find(
        {"$or": [{"buyer_id": user["user_id"]}, {"seller_id": user["user_id"]}]},
        {"_id": 0}
    ).sort("created_at", -1).limit(10).to_list(length=10)

    market_price = await get_market_price()
    total_value = sum(t["available_quantity"] * market_price for t in tokens)
    proofs_count = await proofs_col.count_documents({"user_id": user["user_id"]})
    pending_proofs = await proofs_col.count_documents({"user_id": user["user_id"], "status": "pending"})

    return {
        "portfolio": {
            "total_credits": user_data.get("total_credits", 0),
            "total_retired": user_data.get("total_retired", 0),
            "total_value": round(total_value, 2),
            "market_price": market_price,
            "tokens_count": len(tokens),
            "proofs_count": proofs_count,
            "pending_proofs": pending_proofs,
        },
        "tokens": tokens,
        "recent_transactions": recent_txns,
    }

@app.get("/api/dashboard/market-trends")
async def get_market_trends():
    data = await market_data_col.find({}, {"_id": 0}).sort("timestamp", 1).to_list(length=None)
    recent_txns = await transactions_col.find(
        {"type": {"$in": ["buy", "sell"]}},
        {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(length=20)

    total_volume = sum(t.get("price", 0) for t in recent_txns)
    total_credits_traded = sum(t.get("quantity", 0) for t in recent_txns)

    return {
        "price_history": data[-90:],
        "current_price": await get_market_price(),
        "total_volume_24h": round(total_volume, 2),
        "total_credits_traded": round(total_credits_traded, 4),
        "recent_trades": recent_txns[:10],
    }

# ============ LEADERBOARD ============

@app.get("/api/leaderboard")
async def get_leaderboard():
    users = await users_col.find({"role": "user"}, {"_id": 0, "password": 0}).sort("total_credits", -1).limit(50).to_list(length=50)
    for i, u in enumerate(users):
        u["rank"] = i + 1
        u["proofs_submitted"] = await proofs_col.count_documents({"user_id": u["user_id"]})
        u["proofs_approved"] = await proofs_col.count_documents({"user_id": u["user_id"], "status": "approved"})
    return {"leaderboard": users}

# ============ ADMIN ============

@app.get("/api/admin/stats")
async def get_admin_stats(user=Depends(require_admin)):
    total_users = await users_col.count_documents({"role": "user"})
    total_proofs = await proofs_col.count_documents({})
    pending_proofs = await proofs_col.count_documents({"status": "pending"})
    approved_proofs = await proofs_col.count_documents({"status": "approved"})
    rejected_proofs = await proofs_col.count_documents({"status": "rejected"})
    total_tokens = await tokens_col.count_documents({})
    active_listings = await listings_col.count_documents({"status": "active"})
    total_transactions = await transactions_col.count_documents({})

    pipeline = [{"$group": {"_id": None, "total": {"$sum": "$quantity"}}}]
    total_credits = await tokens_col.aggregate(pipeline).to_list(length=None)
    credits_sum = total_credits[0]["total"] if total_credits else 0

    pipeline_retired = [{"$group": {"_id": None, "total": {"$sum": "$retired_quantity"}}}]
    retired_sum_result = await tokens_col.aggregate(pipeline_retired).to_list(length=None)
    retired_sum = retired_sum_result[0]["total"] if retired_sum_result else 0

    return {
        "total_users": total_users,
        "total_proofs": total_proofs,
        "pending_proofs": pending_proofs,
        "approved_proofs": approved_proofs,
        "rejected_proofs": rejected_proofs,
        "total_tokens": total_tokens,
        "active_listings": active_listings,
        "total_transactions": total_transactions,
        "total_credits_minted": round(credits_sum, 4),
        "total_credits_retired": round(retired_sum, 4),
        "market_price": await get_market_price(),
    }

@app.get("/api/admin/pending")
async def get_pending_proofs(user=Depends(require_admin)):
    proofs = await proofs_col.find({"status": "pending"}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for p in proofs:
        owner = await users_col.find_one({"user_id": p["user_id"]}, {"_id": 0, "name": 1, "email": 1})
        p["owner_name"] = owner["name"] if owner else "Unknown"
        p["owner_email"] = owner["email"] if owner else ""
    return {"proofs": proofs}

# ============ EXPLORE / BROWSE (OpenSea-style) ============

@app.get("/api/explore")
async def explore_tokens(
    collection: Optional[str] = None,
    proof_type: Optional[str] = None,
    sort_by: Optional[str] = "recent",
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    search: Optional[str] = None,
    rarity: Optional[str] = None,
):
    query = {"status": "active"}
    if collection:
        query["collection"] = collection
    if rarity:
        query["rarity"] = rarity

    tokens = await tokens_col.find(query, {"_id": 0}).to_list(length=None)

    for t in tokens:
        proof = await proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0})
        owner = await users_col.find_one({"user_id": t["owner_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        listing = await listings_col.find_one({"token_id": t["token_id"], "status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0})

        t["proof_title"] = proof.get("title", "") if proof else ""
        t["proof_type"] = proof.get("proof_type", "") if proof else ""
        t["description"] = proof.get("description", "") if proof else ""
        t["location"] = proof.get("location", "") if proof else ""
        t["owner_name"] = owner.get("name", "Unknown") if owner else "Unknown"
        t["owner_wallet"] = owner.get("wallet_address", "") if owner else ""
        t["listing"] = listing
        t["current_price"] = listing["price_per_unit"] if listing else None
        t["is_listed"] = listing is not None

        if not t.get("image_url"):
            type_images = {
                "tree_planting": "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&q=80",
                "solar_energy": "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80",
                "reforestation": "https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&q=80",
                "certificate": "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&q=80",
            }
            t["image_url"] = type_images.get(t.get("proof_type"), "")

    if proof_type:
        tokens = [t for t in tokens if t.get("proof_type") == proof_type]
    if search:
        s = search.lower()
        tokens = [t for t in tokens if s in t.get("proof_title", "").lower() or s in t.get("description", "").lower() or s in t.get("location", "").lower() or s in t.get("collection", "").lower()]
    if min_price is not None:
        tokens = [t for t in tokens if t.get("current_price") and t["current_price"] >= min_price]
    if max_price is not None:
        tokens = [t for t in tokens if t.get("current_price") and t["current_price"] <= max_price]

    if sort_by == "price_low":
        tokens.sort(key=lambda x: x.get("current_price") or 99999)
    elif sort_by == "price_high":
        tokens.sort(key=lambda x: -(x.get("current_price") or 0))
    elif sort_by == "popular":
        tokens.sort(key=lambda x: -(x.get("views", 0) + x.get("favorites_count", 0)))
    else:
        tokens.sort(key=lambda x: x.get("created_at", ""), reverse=True)

    collections = await tokens_col.aggregate([
        {"$match": {"status": "active"}},
        {"$group": {"_id": "$collection", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}}
    ]).to_list(length=None)
    coll_list = [{"name": c["_id"], "count": c["count"]} for c in collections if c["_id"]]

    return {
        "tokens": tokens,
        "total": len(tokens),
        "collections": coll_list,
        "market_price": await get_market_price(),
    }

# ============ TOKEN DETAIL (OpenSea-style) ============

@app.get("/api/tokens/{token_id}/detail")
async def get_token_detail(token_id: str):
    token = await tokens_col.find_one({"token_id": token_id}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")

    await tokens_col.update_one({"token_id": token_id}, {"$inc": {"views": 1}})

    proof = await proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0})
    owner = await users_col.find_one({"user_id": token["owner_id"]}, {"_id": 0, "name": 1, "wallet_address": 1, "user_id": 1})
    original_owner = await users_col.find_one({"user_id": token.get("original_owner_id")}, {"_id": 0, "name": 1, "wallet_address": 1, "user_id": 1})
    listing = await listings_col.find_one({"token_id": token_id, "status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0})

    tx_history = await transactions_col.find(
        {"$or": [{"token_id": token_id}, {"listing_id": {"$exists": True}}]},
        {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(length=20)
    for tx in tx_history:
        b = await users_col.find_one({"user_id": tx.get("buyer_id")}, {"_id": 0, "name": 1})
        s = await users_col.find_one({"user_id": tx.get("seller_id")}, {"_id": 0, "name": 1})
        tx["buyer_name"] = b["name"] if b else "Unknown"
        tx["seller_name"] = s["name"] if s else "Unknown"

    token_offers = await offers_col.find({"token_id": token_id}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for o in token_offers:
        off = await users_col.find_one({"user_id": o["offerer_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        o["offerer_name"] = off["name"] if off else "Unknown"
        o["offerer_wallet"] = off.get("wallet_address", "") if off else ""

    fav_count = await favorites_col.count_documents({"token_id": token_id})

    if not token.get("image_url"):
        pt = proof.get("proof_type", "") if proof else ""
        type_images = {
            "tree_planting": "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&q=80",
            "solar_energy": "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80",
            "reforestation": "https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&q=80",
            "certificate": "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&q=80",
        }
        token["image_url"] = type_images.get(pt, "")

    return {
        "token": token,
        "proof": {k: v for k, v in (proof or {}).items() if k != "user_id"} if proof else None,
        "owner": owner,
        "original_owner": original_owner,
        "listing": listing,
        "offers": token_offers,
        "transaction_history": tx_history,
        "favorites_count": fav_count,
        "market_price": await get_market_price(),
    }

# ============ OFFERS ============

@app.post("/api/tokens/{token_id}/offer")
async def make_offer(token_id: str, req: MakeOfferRequest, user=Depends(get_current_user)):
    token = await tokens_col.find_one({"token_id": token_id}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["owner_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot make offer on your own token")

    offer_id = str(uuid.uuid4())
    await offers_col.insert_one({
        "offer_id": offer_id,
        "token_id": token_id,
        "offerer_id": user["user_id"],
        "owner_id": token["owner_id"],
        "price": req.price,
        "message": req.message,
        "status": "pending",
        "blockchain_hash": generate_blockchain_hash(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    offerer = await users_col.find_one({"user_id": user["user_id"]}, {"_id": 0, "name": 1})
    owner = await users_col.find_one({"user_id": token["owner_id"]}, {"_id": 0, "name": 1})
    await activities_col.insert_one({
        "activity_id": str(uuid.uuid4()),
        "type": "offer",
        "from_user": offerer["name"] if offerer else "Unknown",
        "from_id": user["user_id"],
        "to_user": owner["name"] if owner else "Unknown",
        "to_id": token["owner_id"],
        "token_id": token_id,
        "price": req.price,
        "blockchain_hash": generate_blockchain_hash(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    return {"offer_id": offer_id, "message": "Offer submitted"}

@app.get("/api/offers/received")
async def get_received_offers(user=Depends(get_current_user)):
    offers = await offers_col.find({"owner_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for o in offers:
        off = await users_col.find_one({"user_id": o["offerer_id"]}, {"_id": 0, "name": 1})
        token = await tokens_col.find_one({"token_id": o["token_id"]}, {"_id": 0})
        proof = await proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0, "title": 1}) if token else None
        o["offerer_name"] = off["name"] if off else "Unknown"
        o["token_title"] = proof["title"] if proof else "Carbon Credit"
    return {"offers": offers}

@app.put("/api/offers/{offer_id}/action")
async def offer_action(offer_id: str, req: OfferActionRequest, user=Depends(get_current_user)):
    offer = await offers_col.find_one({"offer_id": offer_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not offer:
        raise HTTPException(status_code=404, detail="Offer not found")
    if offer["status"] != "pending":
        raise HTTPException(status_code=400, detail="Offer already processed")

    if req.action == "accept":
        token = await tokens_col.find_one({"token_id": offer["token_id"]}, {"_id": 0})
        if not token or token["available_quantity"] <= 0:
            raise HTTPException(status_code=400, detail="No available quantity to transfer")

        transfer_qty = min(token["available_quantity"], 1.0)
        blockchain_hash = generate_blockchain_hash()

        existing = await tokens_col.find_one({"proof_id": token["proof_id"], "owner_id": offer["offerer_id"]}, {"_id": 0})
        if existing:
            await tokens_col.update_one({"token_id": existing["token_id"]}, {"$inc": {"quantity": transfer_qty, "available_quantity": transfer_qty}})
        else:
            await tokens_col.insert_one({
                "token_id": str(uuid.uuid4()),
                "proof_id": token["proof_id"],
                "owner_id": offer["offerer_id"],
                "original_owner_id": token["original_owner_id"],
                "quantity": transfer_qty,
                "available_quantity": transfer_qty,
                "retired_quantity": 0,
                "listed_quantity": 0,
                "price_at_mint": token["price_at_mint"],
                "blockchain_hash": blockchain_hash,
                "contract_address": token["contract_address"],
                "status": "active",
                "image_url": token.get("image_url", ""),
                "collection": token.get("collection", ""),
                "rarity": token.get("rarity", "common"),
                "views": 0,
                "favorites_count": 0,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })

        await tokens_col.update_one({"token_id": offer["token_id"]}, {"$inc": {"available_quantity": -transfer_qty, "quantity": -transfer_qty}})
        await users_col.update_one({"user_id": offer["offerer_id"]}, {"$inc": {"total_credits": transfer_qty}})
        await users_col.update_one({"user_id": user["user_id"]}, {"$inc": {"total_credits": -transfer_qty}})

        await transactions_col.insert_one({
            "tx_id": str(uuid.uuid4()),
            "type": "buy",
            "buyer_id": offer["offerer_id"],
            "seller_id": user["user_id"],
            "token_id": offer["token_id"],
            "quantity": transfer_qty,
            "price": offer["price"],
            "blockchain_hash": blockchain_hash,
            "status": "completed",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

        offerer = await users_col.find_one({"user_id": offer["offerer_id"]}, {"_id": 0, "name": 1})
        await activities_col.insert_one({
            "activity_id": str(uuid.uuid4()),
            "type": "sale",
            "from_user": user["name"],
            "from_id": user["user_id"],
            "to_user": offerer["name"] if offerer else "Unknown",
            "to_id": offer["offerer_id"],
            "token_id": offer["token_id"],
            "price": offer["price"],
            "quantity": transfer_qty,
            "blockchain_hash": blockchain_hash,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    await offers_col.update_one({"offer_id": offer_id}, {"$set": {"status": "accepted" if req.action == "accept" else "rejected"}})
    return {"message": f"Offer {req.action}ed"}

# ============ FAVORITES ============

@app.post("/api/tokens/{token_id}/favorite")
async def toggle_favorite(token_id: str, user=Depends(get_current_user)):
    existing = await favorites_col.find_one({"user_id": user["user_id"], "token_id": token_id})
    if existing:
        await favorites_col.delete_one({"user_id": user["user_id"], "token_id": token_id})
        await tokens_col.update_one({"token_id": token_id}, {"$inc": {"favorites_count": -1}})
        return {"favorited": False}
    else:
        await favorites_col.insert_one({"user_id": user["user_id"], "token_id": token_id, "created_at": datetime.now(timezone.utc).isoformat()})
        await tokens_col.update_one({"token_id": token_id}, {"$inc": {"favorites_count": 1}})
        return {"favorited": True}

@app.get("/api/favorites")
async def get_favorites(user=Depends(get_current_user)):
    favs = await favorites_col.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(length=None)
    token_ids = [f["token_id"] for f in favs]
    tokens = await tokens_col.find({"token_id": {"$in": token_ids}}, {"_id": 0}).to_list(length=None)
    for t in tokens:
        proof = await proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        owner = await users_col.find_one({"user_id": t["owner_id"]}, {"_id": 0, "name": 1})
        listing = await listings_col.find_one({"token_id": t["token_id"], "status": "active"}, {"_id": 0})
        t["proof_title"] = proof.get("title", "") if proof else ""
        t["proof_type"] = proof.get("proof_type", "") if proof else ""
        t["location"] = proof.get("location", "") if proof else ""
        t["owner_name"] = owner.get("name", "Unknown") if owner else "Unknown"
        t["current_price"] = listing["price_per_unit"] if listing else None
        t["is_listed"] = listing is not None
    return {"tokens": tokens}

# ============ ACTIVITY FEED ============

@app.get("/api/activity")
async def get_activity():
    activities = await activities_col.find({}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(length=50)
    return {"activities": activities}

# ============ USER PROFILE (Public) ============

@app.get("/api/users/{user_id}/profile")
async def get_user_profile(user_id: str):
    u = await users_col.find_one({"user_id": user_id}, {"_id": 0, "password": 0})
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    tokens = await tokens_col.find({"owner_id": user_id}, {"_id": 0}).to_list(length=None)
    for t in tokens:
        proof = await proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        listing = await listings_col.find_one({"token_id": t["token_id"], "status": "active"}, {"_id": 0})
        t["proof_title"] = proof.get("title", "") if proof else ""
        t["proof_type"] = proof.get("proof_type", "") if proof else ""
        t["location"] = proof.get("location", "") if proof else ""
        t["current_price"] = listing["price_per_unit"] if listing else None
        t["is_listed"] = listing is not None
        if not t.get("image_url"):
            type_images = {
                "tree_planting": "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&q=80",
                "solar_energy": "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80",
                "reforestation": "https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&q=80",
                "certificate": "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&q=80",
            }
            t["image_url"] = type_images.get(t.get("proof_type"), "")

    proofs_count = await proofs_col.count_documents({"user_id": user_id, "status": "approved"})
    return {
        "user": {
            "user_id": u["user_id"],
            "name": u["name"],
            "wallet_address": u.get("wallet_address", ""),
            "total_credits": u.get("total_credits", 0),
            "total_retired": u.get("total_retired", 0),
            "created_at": u.get("created_at", ""),
            "proofs_count": proofs_count,
        },
        "tokens": tokens,
        "market_price": await get_market_price(),
    }

# ============ COLLECTIONS ============

@app.get("/api/collections")
async def get_collections():
    pipeline = [
        {"$match": {"status": "active"}},
        {"$group": {
            "_id": "$collection",
            "count": {"$sum": 1},
            "total_quantity": {"$sum": "$quantity"},
            "image_url": {"$first": "$image_url"},
        }},
        {"$sort": {"count": -1}},
    ]
    collections = await tokens_col.aggregate(pipeline).to_list(length=None)
    result = []
    for c in collections:
        if c["_id"]:
            floor_token = await tokens_col.find_one({"collection": c["_id"], "status": "active"}, {"_id": 0, "token_id": 1})
            floor_listing = None
            if floor_token:
                floor_listing = await listings_col.find_one(
                    {"token_id": floor_token["token_id"], "status": "active"},
                    {"_id": 0, "price_per_unit": 1}
                )
            result.append({
                "name": c["_id"],
                "count": c["count"],
                "total_quantity": round(c["total_quantity"], 4),
                "image_url": c.get("image_url", ""),
                "floor_price": floor_listing["price_per_unit"] if floor_listing else None,
            })
    return {"collections": result}


# ============ GREEN SCORE & REPUTATION ============

@app.get("/api/green-score/me")
async def get_my_green_score(user=Depends(get_current_user)):
    score, breakdown = await calculate_green_score(user["user_id"])
    total_retired = user.get("total_retired", 0)
    impact = get_impact_equivalents(total_retired)

    if score >= 800:
        tier = "Legendary"
    elif score >= 500:
        tier = "Champion"
    elif score >= 300:
        tier = "Guardian"
    elif score >= 100:
        tier = "Advocate"
    else:
        tier = "Seedling"

    return {
        "score": score,
        "tier": tier,
        "breakdown": breakdown,
        "impact": impact,
        "total_retired": total_retired,
    }

@app.get("/api/green-score/{user_id}")
async def get_green_score(user_id: str):
    score, breakdown = await calculate_green_score(user_id)
    u = await users_col.find_one({"user_id": user_id}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=404, detail="User not found")

    total_retired = u.get("total_retired", 0)
    impact = get_impact_equivalents(total_retired)

    if score >= 800:
        tier = "Legendary"
    elif score >= 500:
        tier = "Champion"
    elif score >= 300:
        tier = "Guardian"
    elif score >= 100:
        tier = "Advocate"
    else:
        tier = "Seedling"

    return {
        "score": score,
        "tier": tier,
        "breakdown": breakdown,
        "impact": impact,
        "total_retired": total_retired,
    }

# ============ CARBON FOOTPRINT CALCULATOR ============

@app.post("/api/calculator/footprint")
async def calculate_footprint(req: FootprintRequest):
    electricity_co2 = req.electricity_kwh * 0.000417 * 12  # tonnes/year (US avg)
    car_co2 = req.car_miles * 0.000404 * 52                # tonnes/year
    flight_co2 = req.flights_hours * 0.255                   # tonnes/year
    food_co2 = req.meat_meals_per_week * 0.0027 * 52        # tonnes/year
    base_co2 = 2.0 * req.household_size                     # base household

    total = electricity_co2 + car_co2 + flight_co2 + food_co2 + base_co2
    total = round(total, 2)

    market_price = await get_market_price()
    offset_cost = round(total * market_price, 2)
    impact = get_impact_equivalents(total)

    return {
        "total_footprint_tonnes": total,
        "breakdown": {
            "electricity": round(electricity_co2, 2),
            "transport": round(car_co2, 2),
            "flights": round(flight_co2, 2),
            "food": round(food_co2, 2),
            "household": round(base_co2, 2),
        },
        "offset_credits_needed": total,
        "offset_cost": offset_cost,
        "market_price": market_price,
        "impact_if_offset": impact,
        "comparison": {
            "world_avg": 4.7,
            "us_avg": 15.5,
            "eu_avg": 6.8,
            "your_footprint": total,
        },
    }

# ============ ACHIEVEMENT BADGES ============

@app.get("/api/badges/me")
async def get_my_badges(user=Depends(get_current_user)):
    earned = await badges_col.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(length=None)
    earned_ids = {b["badge_id"] for b in earned}

    # Check for new badges
    newly_earned = []
    for badge_def in BADGE_DEFINITIONS:
        if badge_def["id"] not in earned_ids:
            try:
                if await check_badge_condition(badge_def["id"], user["user_id"]):
                    new_badge = {
                        "user_id": user["user_id"],
                        "badge_id": badge_def["id"],
                        "name": badge_def["name"],
                        "desc": badge_def["desc"],
                        "icon": badge_def["icon"],
                        "earned_at": datetime.now(timezone.utc).isoformat(),
                    }
                    await badges_col.insert_one(new_badge)
                    new_badge.pop("_id", None)
                    earned.append(new_badge)
                    newly_earned.append(badge_def["name"])
            except Exception:
                pass

    all_badges = []
    for badge_def in BADGE_DEFINITIONS:
        is_earned = badge_def["id"] in earned_ids or badge_def["id"] in [b["badge_id"] for b in earned]
        earned_data = next((b for b in earned if b.get("badge_id") == badge_def["id"]), None)
        all_badges.append({
            "badge_id": badge_def["id"],
            "name": badge_def["name"],
            "desc": badge_def["desc"],
            "icon": badge_def["icon"],
            "earned": is_earned,
            "earned_at": earned_data.get("earned_at") if earned_data else None,
        })

    return {"badges": all_badges, "total_earned": sum(1 for b in all_badges if b["earned"]), "newly_earned": newly_earned}

@app.get("/api/badges/{user_id}")
async def get_user_badges(user_id: str):
    earned = await badges_col.find({"user_id": user_id}, {"_id": 0}).to_list(length=None)
    earned_ids = {b["badge_id"] for b in earned}
    all_badges = []
    for badge_def in BADGE_DEFINITIONS:
        is_earned = badge_def["id"] in earned_ids
        earned_data = next((b for b in earned if b.get("badge_id") == badge_def["id"]), None)
        all_badges.append({
            "badge_id": badge_def["id"],
            "name": badge_def["name"],
            "desc": badge_def["desc"],
            "icon": badge_def["icon"],
            "earned": is_earned,
            "earned_at": earned_data.get("earned_at") if earned_data else None,
        })
    return {"badges": all_badges, "total_earned": sum(1 for b in all_badges if b["earned"])}

# ============ STAKING / GREEN REWARDS ============

@app.post("/api/staking/stake")
async def stake_credits(req: StakeRequest, user=Depends(get_current_user)):
    token = await tokens_col.find_one({"token_id": req.token_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["available_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient available quantity")

    stake_id = str(uuid.uuid4())
    now_ts = datetime.now(timezone.utc).isoformat()
    await stakes_col.insert_one({
        "stake_id": stake_id,
        "user_id": user["user_id"],
        "token_id": req.token_id,
        "quantity": req.quantity,
        "apy": 5.0,
        "rewards_earned": 0,
        "status": "active",
        "started_at": now_ts,
        "created_at": now_ts,
    })
    await tokens_col.update_one({"token_id": req.token_id}, {"$inc": {"available_quantity": -req.quantity}})

    return {"stake_id": stake_id, "message": "Credits staked successfully", "apy": 5.0}

@app.post("/api/staking/unstake")
async def unstake_credits(req: UnstakeRequest, user=Depends(get_current_user)):
    stake = await stakes_col.find_one({"stake_id": req.stake_id, "user_id": user["user_id"], "status": "active"}, {"_id": 0})
    if not stake:
        raise HTTPException(status_code=404, detail="Active stake not found")

    # Calculate rewards
    try:
        started = datetime.fromisoformat(stake["started_at"].replace("Z", "+00:00"))
    except Exception:
        started = datetime.now(timezone.utc) - timedelta(days=1)
    days_staked = max(1, (datetime.now(timezone.utc) - started).days)
    reward = round(stake["quantity"] * (stake["apy"] / 100) * (days_staked / 365), 6)

    await stakes_col.update_one(
        {"stake_id": req.stake_id},
        {"$set": {"status": "completed", "rewards_earned": reward, "completed_at": datetime.now(timezone.utc).isoformat()}}
    )

    await tokens_col.update_one(
        {"token_id": stake["token_id"]},
        {"$inc": {"available_quantity": stake["quantity"] + reward, "quantity": reward}}
    )
    await users_col.update_one({"user_id": user["user_id"]}, {"$inc": {"total_credits": reward}})

    return {"message": "Unstaked successfully", "quantity_returned": stake["quantity"], "rewards_earned": reward, "days_staked": days_staked}

@app.get("/api/staking/me")
async def get_my_stakes(user=Depends(get_current_user)):
    stakes = await stakes_col.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    for s in stakes:
        token = await tokens_col.find_one({"token_id": s["token_id"]}, {"_id": 0})
        proof = await proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0, "title": 1}) if token else None
        s["token_title"] = proof["title"] if proof else "Carbon Credit"
        # Calculate current rewards for active stakes
        if s["status"] == "active":
            try:
                started = datetime.fromisoformat(s["started_at"].replace("Z", "+00:00"))
            except Exception:
                started = datetime.now(timezone.utc) - timedelta(days=1)
            days = max(1, (datetime.now(timezone.utc) - started).days)
            s["current_reward"] = round(s["quantity"] * (s["apy"] / 100) * (days / 365), 6)
            s["days_staked"] = days
    total_staked = sum(s["quantity"] for s in stakes if s["status"] == "active")
    total_rewards = sum(s.get("current_reward", s.get("rewards_earned", 0)) for s in stakes)
    return {"stakes": stakes, "total_staked": total_staked, "total_rewards": round(total_rewards, 6)}

# ============ RETIREMENT CERTIFICATES ============

@app.get("/api/certificates/me")
async def get_my_certificates(user=Depends(get_current_user)):
    certs = await certificates_col.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(length=None)
    return {"certificates": certs}

@app.get("/api/certificates/{cert_id}")
async def get_certificate(cert_id: str):
    cert = await certificates_col.find_one({"cert_id": cert_id}, {"_id": 0})
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found")
    owner = await users_col.find_one({"user_id": cert["user_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
    cert["owner_name"] = owner["name"] if owner else "Unknown"
    cert["owner_wallet"] = owner.get("wallet_address", "") if owner else ""
    return cert

# ============ IMPACT DASHBOARD (Platform-wide) ============

@app.get("/api/impact")
async def get_platform_impact():
    pipeline_retired = [{"$group": {"_id": None, "total": {"$sum": "$retired_quantity"}}}]
    retired_result = await tokens_col.aggregate(pipeline_retired).to_list(length=None)
    total_retired = retired_result[0]["total"] if retired_result else 0

    pipeline_minted = [{"$group": {"_id": None, "total": {"$sum": "$quantity"}}}]
    minted_result = await tokens_col.aggregate(pipeline_minted).to_list(length=None)
    total_minted = minted_result[0]["total"] if minted_result else 0

    total_users = await users_col.count_documents({"role": "user"})
    total_proofs = await proofs_col.count_documents({"status": "approved"})
    stakes_list = await stakes_col.find({"status": "active"}, {"_id": 0}).to_list(length=None)
    total_staked = sum(s.get("quantity", 0) for s in stakes_list)

    impact = get_impact_equivalents(total_retired)

    return {
        "total_retired": round(total_retired, 4),
        "total_minted": round(total_minted, 4),
        "total_users": total_users,
        "total_proofs": total_proofs,
        "total_staked": round(total_staked, 4),
        "impact": impact,
        "market_price": await get_market_price(),
    }
