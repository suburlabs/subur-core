// The summary's fixed periods and thresholds, without query code: screens import them as well as the data layer.

/** The weeks the summary covers, the current one included. */
export const SUMMARY_WEEKS = 12
/** Below this many contacts in the period the channel-to-outcome flows say nothing, so they are not given. */
export const SANKEY_MIN = 10
export const ACTIVITY_LIMIT = 5
/** The most cards the agenda's board shows: the most recent ones. */
export const BOARD_LIMIT = 200
/** The most contacts the calendar's «Sense data» list shows: the most recent ones. */
export const UNDATED_LIMIT = 50
/** The board's won and lost columns hold the contacts closed in this many days, today included. */
export const BOARD_CLOSED_DAYS = 90

/** The shortest password a person may set: the account screen checks it first and the users collection enforces it. */
export const PASSWORD_MIN_LENGTH = 10
