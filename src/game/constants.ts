import type { PieceRank, PlayerColor } from './types'

/** The official board is 9 columns wide and 8 rows deep. */
export const BOARD_ROWS = 8
export const BOARD_COLS = 9

/** Each player arranges their army within the three rows nearest their side. */
export const SETUP_ZONE_DEPTH = 3

/** 21 pieces into 27 cells: six cells in the setup zone stay empty. */
export const ARMY_SIZE = 21

/**
 * BLUE occupies the top of the board (rows 0-2), RED the bottom (rows 5-7).
 * A player wins a flag home run by landing their flag on the opponent's back
 * row and surviving one reply.
 */
export const HOME_ROW: Record<PlayerColor, number> = {
  BLUE: 0,
  RED: BOARD_ROWS - 1,
}

/** The row a player's flag must reach to declare a home run. */
export const TARGET_ROW: Record<PlayerColor, number> = {
  BLUE: HOME_ROW.RED,
  RED: HOME_ROW.BLUE,
}

/**
 * Games are capped so an online match cannot run forever. The official game has
 * no such limit; this is a draw condition, not a loss for either side.
 */
export const MAX_TURNS = 200

/**
 * The exact composition of an authentic 21-piece army.
 *
 * Note there are two Spies and six Privates, one of each officer rank, and no
 * bombs — bombs belong to Stratego, not Game of the Generals.
 */
export const ARMY_COMPOSITION: Readonly<Record<PieceRank, number>> = {
  FLAG: 1,
  SPY: 2,
  PRIVATE: 6,
  SERGEANT: 1,
  SECOND_LIEUTENANT: 1,
  FIRST_LIEUTENANT: 1,
  CAPTAIN: 1,
  MAJOR: 1,
  LIEUTENANT_COLONEL: 1,
  COLONEL: 1,
  ONE_STAR_GENERAL: 1,
  TWO_STAR_GENERAL: 1,
  THREE_STAR_GENERAL: 1,
  FOUR_STAR_GENERAL: 1,
  FIVE_STAR_GENERAL: 1,
}

/**
 * Ordering used to compare two officers. The Spy sits above the ladder for
 * display purposes only — its combat behaviour is special-cased and never
 * decided by this number (see `combat.ts`).
 */
export const RANK_STRENGTH: Readonly<Record<PieceRank, number>> = {
  FLAG: 0,
  PRIVATE: 1,
  SERGEANT: 2,
  SECOND_LIEUTENANT: 3,
  FIRST_LIEUTENANT: 4,
  CAPTAIN: 5,
  MAJOR: 6,
  LIEUTENANT_COLONEL: 7,
  COLONEL: 8,
  ONE_STAR_GENERAL: 9,
  TWO_STAR_GENERAL: 10,
  THREE_STAR_GENERAL: 11,
  FOUR_STAR_GENERAL: 12,
  FIVE_STAR_GENERAL: 13,
  SPY: 14,
}

/** Human-readable rank names, kept out of components so labels stay consistent. */
export const RANK_LABEL: Readonly<Record<PieceRank, string>> = {
  FLAG: 'Flag',
  PRIVATE: 'Private',
  SERGEANT: 'Sergeant',
  SECOND_LIEUTENANT: 'Second Lieutenant',
  FIRST_LIEUTENANT: 'First Lieutenant',
  CAPTAIN: 'Captain',
  MAJOR: 'Major',
  LIEUTENANT_COLONEL: 'Lieutenant Colonel',
  COLONEL: 'Colonel',
  ONE_STAR_GENERAL: 'One-Star General',
  TWO_STAR_GENERAL: 'Two-Star General',
  THREE_STAR_GENERAL: 'Three-Star General',
  FOUR_STAR_GENERAL: 'Four-Star General',
  FIVE_STAR_GENERAL: 'Five-Star General',
  SPY: 'Spy',
}

/** Compact labels for the board, where a cell is far too small for a full name. */
export const RANK_SHORT_LABEL: Readonly<Record<PieceRank, string>> = {
  FLAG: 'FLG',
  PRIVATE: 'PVT',
  SERGEANT: 'SGT',
  SECOND_LIEUTENANT: '2LT',
  FIRST_LIEUTENANT: '1LT',
  CAPTAIN: 'CPT',
  MAJOR: 'MAJ',
  LIEUTENANT_COLONEL: 'LTC',
  COLONEL: 'COL',
  ONE_STAR_GENERAL: '1SG',
  TWO_STAR_GENERAL: '2SG',
  THREE_STAR_GENERAL: '3SG',
  FOUR_STAR_GENERAL: '4SG',
  FIVE_STAR_GENERAL: '5SG',
  SPY: 'SPY',
}

/** All ranks, strongest first. Drives setup-tray ordering and test enumeration. */
export const ALL_RANKS: readonly PieceRank[] = (
  Object.keys(ARMY_COMPOSITION) as PieceRank[]
).sort((a, b) => RANK_STRENGTH[b] - RANK_STRENGTH[a])

export const OPPONENT: Readonly<Record<PlayerColor, PlayerColor>> = {
  RED: 'BLUE',
  BLUE: 'RED',
}
