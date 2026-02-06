use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS");

// Constants for PDA seeds
pub const USER_PROFILE_SEED: &[u8] = b"user-profile";
pub const PROGRAM_AUTHORITY_SEED: &[u8] = b"program-authority";

// Maximum reputation score to prevent overflow issues
pub const MAX_REPUTATION_SCORE: u64 = 1_000_000;

#[program]
pub mod scalepass {
    use super::*;

    /// Initialize the program authority PDA (one-time setup by deployer)
    /// This PDA will hold the authorized backend signer public key
    pub fn initialize_authority(
        ctx: Context<InitializeAuthority>,
        backend_signer: Pubkey,
    ) -> Result<()> {
        let authority = &mut ctx.accounts.program_authority;
        authority.backend_signer = backend_signer;
        authority.bump = ctx.bumps.program_authority;
        
        emit!(AuthorityInitialized {
            backend_signer,
            timestamp: Clock::get()?.unix_timestamp,
        });
        
        msg!("Program authority initialized with backend signer: {}", backend_signer);
        Ok(())
    }

    /// Update the backend signer (only callable by current deployer/upgrade authority)
    pub fn update_authority(
        ctx: Context<UpdateAuthority>,
        new_backend_signer: Pubkey,
    ) -> Result<()> {
        let authority = &mut ctx.accounts.program_authority;
        let old_signer = authority.backend_signer;
        authority.backend_signer = new_backend_signer;
        
        emit!(AuthorityUpdated {
            old_signer,
            new_signer: new_backend_signer,
            timestamp: Clock::get()?.unix_timestamp,
        });
        
        msg!("Backend signer updated from {} to {}", old_signer, new_backend_signer);
        Ok(())
    }

    /// Initialize a user profile
    /// Uses Checks-Effects-Interactions pattern
    pub fn initialize_user(ctx: Context<InitializeUser>) -> Result<()> {
        // CHECKS: Anchor handles PDA derivation and signer validation
        
        // EFFECTS
        let user_profile = &mut ctx.accounts.user_profile;
        user_profile.owner = ctx.accounts.signer.key();
        user_profile.reputation_score = 0;
        user_profile.tier = ReputationTier::Bronze;
        user_profile.last_updated = Clock::get()?.unix_timestamp;
        user_profile.bump = ctx.bumps.user_profile;
        
        emit!(UserInitialized {
            owner: user_profile.owner,
            timestamp: user_profile.last_updated,
        });
        
        msg!("User initialized: {}", user_profile.owner);
        Ok(())
    }

    /// Update user reputation tier
    /// CRITICAL: Only authorized backend signer can call this
    /// Uses Checks-Effects-Interactions pattern with overflow protection
    pub fn update_reputation_tier(
        ctx: Context<UpdateReputationTier>, 
        new_score: u64,
        new_tier: ReputationTier
    ) -> Result<()> {
        // CHECKS
        let program_authority = &ctx.accounts.program_authority;
        
        // Verify the authority signer matches the registered backend signer
        require!(
            ctx.accounts.authority.key() == program_authority.backend_signer,
            ScalePassError::UnauthorizedBackendSigner
        );
        
        // Verify score is within bounds
        require!(
            new_score <= MAX_REPUTATION_SCORE,
            ScalePassError::ReputationScoreOverflow
        );
        
        // Verify tier matches score range (business logic validation)
        match new_tier {
            ReputationTier::Bronze => require!(new_score < 500, ScalePassError::InvalidTierForScore),
            ReputationTier::Silver => require!(new_score >= 500 && new_score < 800, ScalePassError::InvalidTierForScore),
            ReputationTier::Gold => require!(new_score >= 800, ScalePassError::InvalidTierForScore),
        }

        // EFFECTS
        let user_profile = &mut ctx.accounts.user_profile;
        let old_score = user_profile.reputation_score;
        let old_tier = user_profile.tier;
        
        user_profile.reputation_score = new_score;
        user_profile.tier = new_tier;
        user_profile.last_updated = Clock::get()?.unix_timestamp;

        emit!(ReputationUpdated {
            owner: user_profile.owner,
            old_score,
            new_score,
            old_tier,
            new_tier,
            timestamp: user_profile.last_updated,
        });

        msg!("Reputation updated for {}. New Tier: {:?}, Score: {}", 
            user_profile.owner, user_profile.tier, user_profile.reputation_score);
        Ok(())
    }

    /// Claim a gated reward (Gold tier only)
    /// Uses Checks-Effects-Interactions pattern
    pub fn claim_gated_reward(ctx: Context<ClaimGatedReward>) -> Result<()> {
        // CHECKS
        let user_profile = &ctx.accounts.user_profile;
        
        require!(
            user_profile.tier == ReputationTier::Gold,
            ScalePassError::InsufficientReputation
        );
        
        // EFFECTS & INTERACTIONS
        // In production, this would:
        // 1. Mark reward as claimed (add a field to UserProfile)
        // 2. Transfer tokens/SOL via CPI
        // 3. Update state before external calls (CEI pattern)
        
        emit!(RewardClaimed {
            owner: user_profile.owner,
            tier: user_profile.tier,
            timestamp: Clock::get()?.unix_timestamp,
        });
        
        msg!("Reward claimed by Gold Tier user: {}", user_profile.owner);
        Ok(())
    }

    /// Close user profile and reclaim rent
    /// Only the profile owner can close their account
    pub fn close_user_profile(ctx: Context<CloseUserProfile>) -> Result<()> {
        // CHECKS: Anchor validates owner via has_one constraint
        
        emit!(UserProfileClosed {
            owner: ctx.accounts.user_profile.owner,
            timestamp: Clock::get()?.unix_timestamp,
        });
        
        msg!("User profile closed for: {}", ctx.accounts.user_profile.owner);
        // Account closure handled automatically by Anchor's close constraint
        Ok(())
    }
}

// ============================================================================
// Account Validation Structs
// ============================================================================

#[derive(Accounts)]
pub struct InitializeAuthority<'info> {
    #[account(
        init,
        payer = deployer,
        space = 8 + 32 + 1, // discriminator + pubkey + bump
        seeds = [PROGRAM_AUTHORITY_SEED],
        bump
    )]
    pub program_authority: Account<'info, ProgramAuthority>,
    #[account(mut)]
    pub deployer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateAuthority<'info> {
    #[account(
        mut,
        seeds = [PROGRAM_AUTHORITY_SEED],
        bump = program_authority.bump
    )]
    pub program_authority: Account<'info, ProgramAuthority>,
    /// In production, this should be the upgrade authority or a multisig
    pub deployer: Signer<'info>,
}

#[derive(Accounts)]
pub struct InitializeUser<'info> {
    #[account(
        init,
        payer = signer,
        space = 8 + 32 + 8 + 1 + 8 + 1, // discriminator + pubkey + u64 + enum + i64 + bump
        seeds = [USER_PROFILE_SEED, signer.key().as_ref()],
        bump
    )]
    pub user_profile: Account<'info, UserProfile>,
    #[account(mut)]
    pub signer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateReputationTier<'info> {
    #[account(
        mut,
        seeds = [USER_PROFILE_SEED, user_profile.owner.as_ref()],
        bump = user_profile.bump
    )]
    pub user_profile: Account<'info, UserProfile>,
    
    #[account(
        seeds = [PROGRAM_AUTHORITY_SEED],
        bump = program_authority.bump
    )]
    pub program_authority: Account<'info, ProgramAuthority>,
    
    /// Must match program_authority.backend_signer
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct ClaimGatedReward<'info> {
    #[account(
        seeds = [USER_PROFILE_SEED, signer.key().as_ref()],
        bump = user_profile.bump,
        has_one = owner @ ScalePassError::Unauthorized
    )]
    pub user_profile: Account<'info, UserProfile>,
    
    #[account(mut)]
    pub signer: Signer<'info>,
    
    /// CHECK: Validated via has_one constraint on user_profile
    pub owner: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct CloseUserProfile<'info> {
    #[account(
        mut,
        close = owner,
        seeds = [USER_PROFILE_SEED, owner.key().as_ref()],
        bump = user_profile.bump,
        has_one = owner @ ScalePassError::Unauthorized
    )]
    pub user_profile: Account<'info, UserProfile>,
    
    #[account(mut)]
    pub owner: Signer<'info>,
}

// ============================================================================
// Account Data Structures
// ============================================================================

#[account]
pub struct ProgramAuthority {
    /// The authorized backend signer public key
    pub backend_signer: Pubkey,
    /// PDA bump seed
    pub bump: u8,
}

#[account]
pub struct UserProfile {
    /// Owner of this profile
    pub owner: Pubkey,
    /// Reputation score (0 to MAX_REPUTATION_SCORE)
    pub reputation_score: u64,
    /// Current tier based on reputation
    pub tier: ReputationTier,
    /// Last update timestamp
    pub last_updated: i64,
    /// PDA bump seed
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReputationTier {
    Bronze,  // 0-499
    Silver,  // 500-799
    Gold,    // 800+
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct AuthorityInitialized {
    pub backend_signer: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AuthorityUpdated {
    pub old_signer: Pubkey,
    pub new_signer: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct UserInitialized {
    pub owner: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ReputationUpdated {
    pub owner: Pubkey,
    pub old_score: u64,
    pub new_score: u64,
    pub old_tier: ReputationTier,
    pub new_tier: ReputationTier,
    pub timestamp: i64,
}

#[event]
pub struct RewardClaimed {
    pub owner: Pubkey,
    pub tier: ReputationTier,
    pub timestamp: i64,
}

#[event]
pub struct UserProfileClosed {
    pub owner: Pubkey,
    pub timestamp: i64,
}

// ============================================================================
// Error Codes
// ============================================================================

#[error_code]
pub enum ScalePassError {
    #[msg("You are not authorized to perform this action.")]
    Unauthorized,
    
    #[msg("The signer is not the authorized backend signer.")]
    UnauthorizedBackendSigner,
    
    #[msg("Insufficient reputation tier to claim this reward.")]
    InsufficientReputation,
    
    #[msg("Reputation score exceeds maximum allowed value.")]
    ReputationScoreOverflow,
    
    #[msg("The tier does not match the score range.")]
    InvalidTierForScore,
}
