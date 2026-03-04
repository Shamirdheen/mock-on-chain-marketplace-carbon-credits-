# CarbonChain - Tokenized Carbon Credits NFT Marketplace PRD

## Original Problem Statement
Build a tokenized carbon credits on-chain marketplace with smart contracts, like OpenSea NFT marketplace. Users can upload carbon proof and get certified tokens. Features: OpenSea-style explore/browse, token detail pages, make offer, activity feed, favorites, trading, retirement, dashboard, leaderboard, admin panel.

## Architecture
- **Frontend**: React + Tailwind CSS + Framer Motion + Recharts + ethers.js
- **Backend**: FastAPI (Python) + MongoDB + JWT Auth
- **Blockchain**: Ethereum Sepolia testnet (MetaMask wallet, simulated on-chain)
- **Styling**: Dark "Bioluminescent Ledger" theme (Unbounded + Rajdhani fonts)

## User Personas
1. **Carbon Producer** - Uploads proofs, earns tokenized credits
2. **Carbon Buyer** - Browses marketplace, buys carbon NFTs
3. **Eco Investor** - Trades credits for profit
4. **Admin** - Verifies proofs, monitors platform

## Core Requirements
- [x] JWT Authentication
- [x] Carbon proof upload with AI scoring
- [x] Admin verification + token minting
- [x] OpenSea-style Explore/Browse page with collections, search, filters, sort
- [x] Individual Token Detail pages (NFT-style)
- [x] Make Offer system
- [x] Favorites/Watchlist
- [x] Activity Feed (live events)
- [x] User Profile pages with collection display
- [x] Marketplace buy/sell
- [x] Token retirement (burning)
- [x] Dashboard with portfolio stats
- [x] Market Trends with charts
- [x] Leaderboard
- [x] MetaMask wallet connection
- [x] Collection grouping (Verdant Canopy, Solar Harvest, Ancient Forests, Gold Standard)
- [x] Rarity system (common, uncommon, rare, legendary)

## What's Been Implemented (Jan 2026)
### Iteration 1 - MVP
- Backend API (15+ endpoints), 9 pages, seed data, auth, marketplace, admin

### Iteration 2 - OpenSea-style Upgrade
- Explore page with NFT grid, collection filters, search, sort, rarity filter
- Token Detail page with image, properties, buy now, make offer, blockchain details, offers/activity tabs
- Activity feed with live marketplace events and type filters
- User Profile pages showing collection
- Favorites/Watchlist toggle
- Make Offer system with accept/reject
- Collections API with floor price
- NFT metadata: images, collections, rarity, views, favorites_count

### Testing
- Iteration 1: 100% backend (21/21), 100% frontend
- Iteration 2: 100% backend (33/33), 95% frontend, 100% integration

## Demo Accounts
- Admin: admin@carbonchain.io / admin123
- User: alice@example.com / password123
- User: bob@example.com / password123

## Prioritized Backlog
### P1 (High)
- Real Sepolia smart contract deployment
- File upload for proofs (currently URL-based)
- Offer accept/reject UI in My Tokens page
- Price history chart per token

### P2 (Medium)
- Email notifications
- Advanced analytics dashboard
- Transaction history CSV export
- Auction-style listings
- Bundle/batch listing

### P3 (Future)
- Real AI for carbon proof analysis
- Mobile app
- DAO governance
- Carbon credit futures
- Cross-chain support
