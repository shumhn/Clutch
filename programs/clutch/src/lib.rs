//! Five-card Clutch pack battles. Solana holds inventory; the match and sealed
//! VRF deck run on the private Ephemeral Rollup until final settlement.
use anchor_lang::{prelude::*, system_program};
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use ephemeral_rollups_sdk::{
    access_control::{
        instructions::{CloseEphemeralPermissionCpi, CreateEphemeralPermissionCpi},
        structs::{EphemeralMembersArgs, EphemeralPermission, PERMISSION_SEED},
    },
    anchor::{commit, delegate, ephemeral, vrf, vrf_callback},
    consts::{EPHEMERAL_VAULT_ID, PERMISSION_PROGRAM_ID},
    cpi::DelegateConfig,
    ephem::MagicIntentBundleBuilder,
    vrf::{
        self,
        consts::{program_identity_pubkey, scoped_vrf_identity_const},
        instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
        types::SerializableAccountMeta,
    },
};
use solana_sha256_hasher::hashv;
declare_id!("6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL");

const TEE: Pubkey = Pubkey::from_str_const("MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo");
const USDC: Pubkey = Pubkey::from_str_const("QuF6eYfFbrxNk2CSWwKRAePR76eBXtUrNoPT6u4Y815");
const STOCKS: [Pubkey; 5] = [
    Pubkey::from_str_const("7SQ7AoEA8tYfPJE1CPQkUQ2DeQFan5eth92vjnKswdBd"),
    Pubkey::from_str_const("ByDtiKrxCV71LpK695aSG5Fyq3gkXmj3e2am3jnfXUvi"),
    Pubkey::from_str_const("CCoFvEVn4zpTRzgHivomJFR79PR8WAaBQ3s16YSTf3P4"),
    Pubkey::from_str_const("HH2HkBu1UaZKauAUieohM38BWacXfMjP9SHJfx37Rmya"),
    Pubkey::from_str_const("C5YdCw4sDzjxrMLQxeKQdrgTKMkFZT1RsTPSt8Sv67Yz"),
];
// Raw devnet mock token units per point, independent of CoinGecko quotes.
const UNITS: [u64; 5] = [300_000, 250_000, 700_000, 1_000_000, 500_000];
const PRICE: u64 = 5_000_000;
const REQUESTER: Pubkey = program_identity_pubkey(&crate::ID);
const ORACLE: Pubkey = Pubkey::new_from_array(scoped_vrf_identity_const(&crate::ID).0);

const WAIT: u8 = 0;
const FUNDED: u8 = 1;
const PENDING: u8 = 2;
const PLAY: u8 = 3;
const END: u8 = 4;
const PAID: u8 = 5;
const VOID: u8 = 6;
const REFUNDED: u8 = 7;
// The low two bits track each seat's Clutch use. This bit pins the odds at room creation.
const CLUTCH_ODDS_V2: u8 = 1 << 7;

#[account]
#[derive(InitSpace)]
pub struct Bank {
    pub reserved: u64,
}
#[account]
#[derive(InitSpace)]
pub struct MatchRoom {
    pub id: [u8; 16],
    pub players: [Pubkey; 2],
    pub sessions: [Pubkey; 2],
    pub state: u8,
    pub deadline: i64,
    pub expires: i64,
    pub ready: u8,
    pub round: u8,
    pub phase: u8,
    pub choice_ready: u8,
    pub clutch_used: u8,
    pub clutch_at: [u8; 2],
    pub assets: [u8; 5],
    pub base_cards: [u16; 10],
    pub cards: [u16; 10],
    pub commitment: [u8; 32],
    pub randomness: [u8; 32],
    pub paid: u8,
}
#[account]
#[derive(InitSpace)]
pub struct Deck {
    pub randomness: [u8; 32],
    pub choices: u8,
}

fn card_multiplier(roll: u64, clutch: bool) -> u16 {
    if clutch {
        return match roll {
            0..=24999 => 0,
            25000..=69999 => 1,
            70000..=94999 => 2,
            _ => 5,
        };
    }
    match roll {
        0..=61999 => 0,
        62000..=91999 => 1,
        92000..=96999 => 2,
        97000..=98999 => 5,
        99000..=99899 => 10,
        99900..=99998 => 100,
        _ => 1000,
    }
}

fn deal(seed: &[u8; 32], id: &[u8; 16], clutch_v2: bool) -> [u16; 20] {
    core::array::from_fn(|i| {
        let bytes = hashv(&[b"1scratch:clutch-card", id, seed, &[i as u8]]).to_bytes();
        let roll = u64::from_le_bytes(bytes[..8].try_into().unwrap()) % 100_000;
        card_multiplier(roll, i >= 10 && clutch_v2)
    })
}

impl MatchRoom {
    fn clutch_v2(&self) -> bool {
        self.clutch_used & CLUTCH_ODDS_V2 != 0
    }

    fn commit_draw(&self, seed: &[u8; 32]) -> [u8; 32] {
        let domain: &[u8] = if self.clutch_v2() {
            b"1scratch:clutch-deal-v2"
        } else {
            b"1scratch:clutch-deal"
        };
        hashv(&[domain, &self.id, seed]).to_bytes()
    }
}

fn asset_order(seed: &[u8; 32], id: &[u8; 16]) -> [u8; 5] {
    let mut order = [0, 1, 2, 3, 4];
    for i in (1..5).rev() {
        let bytes = hashv(&[b"1scratch:clutch-asset", id, seed, &[i as u8]]).to_bytes();
        let j = (u64::from_le_bytes(bytes[..8].try_into().unwrap()) % (i as u64 + 1)) as usize;
        order.swap(i, j);
    }
    order
}
fn draw_matches(r: &MatchRoom) -> bool {
    if r.commitment != r.commit_draw(&r.randomness) {
        return false;
    }
    for seat in 0..2 {
        let chosen = r.clutch_at[seat];
        if chosen != u8::MAX && chosen >= 5 {
            return false;
        }
        if (r.clutch_used & (1 << seat) != 0) != (chosen != u8::MAX) {
            return false;
        }
    }
    if r.clutch_used & !(3 | CLUTCH_ODDS_V2) != 0 || r.phase != 0 || r.round != 5 {
        return false;
    }
    let drawn = deal(&r.randomness, &r.id, r.clutch_v2());
    let order = asset_order(&r.randomness, &r.id);
    for round in 0..5 {
        if r.assets[round] != order[round] {
            return false;
        }
    }
    for i in 0..10 {
        let seat = i % 2;
        let selected = r.clutch_at[seat] as usize == i / 2;
        if r.base_cards[i] != drawn[i]
            || r.cards[i] != if selected { drawn[10 + i] } else { drawn[i] }
        {
            return false;
        }
    }
    true
}
fn split(cards: &[u16; 10], index: usize) -> [u64; 2] {
    let delta: i32 = cards
        .chunks_exact(2)
        .map(|p| i32::from(p[0]) - i32::from(p[1]))
        .sum();
    let a = u64::from(cards[2 * index]);
    let b = u64::from(cards[2 * index + 1]);
    if delta > 0 {
        [a + b, 0]
    } else if delta < 0 {
        [0, a + b]
    } else {
        [a, b]
    }
}
fn ata(owner: Pubkey, mint: Pubkey) -> Pubkey {
    anchor_spl::associated_token::get_associated_token_address(&owner, &mint)
}
fn pay<'info>(
    from: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    bank: &Account<'info, Bank>,
    bump: u8,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    token::transfer(
        CpiContext::new_with_signer(
            token::ID,
            Transfer {
                from: from.to_account_info(),
                to: to.to_account_info(),
                authority: bank.to_account_info(),
            },
            &[&[b"bank", &[bump]]],
        ),
        amount,
    )
}
#[ephemeral]
#[program]
pub mod clutch {
    use super::*;
    pub fn open(ctx: Context<Open>, id: [u8; 16], session: Pubkey) -> Result<()> {
        let r = &mut ctx.accounts.room;
        r.id = id;
        r.players[0] = ctx.accounts.player.key();
        r.sessions[0] = session;
        r.clutch_at = [u8::MAX; 2];
        r.assets = [u8::MAX; 5];
        r.deadline = Clock::get()?.unix_timestamp + 600;
        system_program::transfer(
            CpiContext::new(
                system_program::ID,
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.deck.to_account_info(),
                },
            ),
            ephemeral_rollups_sdk::ephemeral_accounts::rent(EphemeralPermission::size_of(0) as u32),
        )?;
        token::transfer(
            CpiContext::new(
                token::ID,
                Transfer {
                    from: ctx.accounts.funds.to_account_info(),
                    to: ctx.accounts.treasury.to_account_info(),
                    authority: ctx.accounts.player.to_account_info(),
                },
            ),
            PRICE,
        )
    }
    pub fn open_v2(ctx: Context<Open>, id: [u8; 16], session: Pubkey) -> Result<()> {
        ctx.accounts.room.clutch_used = CLUTCH_ODDS_V2;
        open(ctx, id, session)
    }
    pub fn join(ctx: Context<Join>, session: Pubkey) -> Result<()> {
        let r = &mut ctx.accounts.room;
        let now = Clock::get()?.unix_timestamp;
        require!(r.state == WAIT && now < r.deadline, Fault::Phase);
        require!(
            r.players[0] != ctx.accounts.player.key() && r.sessions[0] != session,
            Fault::Seat
        );
        let bank = &mut ctx.accounts.bank;
        let reserve = bank.reserved.checked_add(2000).ok_or(Fault::Short)?;
        for (i, v) in [
            &ctx.accounts.apple,
            &ctx.accounts.tesla,
            &ctx.accounts.nvidia,
            &ctx.accounts.coinbase,
            &ctx.accounts.palantir,
        ]
        .iter()
        .enumerate()
        {
            require!(
                v.key() == ata(bank.key(), STOCKS[i])
                    && v.amount >= reserve.checked_mul(UNITS[i]).ok_or(Fault::Short)?,
                Fault::Short
            );
        }
        bank.reserved = reserve;
        r.players[1] = ctx.accounts.player.key();
        r.sessions[1] = session;
        r.state = FUNDED;
        r.deadline = now + 180;
        r.expires = now + 1200;
        token::transfer(
            CpiContext::new(
                token::ID,
                Transfer {
                    from: ctx.accounts.funds.to_account_info(),
                    to: ctx.accounts.treasury.to_account_info(),
                    authority: ctx.accounts.player.to_account_info(),
                },
            ),
            PRICE,
        )
    }
    pub fn route(ctx: Context<Route>, id: [u8; 16]) -> Result<()> {
        let r = MatchRoom::try_deserialize(&mut &ctx.accounts.room.try_borrow_data()?[..])?;
        require!(
            r.state == FUNDED && r.id == id && Clock::get()?.unix_timestamp < r.deadline,
            Fault::Phase
        );
        let config = || DelegateConfig {
            validator: Some(TEE),
            commit_frequency_ms: u32::MAX,
        };
        ctx.accounts
            .delegate_room(&ctx.accounts.payer, &[b"match", &id], config())?;
        ctx.accounts
            .delegate_deck(&ctx.accounts.payer, &[b"deck", &id], config())?;
        Ok(())
    }
    // Create the private permission and issue the request in the same transaction.
    pub fn shuffle(ctx: Context<Shuffle>) -> Result<()> {
        let r = &mut ctx.accounts.room;
        require!(
            r.state == FUNDED && Clock::get()?.unix_timestamp < r.deadline,
            Fault::Phase
        );
        let deck = ctx.accounts.deck.to_account_info();
        CreateEphemeralPermissionCpi {
            payer: deck.clone(),
            permissioned_account: deck.clone(),
            permission: ctx.accounts.permission.to_account_info(),
            vault: ctx.accounts.ephemeral_vault.to_account_info(),
            magic_program: ctx.accounts.magic_program.to_account_info(),
            permission_program: ctx.accounts.permission_program.to_account_info(),
            args: EphemeralMembersArgs {
                is_private: true,
                members: vec![],
            },
        }
        .invoke_signed(&[&[b"deck", &r.id, &[ctx.bumps.deck]]])?;
        r.state = PENDING;
        r.deadline = Clock::get()?.unix_timestamp + 150;
        let params = RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: crate::ID,
            callback_discriminator: instruction::Dealt::DISCRIMINATOR.to_vec(),
            caller_seed: r.key().to_bytes(),
            accounts_metas: Some(
                [r.key(), deck.key()]
                    .into_iter()
                    .map(|pubkey| SerializableAccountMeta {
                        pubkey,
                        is_signer: false,
                        is_writable: true,
                    })
                    .collect(),
            ),
            ..Default::default()
        };
        let ix = create_request_randomness_ix_const(params, REQUESTER);
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }
    pub fn dealt(ctx: Context<Dealt>, randomness: [u8; 32]) -> Result<()> {
        let r = &mut ctx.accounts.room;
        if r.state != PENDING {
            return Ok(());
        }
        ctx.accounts.deck.randomness = randomness;
        r.commitment = r.commit_draw(&randomness);
        r.state = PLAY;
        r.deadline = Clock::get()?.unix_timestamp + 75;
        Ok(())
    }
    pub fn scratch(ctx: Context<Scratch>, round: u8) -> Result<()> {
        let r = &mut ctx.accounts.room;
        let now = Clock::get()?.unix_timestamp;
        require!(
            r.state == PLAY && r.phase == 0 && round == r.round && round < 5,
            Fault::Phase
        );
        if now < r.deadline {
            let signer = ctx.accounts.signer.key();
            let seat = (0..2)
                .find(|&i| r.players[i] == signer || (r.sessions[i] == signer && now < r.expires))
                .ok_or(Fault::Seat)?;
            r.ready |= 1 << seat;
            if r.ready != 3 {
                return Ok(());
            }
        }
        let seed = ctx.accounts.deck.randomness;
        let cards = deal(&seed, &r.id, r.clutch_v2());
        let start = 2 * round as usize;
        r.base_cards[start..start + 2].copy_from_slice(&cards[start..start + 2]);
        r.cards[start..start + 2].copy_from_slice(&cards[start..start + 2]);
        r.assets[round as usize] = asset_order(&seed, &r.id)[round as usize];
        r.phase = 1;
        r.ready = 0;
        r.deadline = now + 20;
        Ok(())
    }
    pub fn choose(ctx: Context<Choose>, round: u8, use_clutch: bool) -> Result<()> {
        let r = &mut ctx.accounts.room;
        let now = Clock::get()?.unix_timestamp;
        require!(r.state == PLAY && r.phase == 1 && round == r.round, Fault::Phase);
        if now < r.deadline {
            let signer = ctx.accounts.signer.key();
            let seat = (0..2)
                .find(|&i| r.players[i] == signer || (r.sessions[i] == signer && now < r.expires))
                .ok_or(Fault::Seat)?;
            require!(r.choice_ready & (1 << seat) == 0, Fault::Phase);
            require!(!use_clutch || r.clutch_used & (1 << seat) == 0, Fault::Phase);
            r.choice_ready |= 1 << seat;
            if use_clutch {
                ctx.accounts.deck.choices |= 1 << seat;
            }
            if r.choice_ready != 3 {
                return Ok(());
            }
        }
        let drawn = deal(&ctx.accounts.deck.randomness, &r.id, r.clutch_v2());
        for seat in 0..2 {
            if ctx.accounts.deck.choices & (1 << seat) != 0 {
                let i = 2 * round as usize + seat;
                r.cards[i] = drawn[10 + i];
                r.clutch_at[seat] = round;
                r.clutch_used |= 1 << seat;
            }
        }
        ctx.accounts.deck.choices = 0;
        r.choice_ready = 0;
        r.round += 1;
        r.phase = 0;
        r.deadline = now + 75;
        if r.round == 5 {
            r.state = END;
            r.randomness = ctx.accounts.deck.randomness;
        }
        Ok(())
    }
    pub fn finish(ctx: Context<Finish>) -> Result<()> {
        let r = &mut ctx.accounts.room;
        if r.state == FUNDED || r.state == PENDING {
            require!(Clock::get()?.unix_timestamp >= r.deadline, Fault::Phase);
            r.state = VOID;
        }
        require!(r.state == END || r.state == VOID, Fault::Phase);
        let deck = ctx.accounts.deck.to_account_info();
        if ctx.accounts.permission.owner == &PERMISSION_PROGRAM_ID
            && !ctx.accounts.permission.data_is_empty()
        {
            CloseEphemeralPermissionCpi {
                payer: deck.clone(),
                permissioned_account: deck.clone(),
                permission: ctx.accounts.permission.to_account_info(),
                vault: ctx.accounts.ephemeral_vault.to_account_info(),
                magic_program: ctx.accounts.magic_program.to_account_info(),
                permission_program: ctx.accounts.permission_program.to_account_info(),
                authority: deck.clone(),
                authority_is_signer: false,
            }
            .invoke_signed(&[&[b"deck", &r.id, &[ctx.bumps.deck]]])?;
        }
        ctx.accounts.deck.randomness = [0; 32];
        ctx.accounts.deck.choices = 0;
        r.exit(&crate::ID)?;
        ctx.accounts.deck.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[r.to_account_info(), deck])
        .build_and_invoke()?;
        Ok(())
    }
    // Anyone can fund the transaction. Destinations are fixed to each player's ATA.
    pub fn distribute(ctx: Context<Distribute>, index: u8) -> Result<()> {
        let r = &mut ctx.accounts.room;
        require!(
            r.state == END && index < 5 && r.paid & (1 << index) == 0,
            Fault::Phase
        );
        require!(
            draw_matches(r),
            Fault::Draw
        );
        let i = index as usize;
        let asset = r.assets[i] as usize;
        require!(asset < 5, Fault::Draw);
        let bank = &mut ctx.accounts.bank;
        require_keys_eq!(
            ctx.accounts.vault.key(),
            ata(bank.key(), STOCKS[asset]),
            Fault::Destination
        );
        let amounts = split(&r.cards, i);
        for (j, dest) in [&ctx.accounts.first, &ctx.accounts.second]
            .iter()
            .enumerate()
        {
            if amounts[j] > 0 {
                require_keys_eq!(dest.key(), ata(r.players[j], STOCKS[asset]), Fault::Destination);
                pay(
                    &ctx.accounts.vault,
                    dest,
                    bank,
                    ctx.bumps.bank,
                    amounts[j] * UNITS[asset],
                )?;
            }
        }
        r.paid |= 1 << index;
        if r.paid == 31 {
            r.state = PAID;
            bank.reserved = bank.reserved.checked_sub(2000).ok_or(Fault::Short)?;
        }
        Ok(())
    }
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        let r = &mut ctx.accounts.room;
        let now = Clock::get()?.unix_timestamp;
        let waiting = r.state == WAIT;
        require!(
            (waiting && (ctx.accounts.payer.key() == r.players[0] || now >= r.deadline))
                || r.state == VOID
                || (r.state == FUNDED && now >= r.deadline),
            Fault::Phase
        );
        let bank = &mut ctx.accounts.bank;
        require_keys_eq!(
            ctx.accounts.first.key(),
            ata(r.players[0], USDC),
            Fault::Destination
        );
        pay(
            &ctx.accounts.treasury,
            &ctx.accounts.first,
            bank,
            ctx.bumps.bank,
            PRICE,
        )?;
        if !waiting {
            require_keys_eq!(
                ctx.accounts.second.key(),
                ata(r.players[1], USDC),
                Fault::Destination
            );
            pay(
                &ctx.accounts.treasury,
                &ctx.accounts.second,
                bank,
                ctx.bumps.bank,
                PRICE,
            )?;
            bank.reserved = bank.reserved.checked_sub(2000).ok_or(Fault::Short)?;
        }
        r.state = REFUNDED;
        Ok(())
    }
}
#[derive(Accounts)]
#[instruction(id:[u8;16])]
pub struct Open<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(init,payer=player,space=8+MatchRoom::INIT_SPACE,seeds=[b"match",&id[..]],bump)]
    pub room: Account<'info, MatchRoom>,
    #[account(init,payer=player,space=8+Deck::INIT_SPACE,seeds=[b"deck",&id[..]],bump)]
    pub deck: Account<'info, Deck>,
    #[account(init_if_needed,payer=player,space=8+Bank::INIT_SPACE,seeds=[b"bank"],bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut,address=ata(player.key(),USDC))]
    pub funds: Account<'info, TokenAccount>,
    #[account(mut,address=ata(bank.key(),USDC))]
    pub treasury: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Join<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"bank"],bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut,address=ata(player.key(),USDC))]
    pub funds: Account<'info, TokenAccount>,
    #[account(mut,address=ata(bank.key(),USDC))]
    pub treasury: Account<'info, TokenAccount>,
    pub apple: Account<'info, TokenAccount>,
    pub tesla: Account<'info, TokenAccount>,
    pub nvidia: Account<'info, TokenAccount>,
    pub coinbase: Account<'info, TokenAccount>,
    pub palantir: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[delegate]
#[derive(Accounts)]
#[instruction(id:[u8;16])]
pub struct Route<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: match PDA, state and id checked in route
    #[account(mut,del,seeds=[b"match",&id[..]],bump)]
    pub room: UncheckedAccount<'info>,
    /// CHECK: matching deck PDA
    #[account(mut,del,seeds=[b"deck",&id[..]],bump)]
    pub deck: UncheckedAccount<'info>,
}
#[vrf]
#[derive(Accounts)]
pub struct Shuffle<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"deck",&room.id[..]],bump)]
    pub deck: Account<'info, Deck>,
    /// CHECK: canonical permission
    #[account(mut,seeds=[PERMISSION_SEED,deck.key().as_ref()],bump,seeds::program=permission_program.key())]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: fixed permission program
    #[account(address=PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
    /// CHECK: fixed rent vault
    #[account(mut,address=EPHEMERAL_VAULT_ID)]
    pub ephemeral_vault: UncheckedAccount<'info>,
    pub magic_program: Program<'info, ephemeral_rollups_sdk::anchor::MagicProgram>,
    /// CHECK: only the live delegated queue
    #[account(mut,address=vrf::consts::DEFAULT_EPHEMERAL_QUEUE)]
    pub oracle_queue: UncheckedAccount<'info>,
}
#[vrf_callback]
#[derive(Accounts)]
pub struct Dealt<'info> {
    #[account(address=ORACLE)]
    pub vrf_program_identity: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"deck",&room.id[..]],bump)]
    pub deck: Account<'info, Deck>,
}
#[derive(Accounts)]
pub struct Scratch<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(seeds=[b"deck",&room.id[..]],bump)]
    pub deck: Account<'info, Deck>,
}
#[derive(Accounts)]
pub struct Choose<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"deck",&room.id[..]],bump)]
    pub deck: Account<'info, Deck>,
}
#[commit]
#[derive(Accounts)]
pub struct Finish<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"deck",&room.id[..]],bump)]
    pub deck: Account<'info, Deck>,
    /// CHECK: canonical permission
    #[account(mut,seeds=[PERMISSION_SEED,deck.key().as_ref()],bump,seeds::program=permission_program.key())]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: fixed permission program
    #[account(address=PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
    /// CHECK: fixed rent vault
    #[account(mut,address=EPHEMERAL_VAULT_ID)]
    pub ephemeral_vault: UncheckedAccount<'info>,
}
#[derive(Accounts)]
pub struct Distribute<'info> {
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"bank"],bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut)]
    pub first: Account<'info, TokenAccount>,
    #[account(mut)]
    pub second: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[derive(Accounts)]
pub struct Refund<'info> {
    pub payer: Signer<'info>,
    #[account(mut)]
    pub room: Account<'info, MatchRoom>,
    #[account(mut,seeds=[b"bank"],bump)]
    pub bank: Account<'info, Bank>,
    #[account(mut,address=ata(bank.key(),USDC))]
    pub treasury: Account<'info, TokenAccount>,
    #[account(mut)]
    pub first: Account<'info, TokenAccount>,
    #[account(mut)]
    pub second: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[error_code]
pub enum Fault {
    #[msg("This step is no longer available. Refresh the room.")]
    Phase,
    #[msg("Use the wallet or active session for this seat.")]
    Seat,
    #[msg("The vault cannot cover two more jackpots.")]
    Short,
    #[msg("Incorrect token account for this prize.")]
    Destination,
    #[msg("The committed draw does not match the revealed cards or Clutch choices.")]
    Draw,
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn payouts() {
        let cards = [0, 5, 2, 10, 100, 1, 0, 0, 1, 0];
        assert_eq!(split(&cards, 2), [101, 0]);
        assert_eq!(split(&[1, 0, 0, 1, 0, 0, 0, 0, 0, 0], 1), [0, 1]);
        assert_eq!(split(&[0, 1000, 0, 0, 0, 0, 0, 0, 0, 0], 0), [0, 1000]);
    }
    #[test]
    fn domains() {
        assert_ne!(deal(&[1; 32], &[0; 16], false), deal(&[1; 32], &[1; 16], false));
        assert_eq!(asset_order(&[1; 32], &[0; 16]).iter().copied().collect::<std::collections::BTreeSet<_>>().len(), 5);
    }
    #[test]
    fn draw_proof_rejects_changed_cards_or_seed() {
        let id = [7; 16];
        let seed = [9; 32];
        let drawn = deal(&seed, &id, false);
        let mut r = MatchRoom {
            id, players: [Pubkey::default(); 2], sessions: [Pubkey::default(); 2], state: END,
            deadline: 0, expires: 0, ready: 0, round: 5, phase: 0, choice_ready: 0,
            clutch_used: 1, clutch_at: [2, u8::MAX], assets: asset_order(&seed, &id),
            base_cards: drawn[..10].try_into().unwrap(), cards: drawn[..10].try_into().unwrap(),
            commitment: hashv(&[b"1scratch:clutch-deal", &id, &seed]).to_bytes(),
            randomness: seed, paid: 0,
        };
        r.cards[4] = drawn[14];
        assert!(draw_matches(&r));
        r.cards[4] ^= 1;
        assert!(!draw_matches(&r));

        let revised = deal(&seed, &id, true);
        assert_eq!(drawn[..10], revised[..10]);
        r.clutch_used = CLUTCH_ODDS_V2 | 3;
        r.clutch_at = [2, 2];
        r.cards[4] = revised[14];
        r.cards[5] = revised[15];
        assert!(!draw_matches(&r), "legacy commitment cannot verify new odds");
        r.commitment = r.commit_draw(&seed);
        assert!(draw_matches(&r));
        r.cards[5] ^= 1;
        assert!(!draw_matches(&r));
    }

    #[test]
    fn exact_draw_odds() {
        for (clutch, expected) in [
            (false, [62000, 30000, 5000, 2000, 900, 99, 1]),
            (true, [25000, 45000, 25000, 5000, 0, 0, 0]),
        ] {
            let tiers = [0, 1, 2, 5, 10, 100, 1000];
            let mut counts = [0; 7];
            for roll in 0..100_000 {
                let multiplier = card_multiplier(roll, clutch);
                counts[tiers.iter().position(|&tier| tier == multiplier).unwrap()] += 1;
            }
            assert_eq!(counts, expected);
        }
    }
}
