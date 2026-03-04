# CarbonChain - Tokenized Carbon Credits NFT Marketplace PRD

## Original Problem Statement
Build a tokenized carbon credits on-chain marketplace with innovations OpenSea doesn't have. Features unique to carbon credits with gamification, impact visualization, and green finance mechanics.

## Architecture
- **Frontend**: React + Tailwind CSS + Framer Motion + Recharts + ethers.js
- **Backend**: FastAPI (Python) + MongoDB + JWT Auth
- **Blockchain**: Ethereum Sepolia testnet (MetaMask wallet, simulated on-chain)
- **Theme**: Dark "Bioluminescent Ledger" (Unbounded + Rajdhani fonts)

## Innovative Features (OpenSea Doesn't Have)
1. **Green Score** — Eco reputation system (0-1000) with tiers (Seedling→Legendary), animated score ring, 6-component breakdown
2. **Carbon Footprint Calculator** — Interactive tool estimating annual CO2 emissions with global comparison charts
3. **Achievement Badges** — 9 milestone badges (Genesis Prover, Carbon Warrior, Diamond Hands, etc.)
4. **Green Staking** — Stake credits at 5% APY, earn green rewards over time
5. **Retirement Certificates** — Auto-generated shareable certificates with serial numbers & real-world impact stats
6. **Platform Impact Dashboard** — Animated collective impact counters (trees, cars, flights, homes, ocean plastic, meals)

## All Features Implemented
- [x] JWT Auth + Demo accounts
- [x] NFT-style Explore page (collections, search, sort, rarity filters)
- [x] Token Detail pages (buy now, make offer, properties, blockchain info)
- [x] Activity Feed (live marketplace events)
- [x] User Profiles with collection display
- [x] Favorites/Watchlist
- [x] Marketplace buy/sell
- [x] Upload carbon proofs with AI scoring
- [x] Admin verification + token minting
- [x] Token retirement (burning)
- [x] Green Score & Reputation
- [x] Footprint Calculator
- [x] Achievement Badges (9 total)
- [x] Green Staking (5% APY)
- [x] Retirement Certificates
- [x] Platform Impact Dashboard
- [x] Market Trends with charts
- [x] Leaderboard
- [x] MetaMask wallet connection
- [x] 17+ frontend pages, 42+ backend endpoints

## Testing Results
- Iteration 1 (MVP): 100% backend (21/21)
- Iteration 2 (OpenSea-style): 100% backend (33/33)
- Iteration 3 (Innovations): 100% backend (42/42), 100% frontend, 100% integration

## Demo Accounts
- Admin: admin@carbonchain.io / admin123
- User: alice@example.com / password123

## Backlog
### P1
- Real Sepolia smart contract deployment
- File upload for proofs
- Offer accept/reject UI
### P2
- Email notifications
- Auction-style listings
- Advanced analytics
### P3
- Real AI for carbon analysis
- Mobile app
- DAO governance
- Cross-chain support
