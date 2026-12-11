/**
 * D7: the SDK re-exports the functional toolkit so addon authors import it from here and the host's
 * single SDK instance also provides the single `neverthrow` and `ts-pattern`.
 */
export {
  Result,
  ResultAsync,
  err,
  errAsync,
  fromPromise,
  fromThrowable,
  ok,
  okAsync,
  safeTry,
} from "neverthrow";
export { P, match } from "ts-pattern";
