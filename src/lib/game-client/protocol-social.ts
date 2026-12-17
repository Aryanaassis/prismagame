/** Tipos do correio e dos amigos, como o servidor os manda (spec 076). */
/** Correio (spec 076): a carta como o servidor a guarda; só texto. */
export interface LetterData {
  readonly id: number;
  readonly fromId: string | null;
  readonly fromName: string;
  readonly subject: string;
  readonly body: string;
  readonly sentAt: number;
  readonly readAt: number | null;
}

export interface MailboxData {
  readonly letters: readonly LetterData[];
  readonly unread: number;
}

/** Amigo ou pedido; do outro, só o nome e se está conectado (estudo 34 §2.3). */
export interface FriendData {
  readonly characterId: string;
  readonly name: string;
  readonly online: boolean;
  readonly status: 'FRIEND' | 'INCOMING' | 'OUTGOING';
}

export interface FriendsData {
  readonly friends: readonly FriendData[];
  readonly blocked: readonly { readonly characterId: string; readonly name: string }[];
}
