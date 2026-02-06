import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import nacl from 'tweetnacl';
import { PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:5173'];
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    }
}));

app.use(express.json());

// Rate limiting to prevent DoS attacks
const limiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
    message: { error: 'Too many requests from this IP, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use('/verify', limiter);

// Signature expiry time (prevents replay attacks)
const SIGNATURE_EXPIRY_SECONDS = parseInt(process.env.SIGNATURE_EXPIRY_SECONDS || '300'); // 5 minutes

// In-memory nonce tracking (prevents replay attacks)
// In production, use Redis or database
const usedNonces = new Map<string, number>();
const MAX_NONCE_AGE = 600000; // 10 minutes

// Clean up old nonces every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [nonce, timestamp] of usedNonces.entries()) {
        if (now - timestamp > MAX_NONCE_AGE) {
            usedNonces.delete(nonce);
        }
    }
}, 300000);

// Suspicious activity tracking (simple in-memory, use database in production)
const suspiciousActivity = new Map<string, { count: number, lastAttempt: number }>();

const trackSuspiciousActivity = (identifier: string) => {
    const activity = suspiciousActivity.get(identifier) || { count: 0, lastAttempt: 0 };
    activity.count++;
    activity.lastAttempt = Date.now();
    suspiciousActivity.set(identifier, activity);

    if (activity.count > 5) {
        console.warn(`[SECURITY ALERT] Suspicious activity from ${identifier}: ${activity.count} failed attempts`);
    }
};

// Mock database or FairScale API response
const getFairScore = (wallet: string) => {
    // In production, this would call the real FairScale API:
    // const response = await fetch(`${process.env.FAIRSCALE_API_URL}/reputation/${wallet}`, {
    //     headers: { 'Authorization': `Bearer ${process.env.FAIRSCALE_API_KEY}` }
    // });
    // return response.json();

    // Deterministic mock based on wallet address chars to simulate different tiers
    const lastChar = wallet.slice(-1);
    if (/[0-3]/.test(lastChar)) return { score: 300, tier: 'Bronze' };
    if (/[4-7]/.test(lastChar)) return { score: 600, tier: 'Silver' };
    return { score: 900, tier: 'Gold' };
};

app.post('/verify', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    try {
        const { wallet, message, signature, timestamp, nonce } = req.body;

        // 1. VALIDATION: Check required fields
        if (!wallet || !message || !signature || !timestamp || !nonce) {
            console.warn(`[SECURITY] Missing required fields from IP: ${clientIp}`);
            return res.status(400).json({
                error: "Missing required fields",
                required: ['wallet', 'message', 'signature', 'timestamp', 'nonce']
            });
        }

        // 2. NONCE VALIDATION: Prevent replay attacks
        if (usedNonces.has(nonce)) {
            console.warn(`[SECURITY] Replay attack detected! Nonce reused: ${nonce}, Wallet: ${wallet}, IP: ${clientIp}`);
            trackSuspiciousActivity(wallet);
            trackSuspiciousActivity(clientIp);
            return res.status(401).json({ error: "Nonce already used. Possible replay attack." });
        }

        // 3. REPLAY PROTECTION: Verify timestamp is recent
        const now = Date.now();
        const messageAge = (now - timestamp) / 1000; // Convert to seconds

        if (messageAge > SIGNATURE_EXPIRY_SECONDS) {
            console.warn(`[SECURITY] Expired signature. Age: ${messageAge}s, Wallet: ${wallet}, IP: ${clientIp}`);
            trackSuspiciousActivity(wallet);
            return res.status(401).json({
                error: "Signature expired. Please sign a new message.",
                maxAge: SIGNATURE_EXPIRY_SECONDS
            });
        }

        if (timestamp > now + 60000) { // Allow 1 minute clock skew
            console.warn(`[SECURITY] Future timestamp detected. Wallet: ${wallet}, IP: ${clientIp}`);
            trackSuspiciousActivity(wallet);
            return res.status(401).json({ error: "Invalid timestamp" });
        }

        // 4. SIGNATURE VERIFICATION
        // The message should include timestamp and nonce to prevent replay attacks
        const expectedMessage = `${message}\nTimestamp: ${timestamp}\nNonce: ${nonce}`;
        const encodedMessage = new TextEncoder().encode(expectedMessage);

        const signatureBytes = bs58.decode(signature);
        const publicKeyBytes = new PublicKey(wallet).toBytes();

        const verified = nacl.sign.detached.verify(
            encodedMessage,
            signatureBytes,
            publicKeyBytes
        );

        if (!verified) {
            console.warn(`[SECURITY] Invalid signature from Wallet: ${wallet}, IP: ${clientIp}`);
            trackSuspiciousActivity(wallet);
            trackSuspiciousActivity(clientIp);
            return res.status(401).json({ error: "Invalid signature" });
        }

        // 5. MARK NONCE AS USED
        usedNonces.set(nonce, now);

        // 6. FETCH REPUTATION (Mock or Real FairScale API)
        const reputation = getFairScore(wallet);

        console.log(`[SUCCESS] Verified wallet: ${wallet} | Score: ${reputation.score} | Tier: ${reputation.tier} | IP: ${clientIp}`);

        // 7. RETURN VERIFIED DATA WITH SESSION INFO
        const sessionToken = crypto.randomBytes(32).toString('hex');

        res.json({
            success: true,
            wallet,
            ...reputation,
            timestamp: now,
            expiresAt: now + (SIGNATURE_EXPIRY_SECONDS * 1000),
            sessionToken, // Can be used for subsequent authenticated requests
            securityInfo: {
                nonceUsed: nonce,
                verifiedAt: now,
                ipAddress: clientIp
            }
        });

    } catch (error: any) {
        console.error(`[ERROR] Verification error from IP ${clientIp}:`, error.message);
        res.status(500).json({
            error: "Internal server error",
            message: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: Date.now(),
        version: '0.2.0',
        security: {
            activeNonces: usedNonces.size,
            suspiciousIPs: suspiciousActivity.size
        }
    });
});

// Security metrics endpoint (for monitoring)
app.get('/security/metrics', (req, res) => {
    const suspiciousIPs = Array.from(suspiciousActivity.entries())
        .filter(([_, data]) => data.count > 3)
        .map(([ip, data]) => ({ ip, attempts: data.count, lastAttempt: data.lastAttempt }));

    res.json({
        activeNonces: usedNonces.size,
        suspiciousActivity: suspiciousIPs.length,
        topOffenders: suspiciousIPs.slice(0, 10)
    });
});

app.listen(PORT, () => {
    console.log(`ScalePass Proxy Server v0.2.0 running on http://localhost:${PORT}`);
    console.log(`Rate limit: ${process.env.RATE_LIMIT_MAX_REQUESTS || 100} requests per ${(parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000') / 60000)} minutes`);
    console.log(`Signature expiry: ${SIGNATURE_EXPIRY_SECONDS} seconds`);
    console.log(`Nonce tracking: Active (max age: ${MAX_NONCE_AGE / 1000}s)`);
    console.log(`Security monitoring: Enabled`);
});
