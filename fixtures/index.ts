import rawReferencePacket from './phase1-reference.scenario.json';
import { ScenarioPacketV1, validatePacket } from '../src/domain/contracts';

export function getReferenceScenarioPacket(): ScenarioPacketV1 {
  const result = validatePacket(
    rawReferencePacket,
    'fixtures/phase1-reference.scenario.json'
  );
  if (!result.ok) {
    const details = result.errors
      .map((e) => `${e.filePath}:${e.field} [${e.code}] ${e.message}`)
      .join('\n');
    throw new Error(`Bundled reference scenario failed validation:\n${details}`);
  }
  return result.packet;
}

export { rawReferencePacket };
