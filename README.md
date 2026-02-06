# ScalePass: Reputation-Gated Solana Gateway

ScalePass is a secure, reputation-based access control layer built on Solana. It leverages **FairScale** reputation scores to gate access to on-chain rewards and features.

## Architecture

- **Frontend**: React + Vite + Framer Motion (Glassmorphism UI)
- **Backend Proxy**: Express + TweetNaCl (Signature Verification)
- **Smart Contract**: Anchor (Rust)

## Prerequisites

- Node.js & pnpm
- Rust & Anchor CLI
- Solana Tool Suite

## Setup Instructions

1.  **Install Dependencies**
    ```bash
    pnpm install
    cd server && pnpm install && cd ..
    ```

2.  **Start the Backend Proxy**
    ```bash
    cd server
    pnpm dev
    ```
    *Server runs on http://localhost:3001*

3.  **Start the Frontend**
    ```bash
    pnpm dev
    ```
    *App runs on http://localhost:5173*

4.  **Build Anchor Program** of
    ```bash
    anchor build
    ```

5.  **Run Tests**
    ```bash
    anchor test
    ```

## Features

- **Dynamic Onboarding**: Visualizes Bronze/Silver/Gold tiers.
- **Secure Verification**: Requires wallet signature to prove ownership before fetching reputation.
- **On-Chain Gating**: Anchor program enforces strict tier checks for reward claiming.

## Security Architecture

### Authority Management
ScalePass uses a **ProgramAuthority PDA** to whitelist the authorized backend signer:

```
PDA: seeds = [b"program-authority"]
Stores: backend_signer (Pubkey)
```

**Why this matters**: Prevents anyone from arbitrarily updating user reputation scores. Only the registered backend signer (controlled by the project team) can call `update_reputation_tier`.

### Backend Proxy Protection
The Express server acts as a **secure bridge** to the FairScale API:

1. **Client** → Signs message with wallet
2. **Backend** → Verifies signature using `tweetnacl`
3. **Backend** → Fetches reputation from FairScale (API key never exposed)
4. **Backend** → Returns verified data to client
5. **Client** → Displays tier in UI

**Key Security Features**:
- API keys stored in server-side `.env` (never in client code)
- Signature verification prevents wallet impersonation
- All reputation updates go through authorized backend signer

### On-Chain Safeguards
- **Overflow Protection**: Reputation scores capped at 1,000,000
- **Tier Validation**: Score ranges enforced (Bronze: 0-499, Silver: 500-799, Gold: 800+)
- **CEI Pattern**: Checks-Effects-Interactions ordering prevents reentrancy
- **Event Logging**: All state changes emit events for audit trails

For detailed security analysis, see [SECURITY.md](./SECURITY.md).

## Audit Readiness
See [audit-readiness-report.md](./audit-readiness-report.md) for a detailed security breakdown.
