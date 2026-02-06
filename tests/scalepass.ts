import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Scalepass } from "../target/types/scalepass";
import { assert } from "chai";

describe("scalepass", () => {
    // Configure the client to use the local cluster.
    anchor.setProvider(anchor.AnchorProvider.env());

    const program = anchor.workspace.Scalepass as any;
    const provider = anchor.getProvider();

    // Test accounts
    const userWrapper = anchor.web3.Keypair.generate();
    const backendSigner = anchor.web3.Keypair.generate(); // Simulates the trusted backend

    // PDA for User Profile
    const [userProfilePda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from("user-profile"), userWrapper.publicKey.toBuffer()],
        program.programId
    );

    const [programAuthorityPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from("program-authority")],
        program.programId
    );

    it("Is initialized!", async () => {
        // Add your test here.
        await program.methods
            .initializeUser()
            .accounts({
                userProfile: userProfilePda,
                signer: userWrapper.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([userWrapper])
            .rpc();

        const account = await program.account.userProfile.fetch(userProfilePda);
        assert.equal(account.owner.toBase58(), userWrapper.publicKey.toBase58());
        assert.equal(account.reputationScore.toNumber(), 0);
    });

    it("Connects to Backend Proxy (Simulation)", async () => {
        // This test simulates the backend verification flow
        // 1. User signs message
        // 2. Backend verifies and updates on-chain (simulated here by calling update_reputation directly with backend signer)

        // In production, the backend would keypair would be the 'authority' in the context
        await program.methods
            .updateReputationTier(new anchor.BN(900), { gold: {} }) // 900 score, Gold tier
            .accounts({
                userProfile: userProfilePda,
                programAuthority: programAuthorityPda,
                authority: backendSigner.publicKey, // This must sign
            })
            .signers([backendSigner])
            .rpc();

        const account = await program.account.userProfile.fetch(userProfilePda);
        assert.ok(account.tier.gold);
        assert.equal(account.reputationScore.toNumber(), 900);
    });

    it("Allows Gold Tier to Claim Reward", async () => {
        try {
            await program.methods
                .claimGatedReward()
                .accounts({
                    userProfile: userProfilePda,
                    signer: userWrapper.publicKey,
                    owner: userWrapper.publicKey,
                })
                .signers([userWrapper])
                .rpc();

            console.log("Reward claimed successfully");
        } catch (err) {
            assert.fail("Should not fail for Gold tier user");
        }
    });

    it("ATTACKER PATH: Low reputation user cannot claim reward", async () => {
        // 1. Create attacker
        const attacker = anchor.web3.Keypair.generate();
        const [attackerPda] = anchor.web3.PublicKey.findProgramAddressSync(
            [Buffer.from("user-profile"), attacker.publicKey.toBuffer()],
            program.programId
        );

        // 2. Init
        await program.methods
            .initializeUser()
            .accounts({
                userProfile: attackerPda,
                signer: attacker.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([attacker])
            .rpc();

        // 3. Try access without update (Default Bronze)
        try {
            await program.methods
                .claimGatedReward()
                .accounts({
                    userProfile: attackerPda,
                    signer: attacker.publicKey,
                    owner: attacker.publicKey,
                })
                .signers([attacker])
                .rpc();

            assert.fail("Should have failed due to insufficient reputation");
        } catch (err: any) {
            // Expected error
            assert.include(err.message, "InsufficientReputation");
        }
    });
});
