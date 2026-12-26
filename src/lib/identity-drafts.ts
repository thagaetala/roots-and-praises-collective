import { addCulture, foldText, type PersonClan, type PersonCulture } from "@/lib/heritage-data";

/** One clan on a person's form: one the family has, or the name of one it doesn't have yet. */
export type ClanLink = {
  key: string;
  clanId: string;
  newName: string;
  type: string;
  justAdded?: boolean;
};

export const NEW_CLAN = "new";

export const toClanLinks = (clans: PersonClan[]): ClanLink[] =>
  clans.map((clan) => ({
    key: `${clan.clan_profile_id}-${clan.affiliation_type_code}`,
    clanId: clan.clan_profile_id,
    newName: "",
    type: clan.affiliation_type_code ?? "",
  }));

export const readClanLinks = (links: ClanLink[]) =>
  links.map((link) => ({
    ...(link.clanId === NEW_CLAN
      ? { clan_name: link.newName.trim() }
      : { clan_profile_id: link.clanId }),
    affiliation_type_code: link.type || null,
  }));

// Offered to save typing, never a fixed list: any wording can be added. The language is the one
// usually spoken, where there is one, and can be changed or taken off.
export const suggestedCultures: PersonCulture[] = [
  { affiliation_label: "Pedi / Sepedi", language_code: "nso" },
  { affiliation_label: "Tswana", language_code: "tn" },
  { affiliation_label: "Sotho", language_code: "st" },
  { affiliation_label: "Zulu", language_code: "zu" },
  { affiliation_label: "Xhosa", language_code: "xh" },
  { affiliation_label: "Ndebele", language_code: "nr" },
  { affiliation_label: "Swati", language_code: "ss" },
  { affiliation_label: "Venda", language_code: "ve" },
  { affiliation_label: "Tsonga", language_code: "ts" },
  { affiliation_label: "Khoe / Nama", language_code: null },
  { affiliation_label: "San", language_code: null },
  { affiliation_label: "Griqua", language_code: null },
  { affiliation_label: "Cape Malay", language_code: null },
  { affiliation_label: "Afrikaner", language_code: "af" },
  { affiliation_label: "South African Indian", language_code: null },
];

/** What was typed as a cultural identity, with its usual language when it is a known one. */
export const addTypedCulture = (cultures: PersonCulture[], typed: string) =>
  addCulture(
    cultures,
    suggestedCultures.find(
      (suggestion) => foldText(suggestion.affiliation_label) === foldText(typed.trim()),
    ) ?? { affiliation_label: typed, language_code: null },
  );
