// MP-04e1: recognize only explicit gameplay-RPC rejections of the current match.
// A transport failure, generic HTTP 400 or a malformed body is not a match verdict.
export type MatchRpc = 'sprint' | 'coop' | 'chase';

export class MatchRejectedError extends Error {
  constructor(readonly rpc: MatchRpc) {
    super('Wedstrijd niet meer geldig volgens de server.');
    this.name = 'MatchRejectedError';
  }
}

export function matchRpcRejection(rpc: MatchRpc, status: number, detail: unknown): MatchRejectedError | undefined {
  if (status !== 400 || !detail || typeof detail !== 'object' || Array.isArray(detail)) return undefined;
  const d = detail as Record<string, unknown>;
  if (d.code !== 'P0001') return undefined;
  const rejected = rpc === 'sprint'
    ? d.message === 'Wedstrijd niet actief' || d.message === 'Geen deelnemer'
    : d.message === 'Invalid room';
  return rejected ? new MatchRejectedError(rpc) : undefined;
}
