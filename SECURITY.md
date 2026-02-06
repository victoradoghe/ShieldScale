# Security Policy

## Overview
ScalePass is a reputation-gated access control system built on Solana. This document outlines the security architecture, threat model, and implemented safeguards.

## Security Architecture

### 1. Trust Model
- **On-Chain Program**: Trustless, immutable logic enforcing reputation gates
- **Backend Proxy**: Trusted oracle for FairScale API integration
- **Frontend**: Untrusted client, all critical validation happens on-chain

### 2. Key Security Measures

#### A. Authority Management
**Problem**: Preventing unauthorized reputation updates  
**Solution**: ProgramAuthority PDA pattern
- Single source of truth for authorized backend signer
- Stored in a PDA at `seeds = [b"program-authority"]`
- Only the program deployer can initialize/update
- All `update_reputation_tier` calls validate against this authority

```rust
require!(
    ctx.accounts.authority.key() == program_authority.backend_signer,
    ScalePassError::UnauthorizedBackendSigner
);
```

#### B. Overflow Protection
**Problem**: Integer overflow in reputation scores  
**Solution**: Bounded arithmetic with validation
- Maximum score: `MAX_REPUTATION_SCORE = 1,000,000`
- Explicit bounds checking before state updates
- Tier-score consistency validation

```rust
require!(
    new_score <= MAX_REPUTATION_SCORE,
    ScalePassError::ReputationScoreOverflow
);
```

#### C. Checks-Effects-Interactions (CEI) Pattern
**Problem**: Reentrancy attacks via cross-program invocations  
**Solution**: Strict CEI ordering in all instructions

1. **CHECKS**: Validate all inputs and authority
2. **EFFECTS**: Update state variables
3. **INTERACTIONS**: External calls (CPI) only after state is finalized

Example from `update_reputation_tier`:
```rust
// 1. CHECKS
require!(ctx.accounts.authority.key() == program_authority.backend_signer, ...);
require!(new_score <= MAX_REPUTATION_SCORE, ...);

// 2. EFFECTS
user_profile.reputation_score = new_score;
user_profile.tier = new_tier;

// 3. INTERACTIONS (if any CPIs were needed)
```

#### D. PDA Validation
**Problem**: Account substitution attacks  
**Solution**: Anchor's automatic PDA derivation validation
- All PDAs use deterministic seeds
- Seeds defined as constants to prevent typos
- Anchor validates derivation on every instruction

```rust
pub const USER_PROFILE_SEED: &[u8] = b"user-profile";
pub const PROGRAM_AUTHORITY_SEED: &[u8] = b"program-authority";
```

#### E. Account Ownership Validation
**Problem**: Users accessing other users' profiles  
**Solution**: `has_one` constraints and explicit checks

```rust
#[account(
    has_one = owner @ ScalePassError::Unauthorized
)]
pub user_profile: Account<'info, UserProfile>,
```

### 3. Backend Proxy Security

#### Signature Verification
The backend proxy prevents impersonation attacks by verifying wallet signatures:

```typescript
const verified = nacl.sign.detached.verify(
    encodedMessage,
    signatureBytes,
    publicKeyBytes
);
```

**Protection Against**:
- Wallet impersonation
- Unauthorized reputation requests
- Man-in-the-middle attacks (when used with HTTPS)

#### API Key Protection
- FairScale API keys stored in server-side `.env` (never exposed to client)
- Backend acts as secure bridge between frontend and FairScale
- Rate limiting prevents abuse (TODO: implement express-rate-limit)

### 4. Event Logging
All state-changing operations emit structured events for off-chain monitoring:
- `AuthorityInitialized` / `AuthorityUpdated`
- `UserInitialized`
- `ReputationUpdated`
- `RewardClaimed`
- `UserProfileClosed`

**Use Cases**:
- Audit trail for security reviews
- Off-chain indexing for analytics
- Anomaly detection

## Threat Model

### In-Scope Threats
| Threat | Mitigation | Status |
|--------|-----------|--------|
| Unauthorized reputation updates | ProgramAuthority PDA validation | ✅ Implemented |
| Integer overflow in scores | MAX_REPUTATION_SCORE bounds | ✅ Implemented |
| Reentrancy attacks | CEI pattern | ✅ Implemented |
| PDA seed manipulation | Constant seeds + Anchor validation | ✅ Implemented |
| Account substitution | has_one constraints | ✅ Implemented |
| Wallet impersonation | Backend signature verification | ✅ Implemented |
| Tier bypass (Bronze→Gold) | Tier-score consistency checks | ✅ Implemented |
| **Replay attacks (timestamp)** | **5-minute expiry window** | ✅ **Implemented** |
| **Replay attacks (nonce)** | **UUID nonce tracking** | ✅ **Implemented** |
| **Brute force attempts** | **Suspicious activity monitoring** | ✅ **Implemented** |
| **DoS attacks** | **Rate limiting (100 req/15min)** | ✅ **Implemented** |

### Out-of-Scope (Known Limitations)
| Limitation | Impact | Mitigation Plan |
|------------|--------|-----------------|
| Backend signer key compromise | Critical - attacker can update any reputation | Use hardware wallet or multisig for backend signer |
| Nonce storage in memory | Medium - nonces lost on server restart | Migrate to Redis in production |
| FairScale API downtime | Medium - reputation updates fail | Add caching layer (TODO) |
| IP-based tracking limitations | Low - VPN/proxy can bypass | Combine with wallet-based tracking (implemented) |

## Advanced Security Features (v0.2.0)

### Nonce-Based Replay Protection
**Layer 1**: Timestamp validation (5-minute window)  
**Layer 2**: UUID nonce tracking (prevents reuse within window)  
**Layer 3**: Automatic cleanup (10-minute nonce retention)

```typescript
// Frontend generates unique nonce
const nonce = crypto.randomUUID();

// Backend validates and tracks
if (usedNonces.has(nonce)) {
    return res.status(401).json({ error: "Nonce already used" });
}
usedNonces.set(nonce, Date.now());
```

### Suspicious Activity Monitoring
Tracks failed attempts by wallet address and IP:
- Invalid signatures
- Expired timestamps
- Nonce reuse
- Future timestamps

**Alert threshold**: 5+ failures trigger security log

### Session Management
Successful verifications return:
```json
{
  "sessionToken": "hex-encoded-random-bytes",
  "securityInfo": {
    "nonceUsed": "uuid",
    "verifiedAt": 1706364000000,
    "ipAddress": "192.168.1.1"
  }
}
```

### Security Metrics Endpoint
`GET /security/metrics` provides real-time monitoring:
- Active nonce count
- Suspicious activity count
- Top offenders (IP + attempt count)


## Audit Checklist

For auditors reviewing this codebase, please verify:

- [ ] All `Signer<'info>` accounts are properly validated
- [ ] No use of `UncheckedAccount` without explicit safety comments
- [ ] All PDAs use constant seeds and are validated
- [ ] All arithmetic operations are checked or bounded
- [ ] CEI pattern is followed in all instructions
- [ ] Error codes are descriptive and cover all failure cases
- [ ] Events are emitted for all state changes
- [ ] No potential for reentrancy via CPI
- [ ] Backend proxy validates signatures correctly
- [ ] No hardcoded secrets or API keys in client code

## Responsible Disclosure

If you discover a security vulnerability, please email: **security@scalepass.example** (TODO: set up actual security contact)

**Please do NOT**:
- Open a public GitHub issue
- Exploit the vulnerability
- Share details publicly before a fix is deployed

## Version History
- **v0.2.0** (2026-01-27): Security hardening for Audit Subsidy Cohort V
  - Added ProgramAuthority PDA
  - Implemented overflow protection
  - Added comprehensive events
  - Refactored to strict CEI pattern
- **v0.1.0** (2026-01-27): Initial prototype
