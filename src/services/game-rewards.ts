import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token"
import { Keypair, PublicKey } from "@solana/web3.js"
import { Effect } from "effect"
import { SolanaClient } from "./solana"

export const TOKEN_DECIMALS = 9

export class GameRewards extends Effect.Service<GameRewards>()("GameRewards", {
  effect: Effect.gen(function* () {
    const solana = yield* SolanaClient

    const createRewardToken = (authority: Keypair) =>
      Effect.fn("GameRewards.createRewardToken")(function* () {
        const mint = yield* solana.use("createMint", (conn) =>
          createMint(conn, authority, authority.publicKey, null, TOKEN_DECIMALS),
        )
        yield* Effect.log(`Token reward dibuat: ${mint.toBase58()}`)
        return mint
      })()

    const grantReward = (params: {
      readonly mint: PublicKey
      readonly authority: Keypair
      readonly player: PublicKey
      readonly amount: number
    }) =>
      Effect.fn("GameRewards.grantReward")(function* () {
        const playerAta = yield* solana.use("getOrCreateAta", (conn) =>
          getOrCreateAssociatedTokenAccount(conn, params.authority, params.mint, params.player),
        )
        const rawAmount = BigInt(params.amount) * 10n ** BigInt(TOKEN_DECIMALS)
        const signature = yield* solana.use("mintTo", (conn) =>
          mintTo(conn, params.authority, params.mint, playerAta.address, params.authority, rawAmount),
        )
        yield* Effect.log(
          `Reward ${params.amount} token → ${params.player.toBase58()} (tx: ${signature})`,
        )
        return signature
      })()

    const balanceOf = (mint: PublicKey, owner: PublicKey, feePayer: Keypair) =>
      Effect.fn("GameRewards.balanceOf")(function* () {
        const ata = yield* solana.use("getOrCreateAta", (conn) =>
          getOrCreateAssociatedTokenAccount(conn, feePayer, mint, owner),
        )
        return Number(ata.amount) / 10 ** TOKEN_DECIMALS
      })()

    return { createRewardToken, grantReward, balanceOf } as const
  }),
  dependencies: [SolanaClient.Default],
}) {}
