import { Keypair } from "@solana/web3.js"
import { Effect } from "effect"
import { StorageError } from "../errors"

const WALLETS_DIR = ".wallets"

export class WalletStore extends Effect.Service<WalletStore>()("WalletStore", {
  effect: Effect.gen(function* () {
    const pathOf = (name: string) => `${WALLETS_DIR}/${name}.json`

    const save = (name: string, keypair: Keypair) =>
      Effect.tryPromise({
        try: () => Bun.write(pathOf(name), JSON.stringify(Array.from(keypair.secretKey))),
        catch: (cause) => new StorageError({ path: pathOf(name), cause }),
      }).pipe(Effect.asVoid)

    const loadOrCreate = (name: string) =>
      Effect.gen(function* () {
        const file = Bun.file(pathOf(name))
        const exists = yield* Effect.tryPromise({
          try: () => file.exists(),
          catch: (cause) => new StorageError({ path: pathOf(name), cause }),
        })

        if (exists) {
          const secret = yield* Effect.tryPromise({
            try: () => file.json() as Promise<number[]>,
            catch: (cause) => new StorageError({ path: pathOf(name), cause }),
          })
          return Keypair.fromSecretKey(Uint8Array.from(secret))
        }

        const keypair = Keypair.generate()
        yield* save(name, keypair)
        yield* Effect.log(`Wallet baru dibuat: ${name} → ${keypair.publicKey.toBase58()}`)
        return keypair
      })

    return { save, loadOrCreate } as const
  }),
}) {}
