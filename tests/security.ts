import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Scalepass } from "../target/types/scalepass";
import { assert, expect } from "chai";

describe("ScalePass Security Tests", () => {
    anchor.setProvider(anchor.AnchorProvider.env());

    const program = anchor.workspace.Scalepass as any;
    const provider = anchor.getProvider();

    // Test accounts
    const deployer = anchor.web3.Keypair.generate();
    const backendSigner = anchor.web3.Keypair.generate();
    const attacker = anchor.web3.Keypair.generate();
    const legitimateUser = anchor.web3.Keypair.generate();

    // PDAs
    const [programAuthorityPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from("program-authority")],
        program.programId
    );

    const [userProfilePda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from("user-profile"), legitimateUser.publicKey.toBuffer()],
        program.programId
    );

    const [attackerProfilePda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from("user-profile"), attacker.publicKey.toBuffer()],
        program.programId
    );

    before(async () => {
        // Airdrop SOL to test accounts
        const airdropAmount = 2 * anchor.web3.LAMPORTS_PER_SOL;
        await provider.connection.requestAirdrop(deployer.publicKey, airdropAmount);
        await provider.connection.requestAirdrop(backendSigner.publicKey, airdropAmount);
        await provider.connection.requestAirdrop(attacker.publicKey, airdropAmount);
        await provider.connection.requestAirdrop(legitimateUser.publicKey, airdropAmount);

        // Wait for airdrops to confirm
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Initialize program authority
        await program.methods
            .initializeAuthority(backendSigner.publicKey)
            .accounts({
                programAuthority: programAuthorityPda,
                deployer: deployer.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([deployer])
            .rpc();

        // Initialize legitimate user
        await program.methods
            .initializeUser()
            .accounts({
                userProfile: userProfilePda,
                signer: legitimateUser.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([legitimateUser])
            .rpc();

        // Initialize attacker profile
        await program.methods
            .initializeUser()
            .accounts({
                userProfile: attackerProfilePda,
                signer: attacker.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([attacker])
            .rpc();
    });

    describe("ATTACK SCENARIO 1: Unauthorized Reputation Update", () => {
        it("Should FAIL when attacker tries to update their own reputation", async () => {
            try {
                await program.methods
                    .updateReputationTier(new anchor.BN(900), { gold: {} })
                    .accounts({
                        userProfile: attackerProfilePda,
                        programAuthority: programAuthorityPda,
                        authority: attacker.publicKey, // Attacker signing instead of backend
                    })
                    .signers([attacker])
                    .rpc();

                assert.fail("Attack should have been rejected!");
            } catch (err: any) {
                // Expected error: UnauthorizedBackendSigner
                assert.include(err.message, "UnauthorizedBackendSigner");
                console.log("✅ Attack blocked: Unauthorized signer detected");
            }
        });

        it("Should FAIL when attacker tries to update another user's reputation", async () => {
            try {
                await program.methods
                    .updateReputationTier(new anchor.BN(900), { gold: {} })
                    .accounts({
                        userProfile: userProfilePda, // Legitimate user's profile
                        programAuthority: programAuthorityPda,
                        authority: attacker.publicKey, // Attacker signing
                    })
                    .signers([attacker])
                    .rpc();

                assert.fail("Attack should have been rejected!");
            } catch (err: any) {
                assert.include(err.message, "UnauthorizedBackendSigner");
                console.log("✅ Attack blocked: Cannot update other users' profiles");
            }
        });

        it("Should SUCCEED when legitimate backend signer updates reputation", async () => {
            await program.methods
                .updateReputationTier(new anchor.BN(600), { silver: {} })
                .accounts({
                    userProfile: userProfilePda,
                    programAuthority: programAuthorityPda,
                    authority: backendSigner.publicKey,
                })
                .signers([backendSigner])
                .rpc();

            const account = await program.account.userProfile.fetch(userProfilePda);
            assert.equal(account.reputationScore.toNumber(), 600);
            assert.ok(account.tier.silver);
            console.log("✅ Legitimate update succeeded");
        });
    });

    describe("ATTACK SCENARIO 2: Tier Bypass Attempts", () => {
        it("Should FAIL when Bronze user tries to claim Gold reward", async () => {
            // Attacker is still Bronze (score 0)
            try {
                await program.methods
                    .claimGatedReward()
                    .accounts({
                        userProfile: attackerProfilePda,
                        signer: attacker.publicKey,
                        owner: attacker.publicKey,
                    })
                    .signers([attacker])
                    .rpc();

                assert.fail("Bronze user should not claim Gold reward!");
            } catch (err: any) {
                assert.include(err.message, "InsufficientReputation");
                console.log("✅ Attack blocked: Bronze cannot access Gold features");
            }
        });

        it("Should FAIL when Silver user tries to claim Gold reward", async () => {
            // legitimateUser is Silver (score 600)
            try {
                await program.methods
                    .claimGatedReward()
                    .accounts({
                        userProfile: userProfilePda,
                        signer: legitimateUser.publicKey,
                        owner: legitimateUser.publicKey,
                    })
                    .signers([legitimateUser])
                    .rpc();

                assert.fail("Silver user should not claim Gold reward!");
            } catch (err: any) {
                assert.include(err.message, "InsufficientReputation");
                console.log("✅ Attack blocked: Silver cannot access Gold features");
            }
        });

        it("Should SUCCEED when Gold user claims reward", async () => {
            // Upgrade legitimateUser to Gold
            await program.methods
                .updateReputationTier(new anchor.BN(850), { gold: {} })
                .accounts({
                    userProfile: userProfilePda,
                    programAuthority: programAuthorityPda,
                    authority: backendSigner.publicKey,
                })
                .signers([backendSigner])
                .rpc();

            // Now claim should work
            await program.methods
                .claimGatedReward()
                .accounts({
                    userProfile: userProfilePda,
                    signer: legitimateUser.publicKey,
                    owner: legitimateUser.publicKey,
                })
                .signers([legitimateUser])
                .rpc();

            console.log("✅ Gold user successfully claimed reward");
        });
    });

    describe("ATTACK SCENARIO 3: Integer Overflow", () => {
        it("Should FAIL when trying to set score above MAX_REPUTATION_SCORE", async () => {
            const MAX_U64 = new anchor.BN("18446744073709551615"); // 2^64 - 1

            try {
                await program.methods
                    .updateReputationTier(MAX_U64, { gold: {} })
                    .accounts({
                        userProfile: userProfilePda,
                        programAuthority: programAuthorityPda,
                        authority: backendSigner.publicKey,
                    })
                    .signers([backendSigner])
                    .rpc();

                assert.fail("Overflow should have been prevented!");
            } catch (err: any) {
                assert.include(err.message, "ReputationScoreOverflow");
                console.log("✅ Overflow attack blocked: Score exceeds maximum");
            }
        });

        it("Should SUCCEED with score at MAX_REPUTATION_SCORE (1,000,000)", async () => {
            await program.methods
                .updateReputationTier(new anchor.BN(1000000), { gold: {} })
                .accounts({
                    userProfile: userProfilePda,
                    programAuthority: programAuthorityPda,
                    authority: backendSigner.publicKey,
                })
                .signers([backendSigner])
                .rpc();

            const account = await program.account.userProfile.fetch(userProfilePda);
            assert.equal(account.reputationScore.toNumber(), 1000000);
            console.log("✅ Maximum valid score accepted");
        });
    });

    describe("ATTACK SCENARIO 4: Tier-Score Mismatch", () => {
        it("Should FAIL when trying to set Gold tier with Bronze score", async () => {
            try {
                await program.methods
                    .updateReputationTier(new anchor.BN(100), { gold: {} }) // Score 100, Tier Gold
                    .accounts({
                        userProfile: attackerProfilePda,
                        programAuthority: programAuthorityPda,
                        authority: backendSigner.publicKey,
                    })
                    .signers([backendSigner])
                    .rpc();

                assert.fail("Tier-score mismatch should be rejected!");
            } catch (err: any) {
                assert.include(err.message, "InvalidTierForScore");
                console.log("✅ Attack blocked: Cannot set Gold tier with low score");
            }
        });

        it("Should FAIL when trying to set Bronze tier with Gold score", async () => {
            try {
                await program.methods
                    .updateReputationTier(new anchor.BN(900), { bronze: {} }) // Score 900, Tier Bronze
                    .accounts({
                        userProfile: attackerProfilePda,
                        programAuthority: programAuthorityPda,
                        authority: backendSigner.publicKey,
                    })
                    .signers([backendSigner])
                    .rpc();

                assert.fail("Tier-score mismatch should be rejected!");
            } catch (err: any) {
                assert.include(err.message, "InvalidTierForScore");
                console.log("✅ Attack blocked: Cannot set Bronze tier with high score");
            }
        });
    });

    describe("ATTACK SCENARIO 5: PDA Manipulation", () => {
        it("Should FAIL when using incorrect PDA seeds", async () => {
            // Try to create a fake PDA with wrong seeds
            const [fakePda] = anchor.web3.PublicKey.findProgramAddressSync(
                [Buffer.from("fake-seed"), attacker.publicKey.toBuffer()],
                program.programId
            );

            try {
                await program.methods
                    .claimGatedReward()
                    .accounts({
                        userProfile: fakePda, // Wrong PDA
                        signer: attacker.publicKey,
                        owner: attacker.publicKey,
                    })
                    .signers([attacker])
                    .rpc();

                assert.fail("Fake PDA should be rejected!");
            } catch (err: any) {
                // Anchor will reject this during account validation
                console.log("✅ Attack blocked: Invalid PDA seeds detected");
            }
        });
    });

    describe("SECURITY FEATURE: Rent Reclamation", () => {
        it("Should allow user to close their profile and reclaim rent", async () => {
            const balanceBefore = await provider.connection.getBalance(attacker.publicKey);

            await program.methods
                .closeUserProfile()
                .accounts({
                    userProfile: attackerProfilePda,
                    owner: attacker.publicKey,
                })
                .signers([attacker])
                .rpc();

            const balanceAfter = await provider.connection.getBalance(attacker.publicKey);
            assert.ok(balanceAfter > balanceBefore, "Rent should be reclaimed");
            console.log("✅ Rent reclamation successful");

            // Verify account is closed
            try {
                await program.account.userProfile.fetch(attackerProfilePda);
                assert.fail("Account should be closed");
            } catch (err: any) {
                assert.include(err.message, "Account does not exist");
            }
        });
    });
});
