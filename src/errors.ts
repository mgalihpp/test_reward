import { Data } from "effect"

export class SolanaRpcError extends Data.TaggedError("SolanaRpcError")<{
  readonly operation: string
  readonly cause: unknown
}> {}

export class AirdropError extends Data.TaggedError("AirdropError")<{
  readonly address: string
  readonly cause: unknown
}> {}

export class StorageError extends Data.TaggedError("StorageError")<{
  readonly path: string
  readonly cause: unknown
}> {}
