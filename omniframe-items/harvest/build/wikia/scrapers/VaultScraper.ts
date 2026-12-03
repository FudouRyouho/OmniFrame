// [omniframe] Derivado de warframe-items/build/wikia/scrapers/VaultScraper.ts (commit 5056d7f30, MIT), reescrito:
// [omniframe] el selector de upstream ya no encuentra las tablas; el parseo vive en build/wikia/prime-vault.mjs.
import { get } from '../../network';
import type { VaultData } from '../../types/shared';
import { parsePrimeVault } from '../../../../build/wikia/prime-vault.mjs';

export default class VaultScraper {
  /**
   * Get (estimated) vault dates from wiki.
   * @returns vault data array
   */
  async scrape(): Promise<VaultData[]> {
    const html = await get('https://wiki.warframe.com/w/Prime_Vault', true, true);
    return parsePrimeVault(html as string);
  }
}
