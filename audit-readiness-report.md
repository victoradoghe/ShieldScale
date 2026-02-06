# ScalePass Audit Readiness Report

**Date:** 2026-01-27
**Auditor Target:** Solana Audit Subsidy Program
**Architecture:** Anchor (Rust) + Node.js Proxy + React

## 1. Security Architecture Overview
ScalePass implements a **Checks-Effects-Interactions** model to ensure secure reputation gating. The system relies on a valid signature flow between the Frontend, the Backend Proxy, and the On-Chain Program.

### key Components
1.  **On-Chain Anchor Program**: Stores user state (`UserProfile`) and enforces gating logic (`claim_gated_reward`).
2.  **Backend Proxy**: Acts as a trusted oracle. It verifies off-chain signatures (`tweetnacl`) and queries the FairScale API.
3.  **Frontend**: Standard React/Vite app managing wallet connection and signing.

## 2. On-Chain Security Measures

### Account Validation
- **Signer Checks**: All sensitive instructions (`initialize_user`, `update_reputation_tier`) enforce `Signer` checks.
- **PDA Seeds**: User profiles are deterministically derived using `[b"user-profile", owner_pubkey]`. This prevents account spoofing.
- **Ownership**: The `claim_gated_reward` instruction explicitly checks `has_one = owner` to ensure the caller owns the profile.

### Logic Hardening
- **Reputation Thresholds**: The `claim_gated_reward` instruction uses `require!` to enforce strict tier comparison (`user_profile.tier == ReputationTier::Gold`).
- **Authorization**: The `update_reputation_tier` instruction requires a signature from a specific `authority` key (the Backend Proxy), preventing users from self-upgrading their tier.

## 3. Backend Proxy Security
- **Signature Verification**: The `/verify` endpoint uses `nacl.sign.detached.verify` to strictly ensure the request originated from the claimed wallet owner.
- **Environment Security**: API keys for FairScale are stored in server-side `.env` files, never exposed to the client.

## 4. Test Coverage
- **Happy Path**: Verified that a user can initialize, receive a Gold tier update from the authority, and claim a reward.
- **Attacker Path**: Verified that a fresh user (Bronze) receives an `InsufficientReputation` error when attempting to call `claim_gated_reward`.

## 5. Potential Vectors & Mitigations
| Vector | Risk | Mitigation |
| :--- | :--- | :--- |
| **Replay Attacks** | Medium | Backend should implement a nonce or timestamp check in the signed message (Not fully implemented in MVP, noted for v2). |
| **Authority Key Leak** | Critical | The Backend Proxy signer key is a single point of failure. Recommendation: Use a multisig or rotate keys periodically. |
| **Sybil Attacks** | Low | Mitigated by FairScale's reputation logic (off-chain), which is the source of truth for the score. |

## 6. Deployment Instructions
Refer to `README.md` for build and test commands.
