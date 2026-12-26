import { useRef } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { ChoiceOptions, controlClass, Field } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Choice } from "@/hooks/use-heritage-lookups";
import {
  addCulture,
  addSurnameVariants,
  clanLabel,
  foldText,
  type Clan,
  type PersonCulture,
} from "@/lib/heritage-data";
import { addTypedCulture, NEW_CLAN, suggestedCultures, type ClanLink } from "@/lib/identity-drafts";

/** A box for one more entry. Enter adds it, where it would otherwise save the whole form. */
function EntryAdder({
  id,
  label,
  value,
  placeholder,
  onChange,
  onAdd,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onAdd: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
      <Input
        id={id}
        ref={input}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          onAdd();
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-12 rounded-xl"
      />
      <Button
        type="button"
        variant="outline"
        className="h-12 rounded-xl"
        disabled={!value.trim()}
        aria-label={`Add: ${label}`}
        onClick={() => {
          onAdd();
          input.current?.focus();
        }}
      >
        <Plus /> Add
      </Button>
    </div>
  );
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mb-3 text-xs leading-5 text-muted-foreground">
      {children}
    </p>
  );
}

/** Every way a clan's surname has been written, each kept as its own entry. */
export function SurnameVariantsField({
  variants,
  typed,
  onVariantsChange,
  onTypedChange,
}: {
  variants: string[];
  /** Text not added yet; the form keeps it so saving doesn't lose it. */
  typed: string;
  onVariantsChange: (variants: string[]) => void;
  onTypedChange: (typed: string) => void;
}) {
  return (
    <fieldset className="min-w-0" aria-describedby="clan-variants-hint">
      <legend className="mb-2 text-sm font-medium leading-none">Surname variants</legend>
      <Hint id="clan-variants-hint">
        Every spelling your family has used, such as Mokoena and Mokwena.
      </Hint>
      {variants.length > 0 && (
        <ul aria-label="Surname variants added" className="mb-3 flex flex-wrap gap-2">
          {variants.map((variant) => (
            <li key={variant} className="max-w-full">
              <button
                type="button"
                onClick={() => onVariantsChange(variants.filter((other) => other !== variant))}
                aria-label={`Remove spelling ${variant}`}
                className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-2xl bg-primary px-3.5 py-1.5 text-left text-sm text-primary-foreground outline-hidden transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="min-w-0 wrap-anywhere">{variant}</span>
                <X className="size-4 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <EntryAdder
        id="clan-variant"
        label="Another spelling of the surname"
        value={typed}
        placeholder="Type one spelling"
        onChange={onTypedChange}
        onAdd={() => {
          onVariantsChange(addSurnameVariants(variants, typed));
          onTypedChange("");
        }}
      />
    </fieldset>
  );
}

/** The clans a person belongs to, through any number of family lines. */
export function ClanLinksField({
  clans,
  links,
  types,
  onChange,
}: {
  clans: Clan[];
  links: ClanLink[];
  types: Choice[];
  onChange: (links: ClanLink[]) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);
  const change = (key: string, part: Partial<ClanLink>) =>
    onChange(links.map((link) => (link.key === key ? { ...link, ...part } : link)));
  return (
    <fieldset className="min-w-0" aria-describedby="person-clans-hint">
      <legend className="mb-2 text-sm font-medium leading-none">Clans</legend>
      <Hint id="person-clans-hint">
        Add every clan they belong to: their father’s, their mother’s, or one joined by marriage or
        adoption.
      </Hint>
      {links.length > 0 && (
        <ul className="mb-3 space-y-3">
          {links.map((link, index) => {
            const id = `person-clan-${index + 1}`;
            const clan = clans.find((item) => item.id === link.clanId);
            const name = clan ? clanLabel(clan) : link.newName.trim() || `clan ${index + 1}`;
            return (
              <li key={link.key}>
                <div
                  role="group"
                  aria-label={`Clan ${index + 1}`}
                  className="space-y-3 rounded-xl border border-border bg-card p-3"
                >
                  {clans.length > 0 && (
                    <Field label="Clan" htmlFor={id}>
                      <select
                        id={id}
                        value={link.clanId}
                        autoFocus={Boolean(link.justAdded)}
                        onChange={(event) => change(link.key, { clanId: event.target.value })}
                        required
                        className={controlClass}
                      >
                        <option value="">Choose a clan</option>
                        {clans.map((item) => (
                          <option key={item.id} value={item.id}>
                            {clanLabel(item)}
                          </option>
                        ))}
                        <option value={NEW_CLAN}>A clan that is not listed yet</option>
                      </select>
                    </Field>
                  )}
                  {link.clanId === NEW_CLAN && (
                    <Field
                      label="Clan name"
                      htmlFor={`${id}-name`}
                      hint="It is added to your family’s clans, where you can fill in the rest."
                    >
                      <Input
                        id={`${id}-name`}
                        value={link.newName}
                        autoFocus={clans.length > 0 || Boolean(link.justAdded)}
                        onChange={(event) => change(link.key, { newName: event.target.value })}
                        required
                        className="h-12 rounded-xl"
                      />
                    </Field>
                  )}
                  <Field label="How they belong" htmlFor={`${id}-type`}>
                    <select
                      id={`${id}-type`}
                      value={link.type}
                      onChange={(event) => change(link.key, { type: event.target.value })}
                      className={controlClass}
                    >
                      <option value="">Not sure or not said</option>
                      <ChoiceOptions choices={types} selected={link.type} />
                    </select>
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 rounded-xl"
                    aria-label={`Take off ${name}`}
                    onClick={() => {
                      onChange(links.filter((other) => other.key !== link.key));
                      addButton.current?.focus();
                    }}
                  >
                    <Trash2 /> Take off
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="h-12 w-full rounded-xl"
        onClick={() =>
          onChange([
            ...links,
            {
              key: crypto.randomUUID(),
              clanId: clans.length ? "" : NEW_CLAN,
              newName: "",
              type: "",
              justAdded: true,
            },
          ])
        }
      >
        <Plus /> {links.length ? "Add another clan" : "Add a clan"}
      </Button>
    </fieldset>
  );
}

/** Any number of cultural identities in the family's own words, each with an optional language. */
export function CulturalIdentitiesField({
  cultures,
  typed,
  languages,
  onCulturesChange,
  onTypedChange,
}: {
  cultures: PersonCulture[];
  /** Text not added yet; the form keeps it so saving doesn't lose it. */
  typed: string;
  languages: Choice[];
  onCulturesChange: (cultures: PersonCulture[]) => void;
  onTypedChange: (typed: string) => void;
}) {
  const chosen = new Set(cultures.map((culture) => foldText(culture.affiliation_label)));
  const suggestions = suggestedCultures.filter(
    ({ affiliation_label: label }) =>
      !chosen.has(foldText(label)) && foldText(label).includes(foldText(typed.trim())),
  );
  return (
    <fieldset className="min-w-0" aria-describedby="person-cultures-hint">
      <legend className="mb-2 text-sm font-medium leading-none">Cultural identity</legend>
      <Hint id="person-cultures-hint">
        Add as many as feel right, in your own words, or leave this empty.
      </Hint>
      {cultures.length > 0 && (
        <ul aria-label="Cultural identities added" className="mb-3 space-y-2">
          {cultures.map((culture) => {
            const label = culture.affiliation_label;
            return (
              <li
                key={label}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
              >
                <span className="col-start-1 row-start-1 min-w-0 wrap-anywhere text-sm font-semibold">
                  {label}
                </span>
                <select
                  aria-label={`Language for ${label} (optional)`}
                  value={culture.language_code ?? ""}
                  onChange={(event) =>
                    onCulturesChange(
                      cultures.map((other) =>
                        other === culture
                          ? { ...other, language_code: event.target.value || null }
                          : other,
                      ),
                    )
                  }
                  className={`${controlClass} col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1`}
                >
                  <option value="">No language</option>
                  <ChoiceOptions choices={languages} selected={culture.language_code ?? ""} />
                </select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="col-start-2 row-start-1 size-11 rounded-xl sm:col-start-3"
                  aria-label={`Take off ${label}`}
                  onClick={() => onCulturesChange(cultures.filter((other) => other !== culture))}
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <EntryAdder
        id="person-culture"
        label="A cultural identity in your own words"
        value={typed}
        placeholder="Type any name"
        onChange={onTypedChange}
        onAdd={() => {
          onCulturesChange(addTypedCulture(cultures, typed));
          onTypedChange("");
        }}
      />
      {suggestions.length > 0 && (
        <ul aria-label="Suggestions" className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <li key={suggestion.affiliation_label}>
              <button
                type="button"
                onClick={() => {
                  onCulturesChange(addCulture(cultures, suggestion));
                  onTypedChange("");
                }}
                aria-label={`Add ${suggestion.affiliation_label}`}
                className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl border border-border bg-secondary/60 px-3 py-1.5 text-sm text-foreground outline-hidden transition hover:border-primary/50 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-4 text-primary" /> {suggestion.affiliation_label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
