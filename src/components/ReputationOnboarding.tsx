import { useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, Zap, CheckCircle, ChevronRight, RefreshCw, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import bs58 from 'bs58';

type Tier = 'Bronze' | 'Silver' | 'Gold';

interface ReputationData {
    score: number;
    tier: Tier;
    lastUpdated: number;
}

export const ReputationOnboarding = () => {
    const { publicKey, signMessage } = useWallet();
    const [loading, setLoading] = useState(false);
    const [reputation, setReputation] = useState<ReputationData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handleVerifyReputation = async () => {
        if (!publicKey || !signMessage) return;
        setLoading(true);
        setError(null);

        try {
            const timestamp = Date.now();
            const nonce = crypto.randomUUID(); // Generate unique nonce
            const message = "Verify ScalePass Ownership";
            const fullMessage = `${message}\nTimestamp: ${timestamp}\nNonce: ${nonce}`;
            const encodedMessage = new TextEncoder().encode(fullMessage);
            const signature = await signMessage(encodedMessage);
            
            // Fix: handle potential default export issue with bs58 in Vite
            // @ts-ignore
            const encoder = bs58.encode ? bs58 : bs58.default;
            const signatureBase58 = encoder.encode(signature);
            
            console.log("Encoded signature:", signatureBase58);

            // Call Backend Proxy
            const response = await fetch('http://localhost:3001/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    wallet: publicKey.toString(),
                    message: message,
                    signature: signatureBase58,
                    timestamp: timestamp,
                    nonce: nonce
                })
            });

            const data = await response.json();

            if (!response.ok) throw new Error(data.error || "Verification failed");

            setReputation({
                score: data.score,
                tier: data.tier,
                lastUpdated: data.timestamp
            });

        } catch (err: any) {
            console.error(err);
            setError(err.message || "Failed to verify reputation");
        } finally {
            setLoading(false);
        }
    };

    const tierConfig = {
        Bronze: {
            color: "from-orange-700 to-orange-500",
            icon: Shield,
            access: ["Basic Dashboard", "Community Read-Only"],
            locked: ["Minting Access", "Alpha Feed", "0% Fees"]
        },
        Silver: {
            color: "from-gray-400 to-gray-200",
            icon: Zap,
            access: ["Basic Dashboard", "Community Access", "Minting Access"],
            locked: ["Alpha Feed", "0% Fees"]
        },
        Gold: {
            color: "from-yellow-500 to-yellow-300",
            icon: CheckCircle,
            access: ["Full VIP Access", "Alpha Feed", "0% Fees", "Priority Support"],
            locked: []
        }
    };

    const currentTier = reputation?.tier || 'Bronze';
    const TierIcon = tierConfig[currentTier].icon;

    if (!publicKey) {
        return (
            <div className="flex flex-col items-center justify-center p-8 space-y-6 text-center rounded-2xl bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl max-w-md w-full mx-auto mt-20">
                <div className="p-4 bg-blue-500/10 rounded-full animate-pulse">
                    <Shield className="w-12 h-12 text-blue-400" />
                </div>
                <div>
                    <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
                        Connect to ScalePass
                    </h2>
                    <p className="text-gray-400 mt-2">Link your Solana wallet to verify your on-chain reputation.</p>
                </div>
                <div className="relative">
                    <WalletMultiButton className="!bg-[#512da8] hover:!bg-[#4527a0] transition-all !rounded-xl !h-12 !px-8" />
                </div>
            </div>
        );
    }

    return (
        <div className="w-full max-w-4xl mx-auto p-4 md:p-8">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-8"
            >
                {/* Status Card */}
                <div className="relative overflow-hidden rounded-3xl bg-black/40 backdrop-blur-xl border border-white/10 p-8 shadow-2xl">
                    <div className={cn("absolute inset-0 opacity-10 bg-gradient-to-br", tierConfig[currentTier].color)} />

                    <div className="relative z-10 flex flex-col h-full justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-8">
                                <span className="text-sm font-medium text-gray-400 uppercase tracking-wider">Current Status</span>
                                <div className={cn("px-3 py-1 rounded-full text-xs font-bold bg-white/10 border border-white/20",
                                    currentTier === 'Gold' ? 'text-yellow-400' : 'text-gray-300')}>
                                    {reputation ? "VERIFIED" : "UNVERIFIED"}
                                </div>
                            </div>

                            <div className="flex items-center space-x-4 mb-6">
                                <div className={cn("p-4 rounded-2xl bg-gradient-to-br shadow-lg", tierConfig[currentTier].color)}>
                                    <TierIcon className="w-8 h-8 text-black/70" />
                                </div>
                                <div>
                                    <h1 className="text-4xl font-black text-white">{currentTier.toUpperCase()}</h1>
                                    <p className="text-gray-400 text-sm">Tier Level</p>
                                </div>
                            </div>

                            {reputation && (
                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-gray-400">Reputation Score</span>
                                        <span className="font-mono text-white">{reputation.score} PTS</span>
                                    </div>
                                    <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${(reputation.score / 1000) * 100}%` }}
                                            transition={{ duration: 1, ease: "easeOut" }}
                                            className={cn("h-full bg-gradient-to-r", tierConfig[currentTier].color)}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="mt-8">
                            {!reputation ? (
                                <button
                                    onClick={handleVerifyReputation}
                                    disabled={loading}
                                    className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold py-4 px-6 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed group shadow-lg shadow-blue-500/20"
                                >
                                    {loading ? (
                                        <RefreshCw className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <span>Verify Reputation</span>
                                            <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                        </>
                                    )}
                                </button>
                            ) : (
                                <div className="text-center p-4 bg-white/5 rounded-xl border border-white/5">
                                    <p className="text-green-400 font-medium flex items-center justify-center gap-2">
                                        <CheckCircle className="w-4 h-4" />
                                        Identity Verified
                                    </p>
                                </div>
                            )}
                            {error && (
                                <p className="mt-4 text-red-400 text-sm bg-red-500/10 p-3 rounded-lg flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4" /> {error}
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Features Card */}
                <div className="flex flex-col gap-4">
                    <h3 className="text-xl font-bold text-white px-2">Access Privileges</h3>
                    <div className="grid gap-3 p-4 bg-white/5 border border-white/10 rounded-2xl">
                        {tierConfig[currentTier].access.map((feature) => (
                            <div key={feature} className="flex items-center p-3 bg-white/5 rounded-xl border border-white/5">
                                <div className="p-2 bg-green-500/20 rounded-lg mr-3">
                                    <CheckCircle className="w-4 h-4 text-green-400" />
                                </div>
                                <span className="text-gray-200 font-medium">{feature}</span>
                            </div>
                        ))}
                        {tierConfig[currentTier].locked.map((feature) => (
                            <div key={feature} className="flex items-center p-3 bg-black/20 rounded-xl border border-white/5 opacity-50">
                                <div className="p-2 bg-gray-500/20 rounded-lg mr-3">
                                    <Lock className="w-4 h-4 text-gray-400" />
                                </div>
                                <span className="text-gray-500 font-medium">{feature}</span>
                            </div>
                        ))}
                    </div>

                    <div className="flex-1 min-h-[100px] p-6 rounded-2xl bg-gradient-to-br from-indigo-900/40 to-purple-900/40 border border-white/10 flex items-center justify-between group cursor-pointer hover:border-white/20 transition-all">
                        <div>
                            <h4 className="font-bold text-indigo-300">Boost Your Score</h4>
                            <p className="text-indigo-400/60 text-sm">Learn how to upgrade tier</p>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center group-hover:bg-indigo-500/30 transition-colors">
                            <ChevronRight className="w-5 h-5 text-indigo-300" />
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
