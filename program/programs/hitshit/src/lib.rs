//! HitShit attestations: one PDA per KOL channel holding their shill score.
//! Only the config authority can create/update scores.
use anchor_lang::prelude::*;

declare_id!("5sDGHgeLZ8r37ffGj2s7sDAE2MBTbM56mkfphskM9gM8");

pub const MAX_CHANNEL: usize = 32;

#[program]
pub mod hitshit {
    use super::*;

    /// One-time: the signer becomes the attestation authority.
    pub fn init_config(ctx: Context<InitConfig>) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.authority = ctx.accounts.authority.key();
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// Create or update a KOL's score (authority only).
    pub fn upsert_score(
        ctx: Context<UpsertScore>,
        channel: String,
        hit_rate_bps: u16,
        scored: u32,
        avg_pump_bps: i32,
        avg_dump_bps: i32,
    ) -> Result<()> {
        require!(!channel.is_empty() && channel.len() <= MAX_CHANNEL, HitShitError::BadChannel);
        require!(hit_rate_bps <= 10_000, HitShitError::BadRate);
        let s = &mut ctx.accounts.score;
        s.authority = ctx.accounts.authority.key();
        s.channel = channel;
        s.hit_rate_bps = hit_rate_bps;
        s.scored = scored;
        s.avg_pump_bps = avg_pump_bps;
        s.avg_dump_bps = avg_dump_bps;
        s.updated_at = Clock::get()?.unix_timestamp;
        s.bump = ctx.bumps.score;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(channel: String)]
pub struct UpsertScore<'info> {
    #[account(seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + KolScore::INIT_SPACE,
        seeds = [b"kol", channel.as_bytes()],
        bump
    )]
    pub score: Account<'info, KolScore>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub authority: Pubkey,
    pub bump: u8,
}

/// Layout read by the web app (src/lib/attest.ts): disc(8) authority(32) channel(4+n) u16 u32 i32 i32 i64 u8
#[account]
#[derive(InitSpace)]
pub struct KolScore {
    pub authority: Pubkey,
    #[max_len(32)]
    pub channel: String,
    pub hit_rate_bps: u16,
    pub scored: u32,
    pub avg_pump_bps: i32,
    pub avg_dump_bps: i32,
    pub updated_at: i64,
    pub bump: u8,
}

#[error_code]
pub enum HitShitError {
    #[msg("channel must be 1-32 bytes")]
    BadChannel,
    #[msg("hit rate must be <= 10000 bps")]
    BadRate,
}
