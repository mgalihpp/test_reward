import { Connection, LAMPORTS_PER_SOL, PublicKey, clusterApiUrl } from "@solana/web3.js"
import { Effect } from "effect"
import { AirdropError, SolanaRpcError } from "../errors"

export class SolanaClient extends Effect.Service<SolanaClient>()("SolanaClient", {
  effect: Effect.gen(function* () {
    const connection = new Connection(clusterApiUrl("devnet"), "confirmed")

    const use = <A>(operation: string, fn: (conn: Connection) => Promise<A>) =>
      Effect.tryPromise({
        try: () => fn(connection),
        catch: (cause) => new SolanaRpcError({ operation, cause }),
      })

    const getBalanceSol = (address: PublicKey) =>
      use("getBalance", (conn) => conn.getBalance(address)).pipe(
        Effect.map((lamports) => lamports / LAMPORTS_PER_SOL),
      )

    const airdrop = (address: PublicKey, sol: number) =>
      Effect.tryPromise({
        try: async () => {
          const signature = await connection.requestAirdrop(address, sol * LAMPORTS_PER_SOL)
          const latest = await connection.getLatestBlockhash()
          await connection.confirmTransaction({ signature, ...latest }, "confirmed")
          return signature
        },
        catch: (cause) => new AirdropError({ address: address.toBase58(), cause }),
      })

    return { connection, use, getBalanceSol, airdrop } as const
  }),
}) {}
