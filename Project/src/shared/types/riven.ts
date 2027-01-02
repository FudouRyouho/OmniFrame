/**
 * @domain Shared / Riven
 * A Riven the player typed in, as it is saved (#200).
 */

/** Which coefficient table a Riven rolls from. */
export type RivenClass = 'rifle' | 'shotgun' | 'pistol' | 'archgun' | 'melee';

export interface RivenTrait {
  /** Id from `RIVEN_TRAITS`: it also names traits the engine has no token for. */
  trait: string;
  /**
   * Magnitude at rank 8, as the card writes it: percent, meters, seconds or hits.
   * A faction trait stores the percent it adds or takes (x1.55 is 55). The sign is not stored.
   */
  value: number;
  /** The negative line. */
  curse: boolean;
}

export interface SavedRiven {
  id: string;
  /** Weapon family as the wiki names it, e.g. "Furis". */
  weapon: string;
  polarity: string;
  /** Rank of the card, 0 to 8. */
  rank: number;
  traits: RivenTrait[];
}
