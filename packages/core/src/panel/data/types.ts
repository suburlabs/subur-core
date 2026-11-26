/** What an invitation answers: the email went out, or it did not and the owner passes the link on. */
export type InviteResult = { sent: true } | { link: string; sent: false }
