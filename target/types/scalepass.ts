export type Scalepass = {
    "version": "0.2.0",
    "name": "scalepass",
    "instructions": [
        {
            "name": "initializeAuthority",
            "accounts": [
                { "name": "programAuthority", "isMut": true, "isSigner": false },
                { "name": "deployer", "isMut": true, "isSigner": true },
                { "name": "systemProgram", "isMut": false, "isSigner": false }
            ],
            "args": [
                { "name": "backendSigner", "type": "publicKey" }
            ]
        },
        {
            "name": "updateAuthority",
            "accounts": [
                { "name": "programAuthority", "isMut": true, "isSigner": false },
                { "name": "deployer", "isMut": false, "isSigner": true }
            ],
            "args": [
                { "name": "newBackendSigner", "type": "publicKey" }
            ]
        },
        {
            "name": "initializeUser",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "systemProgram", "isMut": false, "isSigner": false }
            ],
            "args": []
        },
        {
            "name": "updateReputationTier",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "programAuthority", "isMut": false, "isSigner": false },
                { "name": "authority", "isMut": false, "isSigner": true }
            ],
            "args": [
                { "name": "newScore", "type": "u64" },
                { "name": "newTier", "type": { "defined": "ReputationTier" } }
            ]
        },
        {
            "name": "claimGatedReward",
            "accounts": [
                { "name": "userProfile", "isMut": false, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "owner", "isMut": false, "isSigner": false }
            ],
            "args": []
        },
        {
            "name": "closeUserProfile",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "owner", "isMut": true, "isSigner": true }
            ],
            "args": []
        }
    ],
    "accounts": [
        {
            "name": "programAuthority",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "backendSigner", "type": "publicKey" },
                    { "name": "bump", "type": "u8" }
                ]
            }
        },
        {
            "name": "userProfile",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "owner", "type": "publicKey" },
                    { "name": "reputationScore", "type": "u64" },
                    { "name": "tier", "type": { "defined": "ReputationTier" } },
                    { "name": "lastUpdated", "type": "i64" },
                    { "name": "bump", "type": "u8" }
                ]
            }
        }
    ],
    "types": [
        {
            "name": "ReputationTier",
            "type": {
                "kind": "enum",
                "variants": [
                    { "name": "Bronze" },
                    { "name": "Silver" },
                    { "name": "Gold" }
                ]
            }
        }
    ],
    "events": [
        {
            "name": "AuthorityInitialized",
            "fields": [
                { "name": "backendSigner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "AuthorityUpdated",
            "fields": [
                { "name": "oldSigner", "type": "publicKey", "index": false },
                { "name": "newSigner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "UserInitialized",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "ReputationUpdated",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "oldScore", "type": "u64", "index": false },
                { "name": "newScore", "type": "u64", "index": false },
                { "name": "oldTier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "newTier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "RewardClaimed",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "tier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "UserProfileClosed",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        }
    ],
    "errors": [
        { "code": 6000, "name": "Unauthorized", "msg": "You are not authorized to perform this action." },
        { "code": 6001, "name": "UnauthorizedBackendSigner", "msg": "The signer is not the authorized backend signer." },
        { "code": 6002, "name": "InsufficientReputation", "msg": "Insufficient reputation tier to claim this reward." },
        { "code": 6003, "name": "ReputationScoreOverflow", "msg": "Reputation score exceeds maximum allowed value." },
        { "code": 6004, "name": "InvalidTierForScore", "msg": "The tier does not match the score range." }
    ]
};

export const IDL: Scalepass = {
    "version": "0.2.0",
    "name": "scalepass",
    "instructions": [
        {
            "name": "initializeAuthority",
            "accounts": [
                { "name": "programAuthority", "isMut": true, "isSigner": false },
                { "name": "deployer", "isMut": true, "isSigner": true },
                { "name": "systemProgram", "isMut": false, "isSigner": false }
            ],
            "args": [
                { "name": "backendSigner", "type": "publicKey" }
            ]
        },
        {
            "name": "updateAuthority",
            "accounts": [
                { "name": "programAuthority", "isMut": true, "isSigner": false },
                { "name": "deployer", "isMut": false, "isSigner": true }
            ],
            "args": [
                { "name": "newBackendSigner", "type": "publicKey" }
            ]
        },
        {
            "name": "initializeUser",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "systemProgram", "isMut": false, "isSigner": false }
            ],
            "args": []
        },
        {
            "name": "updateReputationTier",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "programAuthority", "isMut": false, "isSigner": false },
                { "name": "authority", "isMut": false, "isSigner": true }
            ],
            "args": [
                { "name": "newScore", "type": "u64" },
                { "name": "newTier", "type": { "defined": "ReputationTier" } }
            ]
        },
        {
            "name": "claimGatedReward",
            "accounts": [
                { "name": "userProfile", "isMut": false, "isSigner": false },
                { "name": "signer", "isMut": true, "isSigner": true },
                { "name": "owner", "isMut": false, "isSigner": false }
            ],
            "args": []
        },
        {
            "name": "closeUserProfile",
            "accounts": [
                { "name": "userProfile", "isMut": true, "isSigner": false },
                { "name": "owner", "isMut": true, "isSigner": true }
            ],
            "args": []
        }
    ],
    "accounts": [
        {
            "name": "programAuthority",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "backendSigner", "type": "publicKey" },
                    { "name": "bump", "type": "u8" }
                ]
            }
        },
        {
            "name": "userProfile",
            "type": {
                "kind": "struct",
                "fields": [
                    { "name": "owner", "type": "publicKey" },
                    { "name": "reputationScore", "type": "u64" },
                    { "name": "tier", "type": { "defined": "ReputationTier" } },
                    { "name": "lastUpdated", "type": "i64" },
                    { "name": "bump", "type": "u8" }
                ]
            }
        }
    ],
    "types": [
        {
            "name": "ReputationTier",
            "type": {
                "kind": "enum",
                "variants": [
                    { "name": "Bronze" },
                    { "name": "Silver" },
                    { "name": "Gold" }
                ]
            }
        }
    ],
    "events": [
        {
            "name": "AuthorityInitialized",
            "fields": [
                { "name": "backendSigner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "AuthorityUpdated",
            "fields": [
                { "name": "oldSigner", "type": "publicKey", "index": false },
                { "name": "newSigner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "UserInitialized",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "ReputationUpdated",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "oldScore", "type": "u64", "index": false },
                { "name": "newScore", "type": "u64", "index": false },
                { "name": "oldTier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "newTier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "RewardClaimed",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "tier", "type": { "defined": "ReputationTier" }, "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        },
        {
            "name": "UserProfileClosed",
            "fields": [
                { "name": "owner", "type": "publicKey", "index": false },
                { "name": "timestamp", "type": "i64", "index": false }
            ]
        }
    ],
    "errors": [
        { "code": 6000, "name": "Unauthorized", "msg": "You are not authorized to perform this action." },
        { "code": 6001, "name": "UnauthorizedBackendSigner", "msg": "The signer is not the authorized backend signer." },
        { "code": 6002, "name": "InsufficientReputation", "msg": "Insufficient reputation tier to claim this reward." },
        { "code": 6003, "name": "ReputationScoreOverflow", "msg": "Reputation score exceeds maximum allowed value." },
        { "code": 6004, "name": "InvalidTierForScore", "msg": "The tier does not match the score range." }
    ]
};
