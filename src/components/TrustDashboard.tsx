import { type FC, type PropsWithChildren, useState, useRef, useEffect } from 'react';
import { Shield, ChevronDown, LogOut, RefreshCw } from 'lucide-react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';

export const TrustDashboard: FC<PropsWithChildren> = ({ children }) => {
    const { connected, disconnect, publicKey } = useWallet();
    const { setVisible } = useWalletModal();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSwitchWallet = () => {
        setVisible(true);
        setDropdownOpen(false);
    };

    const handleDisconnect = () => {
        disconnect();
        setDropdownOpen(false);
    };

    const truncateAddress = (address: string) => {
        return `${address.slice(0, 4)}...${address.slice(-4)}`;
    };

    return (
        <div className="min-h-screen bg-[#050505] text-white selection:bg-blue-500/30">
            {/* Background Gradients */}
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-900/20 rounded-full blur-[120px]" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-purple-900/20 rounded-full blur-[120px]" />
            </div>

            {/* Navbar */}
            <nav className="relative z-50 border-b border-white/5 bg-black/20 backdrop-blur-lg">
                <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg shadow-lg shadow-blue-500/20">
                            <Shield className="w-6 h-6 text-white" />
                        </div>
                        <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                            ScalePass
                        </span>
                        <span className="text-xs px-2 py-1 bg-green-500/10 text-green-400 rounded-full border border-green-500/20">
                            v0.2.0
                        </span>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex text-sm text-gray-500 gap-6 mr-4 font-medium">
                            <span className="hover:text-white cursor-pointer transition-colors">Docs</span>
                            <span className="hover:text-white cursor-pointer transition-colors">Security</span>
                            <span className="hover:text-white cursor-pointer transition-colors">Support</span>
                        </div>

                        {/* Wallet Controls */}
                        {connected && publicKey ? (
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    onClick={() => setDropdownOpen(!dropdownOpen)}
                                    className="flex items-center gap-2 px-4 h-10 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all text-sm font-medium"
                                >
                                    <span className="text-white">{truncateAddress(publicKey.toString())}</span>
                                    <ChevronDown className={`w-4 h-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
                                </button>

                                {/* Dropdown Menu */}
                                {dropdownOpen && (
                                    <div className="absolute right-0 mt-2 w-56 bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl overflow-hidden">
                                        <button
                                            onClick={handleSwitchWallet}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors text-left"
                                        >
                                            <RefreshCw className="w-4 h-4 text-blue-400" />
                                            <span className="text-sm font-medium">Switch Wallet</span>
                                        </button>
                                        <div className="h-px bg-white/5" />
                                        <button
                                            onClick={handleDisconnect}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-red-500/10 transition-colors text-left"
                                        >
                                            <LogOut className="w-4 h-4 text-red-400" />
                                            <span className="text-sm font-medium text-red-400">Disconnect</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <button
                                onClick={() => setVisible(true)}
                                className="px-6 h-10 bg-[#512da8] hover:bg-[#4527a0] transition-all rounded-xl text-sm font-medium"
                            >
                                Connect Wallet
                            </button>
                        )}
                    </div>
                </div>
            </nav>

            <main className="relative z-10 container mx-auto pt-10 pb-20">
                {children}
            </main>
        </div>
    );
};
