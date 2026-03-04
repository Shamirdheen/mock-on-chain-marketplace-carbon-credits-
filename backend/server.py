import os
import uuid
import hashlib
import random
from datetime import datetime, timezone, timedelta
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pymongo import MongoClient
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

app = FastAPI(title="CarbonChain Marketplace API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
JWT_SECRET = os.environ.get("JWT_SECRET")

client = MongoClient(MONGO_URL)
db = client[DB_NAME]

users_col = db["users"]
proofs_col = db["proofs"]
tokens_col = db["tokens"]
listings_col = db["listings"]
transactions_col = db["transactions"]
market_data_col = db["market_data"]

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

# ============ AUTH HELPERS ============

def create_token(user_id: str, role: str):
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("sub")
        user = users_col.find_one({"user_id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_admin(user=Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

def generate_blockchain_hash():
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

def get_market_price():
    latest = market_data_col.find_one(sort=[("timestamp", -1)], projection={"_id": 0})
    if latest:
        return latest["price"]
    return 28.50

# ============ SEED DATA ============

@app.on_event("startup")
def seed_data():
    users_col.create_index("user_id", unique=True)
    users_col.create_index("email", unique=True)
    proofs_col.create_index("proof_id", unique=True)
    tokens_col.create_index("token_id", unique=True)
    listings_col.create_index("listing_id", unique=True)
    transactions_col.create_index("tx_id", unique=True)

    if users_col.count_documents({}) == 0:
        admin_id = str(uuid.uuid4())
        users_col.insert_one({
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
            users_col.insert_one({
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
        for i, uid in enumerate(demo_users):
            pt = proof_types[i % len(proof_types)]
            pid = str(uuid.uuid4())
            qty = random.uniform(50, 500)
            score, confidence = calculate_carbon_score(pt, qty, "Demo proof with valid documentation")
            proofs_col.insert_one({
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
            tokens_col.insert_one({
                "token_id": tid,
                "proof_id": pid,
                "owner_id": uid,
                "original_owner_id": uid,
                "quantity": score,
                "available_quantity": score * 0.7,
                "retired_quantity": score * 0.1,
                "listed_quantity": score * 0.2,
                "price_at_mint": get_market_price(),
                "blockchain_hash": generate_blockchain_hash(),
                "contract_address": f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
                "status": "active",
                "created_at": (datetime.now(timezone.utc) - timedelta(days=random.randint(5, 60))).isoformat()
            })

            lid = str(uuid.uuid4())
            list_qty = score * 0.2
            listings_col.insert_one({
                "listing_id": lid,
                "token_id": tid,
                "seller_id": uid,
                "price_per_unit": round(get_market_price() + random.uniform(-5, 10), 2),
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
            market_data_col.insert_one({
                "timestamp": ts,
                "price": round(price, 2),
                "volume": volume,
                "high": round(price + random.uniform(0.5, 2), 2),
                "low": round(price - random.uniform(0.5, 2), 2),
            })

        for _ in range(20):
            buyer = random.choice(demo_users)
            seller = random.choice([u for u in demo_users if u != buyer])
            qty = round(random.uniform(0.5, 5), 4)
            price = round(get_market_price() * qty, 2)
            transactions_col.insert_one({
                "tx_id": str(uuid.uuid4()),
                "type": random.choice(["buy", "sell", "retire"]),
                "buyer_id": buyer,
                "seller_id": seller,
                "quantity": qty,
                "price": price,
                "blockchain_hash": generate_blockchain_hash(),
                "status": "completed",
                "created_at": (now - timedelta(days=random.randint(1, 60), hours=random.randint(0, 23))).isoformat()
            })

# ============ HEALTH ============

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "CarbonChain Marketplace"}

# ============ AUTH ROUTES ============

@app.post("/api/auth/register")
def register(req: RegisterRequest):
    if users_col.find_one({"email": req.email}):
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
    users_col.insert_one(user)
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
def login(req: LoginRequest):
    user = users_col.find_one({"email": req.email}, {"_id": 0})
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
def get_me(user=Depends(get_current_user)):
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
def connect_wallet(req: WalletConnectRequest, user=Depends(get_current_user)):
    users_col.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"wallet_address": req.wallet_address}}
    )
    return {"message": "Wallet connected", "wallet_address": req.wallet_address}

# ============ PROOF ROUTES ============

@app.post("/api/proofs/submit")
def submit_proof(req: ProofSubmitRequest, user=Depends(get_current_user)):
    proof_id = str(uuid.uuid4())
    ai_score, ai_confidence = calculate_carbon_score(req.proof_type, req.quantity_claimed, req.description)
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
        "blockchain_hash": "",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    proofs_col.insert_one(proof)
    return {
        "proof_id": proof_id,
        "ai_score": ai_score,
        "ai_confidence": ai_confidence,
        "status": "pending",
        "message": "Proof submitted. AI score calculated. Awaiting admin verification."
    }

@app.get("/api/proofs")
def get_user_proofs(user=Depends(get_current_user)):
    proofs = list(proofs_col.find({"user_id": user["user_id"]}, {"_id": 0}))
    return {"proofs": proofs}

@app.get("/api/proofs/all")
def get_all_proofs(user=Depends(require_admin)):
    proofs = list(proofs_col.find({}, {"_id": 0}).sort("created_at", -1))
    for p in proofs:
        owner = users_col.find_one({"user_id": p["user_id"]}, {"_id": 0, "name": 1, "email": 1})
        p["owner_name"] = owner["name"] if owner else "Unknown"
        p["owner_email"] = owner["email"] if owner else ""
    return {"proofs": proofs}

@app.put("/api/proofs/{proof_id}/verify")
def verify_proof(proof_id: str, req: VerifyProofRequest, user=Depends(require_admin)):
    proof = proofs_col.find_one({"proof_id": proof_id}, {"_id": 0})
    if not proof:
        raise HTTPException(status_code=404, detail="Proof not found")
    if proof["status"] != "pending":
        raise HTTPException(status_code=400, detail="Proof already processed")

    verified_qty = req.verified_quantity if req.verified_quantity else proof["ai_score"]
    blockchain_hash = generate_blockchain_hash()

    proofs_col.update_one(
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
        tokens_col.insert_one({
            "token_id": token_id,
            "proof_id": proof_id,
            "owner_id": proof["user_id"],
            "original_owner_id": proof["user_id"],
            "quantity": verified_qty,
            "available_quantity": verified_qty,
            "retired_quantity": 0,
            "listed_quantity": 0,
            "price_at_mint": get_market_price(),
            "blockchain_hash": generate_blockchain_hash(),
            "contract_address": f"0x{''.join(random.choices('0123456789abcdef', k=40))}",
            "status": "active",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        users_col.update_one(
            {"user_id": proof["user_id"]},
            {"$inc": {"total_credits": verified_qty}}
        )

    return {"message": f"Proof {req.status}", "blockchain_hash": blockchain_hash}

# ============ TOKEN ROUTES ============

@app.get("/api/tokens")
def get_user_tokens(user=Depends(get_current_user)):
    tokens = list(tokens_col.find({"owner_id": user["user_id"]}, {"_id": 0}))
    for t in tokens:
        proof = proofs_col.find_one({"proof_id": t["proof_id"]}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        if proof:
            t["proof_title"] = proof.get("title", "")
            t["proof_type"] = proof.get("proof_type", "")
            t["location"] = proof.get("location", "")
    return {"tokens": tokens, "market_price": get_market_price()}

@app.post("/api/tokens/{token_id}/retire")
def retire_token(token_id: str, req: RetireRequest, user=Depends(get_current_user)):
    token = tokens_col.find_one({"token_id": token_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["available_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient available quantity")

    blockchain_hash = generate_blockchain_hash()
    tokens_col.update_one(
        {"token_id": token_id},
        {"$inc": {"available_quantity": -req.quantity, "retired_quantity": req.quantity}}
    )
    users_col.update_one(
        {"user_id": user["user_id"]},
        {"$inc": {"total_retired": req.quantity}}
    )
    transactions_col.insert_one({
        "tx_id": str(uuid.uuid4()),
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
    return {"message": "Credits retired successfully", "blockchain_hash": blockchain_hash, "quantity_retired": req.quantity}

# ============ MARKETPLACE ROUTES ============

@app.get("/api/marketplace")
def get_marketplace():
    listings = list(listings_col.find({"status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0}).sort("created_at", -1))
    for l in listings:
        seller = users_col.find_one({"user_id": l["seller_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        token = tokens_col.find_one({"token_id": l["token_id"]}, {"_id": 0})
        proof = None
        if token:
            proof = proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0, "proof_type": 1, "title": 1, "location": 1})
        l["seller_name"] = seller["name"] if seller else "Unknown"
        l["seller_wallet"] = seller.get("wallet_address", "") if seller else ""
        l["proof_type"] = proof.get("proof_type", "") if proof else ""
        l["proof_title"] = proof.get("title", "") if proof else ""
        l["location"] = proof.get("location", "") if proof else ""
    return {"listings": listings, "market_price": get_market_price()}

@app.post("/api/marketplace/list")
def create_listing(req: ListingCreateRequest, user=Depends(get_current_user)):
    token = tokens_col.find_one({"token_id": req.token_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["available_quantity"] < req.quantity:
        raise HTTPException(status_code=400, detail="Insufficient available quantity")

    listing_id = str(uuid.uuid4())
    blockchain_hash = generate_blockchain_hash()
    listings_col.insert_one({
        "listing_id": listing_id,
        "token_id": req.token_id,
        "seller_id": user["user_id"],
        "price_per_unit": req.price_per_unit,
        "quantity": req.quantity,
        "remaining_quantity": req.quantity,
        "status": "active",
        "blockchain_hash": blockchain_hash,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    tokens_col.update_one(
        {"token_id": req.token_id},
        {"$inc": {"available_quantity": -req.quantity, "listed_quantity": req.quantity}}
    )
    return {"listing_id": listing_id, "blockchain_hash": blockchain_hash, "message": "Listing created"}

@app.post("/api/marketplace/{listing_id}/buy")
def buy_listing(listing_id: str, req: BuyRequest, user=Depends(get_current_user)):
    listing = listings_col.find_one({"listing_id": listing_id, "status": "active"}, {"_id": 0})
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
    listings_col.update_one(
        {"listing_id": listing_id},
        {"$set": {"remaining_quantity": new_remaining, "status": update_status}}
    )

    existing_token = tokens_col.find_one(
        {"proof_id": tokens_col.find_one({"token_id": listing["token_id"]}, {"_id": 0})["proof_id"],
         "owner_id": user["user_id"]},
        {"_id": 0}
    )

    if existing_token:
        tokens_col.update_one(
            {"token_id": existing_token["token_id"]},
            {"$inc": {"quantity": req.quantity, "available_quantity": req.quantity}}
        )
    else:
        seller_token = tokens_col.find_one({"token_id": listing["token_id"]}, {"_id": 0})
        new_token_id = str(uuid.uuid4())
        tokens_col.insert_one({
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

    tokens_col.update_one(
        {"token_id": listing["token_id"]},
        {"$inc": {"listed_quantity": -req.quantity, "quantity": -req.quantity}}
    )

    users_col.update_one({"user_id": user["user_id"]}, {"$inc": {"total_credits": req.quantity}})
    users_col.update_one({"user_id": listing["seller_id"]}, {"$inc": {"total_credits": -req.quantity}})

    transactions_col.insert_one({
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
def get_dashboard(user=Depends(get_current_user)):
    user_data = users_col.find_one({"user_id": user["user_id"]}, {"_id": 0})
    tokens = list(tokens_col.find({"owner_id": user["user_id"]}, {"_id": 0}))
    recent_txns = list(transactions_col.find(
        {"$or": [{"buyer_id": user["user_id"]}, {"seller_id": user["user_id"]}]},
        {"_id": 0}
    ).sort("created_at", -1).limit(10))

    total_value = sum(t["available_quantity"] * get_market_price() for t in tokens)
    proofs_count = proofs_col.count_documents({"user_id": user["user_id"]})
    pending_proofs = proofs_col.count_documents({"user_id": user["user_id"], "status": "pending"})

    return {
        "portfolio": {
            "total_credits": user_data.get("total_credits", 0),
            "total_retired": user_data.get("total_retired", 0),
            "total_value": round(total_value, 2),
            "market_price": get_market_price(),
            "tokens_count": len(tokens),
            "proofs_count": proofs_count,
            "pending_proofs": pending_proofs,
        },
        "tokens": tokens,
        "recent_transactions": recent_txns,
    }

@app.get("/api/dashboard/market-trends")
def get_market_trends():
    data = list(market_data_col.find({}, {"_id": 0}).sort("timestamp", 1))
    recent_txns = list(transactions_col.find(
        {"type": {"$in": ["buy", "sell"]}},
        {"_id": 0}
    ).sort("created_at", -1).limit(20))

    total_volume = sum(t.get("price", 0) for t in recent_txns)
    total_credits_traded = sum(t.get("quantity", 0) for t in recent_txns)

    return {
        "price_history": data[-90:],
        "current_price": get_market_price(),
        "total_volume_24h": round(total_volume, 2),
        "total_credits_traded": round(total_credits_traded, 4),
        "recent_trades": recent_txns[:10],
    }

# ============ LEADERBOARD ============

@app.get("/api/leaderboard")
def get_leaderboard():
    users = list(users_col.find({"role": "user"}, {"_id": 0, "password": 0}).sort("total_credits", -1).limit(50))
    for i, u in enumerate(users):
        u["rank"] = i + 1
        u["proofs_submitted"] = proofs_col.count_documents({"user_id": u["user_id"]})
        u["proofs_approved"] = proofs_col.count_documents({"user_id": u["user_id"], "status": "approved"})
    return {"leaderboard": users}

# ============ ADMIN ============

@app.get("/api/admin/stats")
def get_admin_stats(user=Depends(require_admin)):
    total_users = users_col.count_documents({"role": "user"})
    total_proofs = proofs_col.count_documents({})
    pending_proofs = proofs_col.count_documents({"status": "pending"})
    approved_proofs = proofs_col.count_documents({"status": "approved"})
    rejected_proofs = proofs_col.count_documents({"status": "rejected"})
    total_tokens = tokens_col.count_documents({})
    active_listings = listings_col.count_documents({"status": "active"})
    total_transactions = transactions_col.count_documents({})

    pipeline = [{"$group": {"_id": None, "total": {"$sum": "$quantity"}}}]
    total_credits = list(tokens_col.aggregate(pipeline))
    credits_sum = total_credits[0]["total"] if total_credits else 0

    pipeline_retired = [{"$group": {"_id": None, "total": {"$sum": "$retired_quantity"}}}]
    retired_sum_result = list(tokens_col.aggregate(pipeline_retired))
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
        "market_price": get_market_price(),
    }

@app.get("/api/admin/pending")
def get_pending_proofs(user=Depends(require_admin)):
    proofs = list(proofs_col.find({"status": "pending"}, {"_id": 0}).sort("created_at", -1))
    for p in proofs:
        owner = users_col.find_one({"user_id": p["user_id"]}, {"_id": 0, "name": 1, "email": 1})
        p["owner_name"] = owner["name"] if owner else "Unknown"
        p["owner_email"] = owner["email"] if owner else ""
    return {"proofs": proofs}
