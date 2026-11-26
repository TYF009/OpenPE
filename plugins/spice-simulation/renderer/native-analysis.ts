import { api } from '../../../lib/bridge';
import type { TransientConfig } from '../domain/spice';
export type MeasurementContext = {
  receipt: string;
  source: string;
  fileId: string;
  config: TransientConfig;
};
export async function queryNativeEvidence(
  context: MeasurementContext,
  request: object,
  signal: AbortSignal,
) {
  const response = await api('simulation/measure', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      source: context.source,
      fileId: context.fileId,
      config: context.config,
      measurementReceipt: context.receipt,
      request,
    }),
  });
  const result = await response.json();
  signal.throwIfAborted();
  return result;
}
