import type { Store } from "./profiles";

/**
 * Contacts (docs/BLACKBOX-OS-CONTACTS.md), personal part: the player's own address book, per profile, offline.
 * Relationship labels are for organizing only and carry no mechanical reputation. GM-shared contacts, portraits and
 * links to evidence, missions and notes need the sharing protocol and other sections, so they are not in this block.
 */
export const CONTACTS_PREFIX = "bb-os-contacts:";
export type ContactKind = "person" | "organization";
export const KINDS: { id: ContactKind; label: string }[] = [{ id: "person", label: "Person" }, { id: "organization", label: "Organization" }];

export interface Contact {
  id: string;
  kind: ContactKind;
  name: string;
  occupation: string;
  affiliation: string;
  /** How to reach them in the game world (a number, a handle, an address, a place to leave word). */
  reach: string;
  /** The player's own label for the relationship: "Ally", "Fixer", "Owes me". Organizing only. */
  relationship: string;
  location: string;
  notes: string;
  favorite: boolean;
  updated: number;
}
export type ContactBook = { version: 1; contacts: Contact[] };

export const contactsKey = (scope: string) => CONTACTS_PREFIX + scope;
export const emptyBook = (): ContactBook => ({ version: 1, contacts: [] });
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function loadContacts(store: Store, scope: string): ContactBook {
  try {
    const raw = JSON.parse(store.getItem(contactsKey(scope)) ?? "null") as Partial<ContactBook> | null;
    if (!raw || !Array.isArray(raw.contacts)) return emptyBook();
    return {
      version: 1,
      contacts: raw.contacts.filter((c) => c && typeof c.id === "string").map((c) => ({
        id: c.id, kind: c.kind === "organization" ? "organization" : "person", name: str(c.name), occupation: str(c.occupation),
        affiliation: str(c.affiliation), reach: str(c.reach), relationship: str(c.relationship), location: str(c.location),
        notes: str(c.notes), favorite: c.favorite === true, updated: Number(c.updated) || 0,
      })),
    };
  } catch {
    return emptyBook();
  }
}
export function saveContacts(store: Store, scope: string, b: ContactBook): boolean {
  try { store.setItem(contactsKey(scope), JSON.stringify(b)); return true; } catch { return false; }
}

let counter = 0;
export function addContact(b: ContactBook, kind: ContactKind = "person", now = Date.now()): Contact {
  const c: Contact = {
    id: `c${now.toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    kind, name: "", occupation: "", affiliation: "", reach: "", relationship: "", location: "", notes: "", favorite: false, updated: now,
  };
  b.contacts.unshift(c);
  return c;
}
export const deleteContact = (b: ContactBook, id: string) => { b.contacts = b.contacts.filter((c) => c.id !== id); };
export const contactName = (c: Contact) => c.name.trim() || "Unnamed contact";

export interface ContactFilter { query: string; relationship: string; favoritesOnly: boolean }
export function visibleContacts(b: ContactBook, f: ContactFilter): Contact[] {
  const q = f.query.trim().toLowerCase();
  return b.contacts
    .filter((c) => (!f.favoritesOnly || c.favorite) && (!f.relationship || c.relationship === f.relationship))
    .filter((c) => !q || [c.name, c.occupation, c.affiliation, c.reach, c.relationship, c.location, c.notes].some((v) => v.toLowerCase().includes(q)))
    .sort((a, z) => Number(z.favorite) - Number(a.favorite) || contactName(a).localeCompare(contactName(z)));
}
/** The labels the player has used so far, for the filter and for suggestions. */
export const relationshipLabels = (b: ContactBook) => [...new Set(b.contacts.map((c) => c.relationship.trim()).filter(Boolean))].sort((a, z) => a.localeCompare(z));

/** Dead Zone keeps a directory of people and settlements; the other eras an address book. Wording only. */
export const bookTitle = (era: string) => (era === "dead-zone" ? "Contacts and settlement directory" : "Address book");
