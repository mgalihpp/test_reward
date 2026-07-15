import { PublicKey } from "@solana/web3.js"
import { Effect, Layer, Schedule } from "effect"
import { StorageError } from "./errors"
import { GameRewards } from "./services/game-rewards"
import { SolanaClient } from "./services/solana"
import { WalletStore } from "./services/wallet-store"

const MINT_FILE = ".wallets/reward-mint.json"

const loadSavedMint = Effect.tryPromise({
  try: async () => {
    const file = Bun.file(MINT_FILE)
    if (!(await file.exists())) return null
    const { mint } = (await file.json()) as { mint: string }
    return new PublicKey(mint)
  },
  catch: (cause) => new StorageError({ path: MINT_FILE, cause }),
})

const saveMint = (mint: PublicKey) =>
  Effect.tryPromise({
    try: () => Bun.write(MINT_FILE, JSON.stringify({ mint: mint.toBase58() })),
    catch: (cause) => new StorageError({ path: MINT_FILE, cause }),
  })

const program = Effect.gen(function* () {
  const solana = yield* SolanaClient
  const wallets = yield* WalletStore
  const rewards = yield* GameRewards

  const gameServer = yield* wallets.loadOrCreate("game-server")
  const player = yield* wallets.loadOrCreate("player-1")

  yield* Effect.log(`Game server : ${gameServer.publicKey.toBase58()}`)
  yield* Effect.log(`Player      : ${player.publicKey.toBase58()}`)

  const balance = yield* solana.getBalanceSol(gameServer.publicKey)
  yield* Effect.log(`Saldo game server: ${balance} SOL`)

  if (balance < 0.5) {
    yield* Effect.log("Saldo kurang, minta airdrop devnet...")
    yield* solana.airdrop(gameServer.publicKey, 1).pipe(
      Effect.retry(Schedule.exponential("2 seconds").pipe(Schedule.compose(Schedule.recurs(3)))),
      Effect.tapError(() =>
        Effect.log("Airdrop gagal — coba manual di https://faucet.solana.com"),
      ),
    )
    yield* Effect.log(`Saldo sekarang: ${yield* solana.getBalanceSol(gameServer.publicKey)} SOL`)
  }

  const savedMint = yield* loadSavedMint
  const mint = savedMint ?? (yield* rewards.createRewardToken(gameServer))
  if (!savedMint) yield* saveMint(mint)
  yield* Effect.log(`Token reward: ${mint.toBase58()}`)
  yield* Effect.log(
    `Explorer: https://explorer.solana.com/address/${mint.toBase58()}?cluster=devnet`,
  )

  yield* Effect.log("🎮 Pemain menyelesaikan level! Kirim reward...")
  yield* rewards.grantReward({
    mint,
    authority: gameServer,
    player: player.publicKey,
    amount: 100,
  })

  const playerBalance = yield* rewards.balanceOf(mint, player.publicKey, gameServer)
  yield* Effect.log(`💰 Saldo token pemain: ${playerBalance}`)
})

const MainLayer = Layer.mergeAll(SolanaClient.Default, WalletStore.Default, GameRewards.Default)

program.pipe(
  Effect.provide(MainLayer),
  Effect.catchAll((error) => Effect.logError(`Gagal: ${error._tag}`, error)),
  Effect.runPromise,
)
