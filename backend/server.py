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
offers_col = db["offers"]
favorites_col = db["favorites"]
activities_col = db["activities"]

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
    offers_col.create_index("offer_id", unique=True)
    activities_col.create_index("created_at", expireAfterSeconds=604800)
    favorites_col.create_index([("user_id", 1), ("token_id", 1)], unique=True)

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
            created_at = (datetime.now(timezone.utc) - timedelta(days=random.randint(5, 60))).isoformat()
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
                "image_url": token_images.get(pt, ""),
                "collection": collection_names.get(pt, "Other"),
                "rarity": random.choice(["common", "uncommon", "rare", "legendary"]),
                "views": random.randint(10, 500),
                "favorites_count": random.randint(0, 50),
                "created_at": created_at,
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
            tx_time = (now - timedelta(days=random.randint(1, 60), hours=random.randint(0, 23))).isoformat()
            tx_type = random.choice(["buy", "sell", "retire"])
            tx_id = str(uuid.uuid4())
            transactions_col.insert_one({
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
            buyer_info = users_col.find_one({"user_id": buyer}, {"_id": 0, "name": 1})
            seller_info = users_col.find_one({"user_id": seller}, {"_id": 0, "name": 1})
            activities_col.insert_one({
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
            all_tokens = list(tokens_col.find({"owner_id": {"$ne": offerer}}, {"_id": 0, "token_id": 1, "owner_id": 1}))
            if all_tokens:
                target = random.choice(all_tokens)
                offers_col.insert_one({
                    "offer_id": str(uuid.uuid4()),
                    "token_id": target["token_id"],
                    "offerer_id": offerer,
                    "owner_id": target["owner_id"],
                    "price": round(get_market_price() * random.uniform(0.8, 1.2), 2),
                    "message": random.choice(["Interested in this credit!", "Great project, would love to acquire.", "Fair offer for quality credits."]),
                    "status": random.choice(["pending", "pending", "accepted", "rejected"]),
                    "blockchain_hash": generate_blockchain_hash(),
                    "created_at": (now - timedelta(days=random.randint(1, 20))).isoformat(),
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

# ============ EXPLORE / BROWSE (OpenSea-style) ============

@app.get("/api/explore")
def explore_tokens(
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

    tokens = list(tokens_col.find(query, {"_id": 0}))

    for t in tokens:
        proof = proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0})
        owner = users_col.find_one({"user_id": t["owner_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        listing = listings_col.find_one({"token_id": t["token_id"], "status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0})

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

    collections = list(tokens_col.aggregate([
        {"$match": {"status": "active"}},
        {"$group": {"_id": "$collection", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}}
    ]))
    coll_list = [{"name": c["_id"], "count": c["count"]} for c in collections if c["_id"]]

    return {
        "tokens": tokens,
        "total": len(tokens),
        "collections": coll_list,
        "market_price": get_market_price(),
    }

# ============ TOKEN DETAIL (OpenSea-style) ============

@app.get("/api/tokens/{token_id}/detail")
def get_token_detail(token_id: str):
    token = tokens_col.find_one({"token_id": token_id}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")

    tokens_col.update_one({"token_id": token_id}, {"$inc": {"views": 1}})

    proof = proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0})
    owner = users_col.find_one({"user_id": token["owner_id"]}, {"_id": 0, "name": 1, "wallet_address": 1, "user_id": 1})
    original_owner = users_col.find_one({"user_id": token.get("original_owner_id")}, {"_id": 0, "name": 1, "wallet_address": 1, "user_id": 1})
    listing = listings_col.find_one({"token_id": token_id, "status": "active", "remaining_quantity": {"$gt": 0}}, {"_id": 0})

    tx_history = list(transactions_col.find(
        {"$or": [{"token_id": token_id}, {"listing_id": {"$exists": True}}]},
        {"_id": 0}
    ).sort("created_at", -1).limit(20))
    for tx in tx_history:
        b = users_col.find_one({"user_id": tx.get("buyer_id")}, {"_id": 0, "name": 1})
        s = users_col.find_one({"user_id": tx.get("seller_id")}, {"_id": 0, "name": 1})
        tx["buyer_name"] = b["name"] if b else "Unknown"
        tx["seller_name"] = s["name"] if s else "Unknown"

    token_offers = list(offers_col.find({"token_id": token_id}, {"_id": 0}).sort("created_at", -1))
    for o in token_offers:
        off = users_col.find_one({"user_id": o["offerer_id"]}, {"_id": 0, "name": 1, "wallet_address": 1})
        o["offerer_name"] = off["name"] if off else "Unknown"
        o["offerer_wallet"] = off.get("wallet_address", "") if off else ""

    fav_count = favorites_col.count_documents({"token_id": token_id})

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
        "market_price": get_market_price(),
    }

# ============ OFFERS ============

@app.post("/api/tokens/{token_id}/offer")
def make_offer(token_id: str, req: MakeOfferRequest, user=Depends(get_current_user)):
    token = tokens_col.find_one({"token_id": token_id}, {"_id": 0})
    if not token:
        raise HTTPException(status_code=404, detail="Token not found")
    if token["owner_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot make offer on your own token")

    offer_id = str(uuid.uuid4())
    offers_col.insert_one({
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

    offerer = users_col.find_one({"user_id": user["user_id"]}, {"_id": 0, "name": 1})
    owner = users_col.find_one({"user_id": token["owner_id"]}, {"_id": 0, "name": 1})
    activities_col.insert_one({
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
def get_received_offers(user=Depends(get_current_user)):
    offers = list(offers_col.find({"owner_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1))
    for o in offers:
        off = users_col.find_one({"user_id": o["offerer_id"]}, {"_id": 0, "name": 1})
        token = tokens_col.find_one({"token_id": o["token_id"]}, {"_id": 0})
        proof = proofs_col.find_one({"proof_id": token.get("proof_id")}, {"_id": 0, "title": 1}) if token else None
        o["offerer_name"] = off["name"] if off else "Unknown"
        o["token_title"] = proof["title"] if proof else "Carbon Credit"
    return {"offers": offers}

@app.put("/api/offers/{offer_id}/action")
def offer_action(offer_id: str, req: OfferActionRequest, user=Depends(get_current_user)):
    offer = offers_col.find_one({"offer_id": offer_id, "owner_id": user["user_id"]}, {"_id": 0})
    if not offer:
        raise HTTPException(status_code=404, detail="Offer not found")
    if offer["status"] != "pending":
        raise HTTPException(status_code=400, detail="Offer already processed")

    if req.action == "accept":
        token = tokens_col.find_one({"token_id": offer["token_id"]}, {"_id": 0})
        if not token or token["available_quantity"] <= 0:
            raise HTTPException(status_code=400, detail="No available quantity to transfer")

        transfer_qty = min(token["available_quantity"], 1.0)
        blockchain_hash = generate_blockchain_hash()

        existing = tokens_col.find_one({"proof_id": token["proof_id"], "owner_id": offer["offerer_id"]}, {"_id": 0})
        if existing:
            tokens_col.update_one({"token_id": existing["token_id"]}, {"$inc": {"quantity": transfer_qty, "available_quantity": transfer_qty}})
        else:
            tokens_col.insert_one({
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

        tokens_col.update_one({"token_id": offer["token_id"]}, {"$inc": {"available_quantity": -transfer_qty, "quantity": -transfer_qty}})
        users_col.update_one({"user_id": offer["offerer_id"]}, {"$inc": {"total_credits": transfer_qty}})
        users_col.update_one({"user_id": user["user_id"]}, {"$inc": {"total_credits": -transfer_qty}})

        transactions_col.insert_one({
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

        offerer = users_col.find_one({"user_id": offer["offerer_id"]}, {"_id": 0, "name": 1})
        activities_col.insert_one({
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

    offers_col.update_one({"offer_id": offer_id}, {"$set": {"status": "accepted" if req.action == "accept" else "rejected"}})
    return {"message": f"Offer {req.action}ed"}

# ============ FAVORITES ============

@app.post("/api/tokens/{token_id}/favorite")
def toggle_favorite(token_id: str, user=Depends(get_current_user)):
    existing = favorites_col.find_one({"user_id": user["user_id"], "token_id": token_id})
    if existing:
        favorites_col.delete_one({"user_id": user["user_id"], "token_id": token_id})
        tokens_col.update_one({"token_id": token_id}, {"$inc": {"favorites_count": -1}})
        return {"favorited": False}
    else:
        favorites_col.insert_one({"user_id": user["user_id"], "token_id": token_id, "created_at": datetime.now(timezone.utc).isoformat()})
        tokens_col.update_one({"token_id": token_id}, {"$inc": {"favorites_count": 1}})
        return {"favorited": True}

@app.get("/api/favorites")
def get_favorites(user=Depends(get_current_user)):
    favs = list(favorites_col.find({"user_id": user["user_id"]}, {"_id": 0}))
    token_ids = [f["token_id"] for f in favs]
    tokens = list(tokens_col.find({"token_id": {"$in": token_ids}}, {"_id": 0}))
    for t in tokens:
        proof = proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        owner = users_col.find_one({"user_id": t["owner_id"]}, {"_id": 0, "name": 1})
        listing = listings_col.find_one({"token_id": t["token_id"], "status": "active"}, {"_id": 0})
        t["proof_title"] = proof.get("title", "") if proof else ""
        t["proof_type"] = proof.get("proof_type", "") if proof else ""
        t["location"] = proof.get("location", "") if proof else ""
        t["owner_name"] = owner.get("name", "Unknown") if owner else "Unknown"
        t["current_price"] = listing["price_per_unit"] if listing else None
        t["is_listed"] = listing is not None
    return {"tokens": tokens}

# ============ ACTIVITY FEED ============

@app.get("/api/activity")
def get_activity():
    activities = list(activities_col.find({}, {"_id": 0}).sort("created_at", -1).limit(50))
    return {"activities": activities}

# ============ USER PROFILE (Public) ============

@app.get("/api/users/{user_id}/profile")
def get_user_profile(user_id: str):
    u = users_col.find_one({"user_id": user_id}, {"_id": 0, "password": 0})
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    tokens = list(tokens_col.find({"owner_id": user_id}, {"_id": 0}))
    for t in tokens:
        proof = proofs_col.find_one({"proof_id": t.get("proof_id")}, {"_id": 0, "title": 1, "proof_type": 1, "location": 1})
        listing = listings_col.find_one({"token_id": t["token_id"], "status": "active"}, {"_id": 0})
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

    proofs_count = proofs_col.count_documents({"user_id": user_id, "status": "approved"})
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
        "market_price": get_market_price(),
    }

# ============ COLLECTIONS ============

@app.get("/api/collections")
def get_collections():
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
    collections = list(tokens_col.aggregate(pipeline))
    result = []
    for c in collections:
        if c["_id"]:
            floor_token = tokens_col.find_one({"collection": c["_id"], "status": "active"}, {"_id": 0, "token_id": 1})
            floor_listing = None
            if floor_token:
                floor_listing = listings_col.find_one(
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
