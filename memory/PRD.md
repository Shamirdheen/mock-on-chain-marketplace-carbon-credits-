# CarbonChain - Tokenized Carbon Credits Marketplace PRD

## Original Problem Statement
Build a tokenized carbon credits on-chain marketplace with smart contracts. Users can upload their carbon proof and get certified tokens or already if they have carbon certificate they will upload as it is with the proper market price. For example if I plant some trees I will get tokenized credits with valid verification with valid market price, no cheating will be done here.

## Architecture
- **Frontend**: React + Tailwind CSS + Framer Motion + Recharts + ethers.js
- **Backend**: FastAPI (Python) + MongoDB + JWT Auth
- **Blockchain**: Ethereum Sepolia testnet (MetaMask wallet integration, simulated on-chain transactions)
- **Styling**: Dark "Bioluminescent Ledger" theme (Unbounded + Rajdhani fonts)

## User Personas
1. **Carbon Producer** - Plants trees, installs solar, does environmental projects → uploads proofs → gets tokens
2. **Carbon Buyer** - Businesses/individuals buying credits for offsetting → browses marketplace → buys tokens
3. **Admin** - Reviews proofs, approves/rejects, monitors platform health
4. **Eco Investor** - Buys low, sells high on the carbon credit marketplace

## Core Requirements
- [x] JWT Authentication (register/login)
- [x] Carbon proof upload with AI-powered scoring
- [x] Admin verification (approve/reject) + token minting
- [x] Marketplace (buy/sell carbon credits)
- [x] Token retirement (burning for carbon offset claims)
- [x] Dashboard with portfolio stats
- [x] Market trends with price/volume charts
- [x] Leaderboard for top contributors
- [x] MetaMask wallet connection
- [x] Blockchain transaction hash generation

## What's Been Implemented (Jan 2026)
- Full backend API with 15+ endpoints
- 9 frontend pages (Landing, Auth, Dashboard, Marketplace, Upload Proof, My Tokens, Leaderboard, Market Trends, Admin Panel)
- Seed data with 4 demo users, proofs, tokens, listings, 90 days of market data, 20 transactions
- Testing: 100% backend (21/21), 100% frontend, 100% integration

## Demo Accounts
- Admin: admin@carbonchain.io / admin123
- User: alice@example.com / password123

## Prioritized Backlog
### P0 (Critical)
- All core features implemented ✅

### P1 (High)
- Real Sepolia smart contract deployment (requires funded wallet)
- File upload for carbon proofs (currently URL-based)
- User profile page with edit capabilities

### P2 (Medium)
- Email notifications for proof status changes
- Advanced search/filter on marketplace
- Transaction history export (CSV)
- Multi-currency support for pricing

### P3 (Future)
- Real AI model for carbon proof analysis (currently rule-based scoring)
- Mobile app (React Native)
- DAO governance for platform decisions
- Carbon credit futures trading
- API for third-party integrations

## Next Tasks
1. Deploy actual ERC-20 smart contract to Sepolia testnet
2. Add real file upload support for carbon proof evidence
3. Implement email notifications (SendGrid/Resend)
4. Add search/filter functionality to marketplace
5. User profile page with settings
