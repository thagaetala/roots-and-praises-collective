import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonForm, TimelineForm } from "@/components/workspace-forms";
import type { Person } from "@/lib/heritage-data";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({ data: undefined }),
}));
const other = {
  id: "gogo",
  full_name: "Dineo Molefe",
  surname: "Molefe",
  birth_year: 1930,
  birth_month: null,
  birth_day: null,
  birth_precision_code: "decade",
  death_year: null,
  death_month: null,
  death_day: null,
  death_precision_code: "unknown",
  is_living: false,
  clans: [],
  cultures: [],
} as unknown as Person;
const showPerson = (people: Person[] = [], person?: Person) => {
  const saved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonForm
        familyId="family"
        familyCountry="ZA"
        people={people}
        clans={[]}
        {...(person ? { person } : {})}
        onSaved={saved}
      />
    </QueryClientProvider>,
  );
  if (!person)
    fireEvent.change(screen.getByLabelText("First & middle name(s)"), {
      target: { value: "Dineo Molefe" },
    });
  return saved;
};
const birth = () => within(screen.getByRole("group", { name: "Birth date" }));
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: "person", error: null });
});

describe("approximate birth dates", () => {
  it("saves an ancestor born in the 1930s, without making up a day", async () => {
    const saved = showPerson();
    fireEvent.click(screen.getByLabelText("This person has passed away"));
    fireEvent.click(birth().getByRole("radio", { name: /Around a decade/ }));
    fireEvent.change(birth().getByLabelText("Decade"), { target: { value: "1930" } });
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          birth_year: 1930,
          birth_month: null,
          birth_day: null,
          birth_precision_code: "decade",
          is_living: false,
        }),
      }),
    );
  });
  it("saves a circa date with an explicit minor choice", async () => {
    const saved = showPerson();
    fireEvent.click(birth().getByRole("radio", { name: /Year or approximate/ }));
    fireEvent.change(birth().getByLabelText("Year"), { target: { value: "2015" } });
    fireEvent.click(birth().getByLabelText("Around this year, not certain"));
    fireEvent.click(screen.getByRole("radio", { name: "Minor (<18)" }));
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          birth_year: 2015,
          birth_precision_code: "circa",
          minor_override: true,
        }),
      }),
    );
  });
  it("waits for confirmation of a similar name, then saves a separate new person", async () => {
    const saved = showPerson([other]);
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    expect(rpc).not.toHaveBeenCalled();
    expect(screen.getByRole("group", { name: "Is Dineo Molefe someone new?" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Yes, add as a new person" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty("p_person_id");
  });
  it("never saves a death date for someone marked living", async () => {
    const saved = showPerson();
    fireEvent.click(screen.getByLabelText("This person has passed away"));
    const died = within(screen.getByRole("group", { name: "Date of passing" }));
    fireEvent.click(died.getByRole("radio", { name: /Year or approximate/ }));
    fireEvent.change(died.getByLabelText("Year"), { target: { value: "2000" } });
    fireEvent.click(screen.getByLabelText("This person has passed away"));
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          is_living: true,
          death_year: null,
          death_month: null,
          death_day: null,
          death_precision_code: "unknown",
        }),
      }),
    );
  });
  it("keeps a partly known birth date when editing the person's story", async () => {
    const saved = showPerson([other], other);
    fireEvent.change(screen.getByLabelText("Their story"), { target: { value: "Remembered" } });
    fireEvent.click(screen.getByRole("button", { name: "Save family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person_id: "gogo",
        p_person: expect.objectContaining({ birth_year: 1930, birth_precision_code: "decade" }),
      }),
    );
  });
  it("counts an exact date automatically and refuses impossible days", async () => {
    showPerson();
    fireEvent.click(birth().getByRole("radio", { name: "Exact date" }));
    fireEvent.change(birth().getByLabelText("Year"), { target: { value: "1942" } });
    fireEvent.change(birth().getByLabelText("Month"), { target: { value: "2" } });
    fireEvent.change(birth().getByLabelText("Day"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    expect(screen.getByRole("alert")).toHaveTextContent("days 1 to 28");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("timeline dates", () => {
  const show = () => {
    const saved = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TimelineForm familyId="family" people={[]} onSaved={saved} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("What happened?"), { target: { value: "Moved home" } });
    return saved;
  };
  it("saves a year-only event", async () => {
    const saved = show();
    fireEvent.click(screen.getByRole("radio", { name: /Year or approximate/ }));
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "1942" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the timeline" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_timeline_event",
      expect.objectContaining({ p_event_year: 1942, p_date_precision: "year" }),
    );
    expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty("p_event_date");
  });
  it("saves an undated event without requiring a made-up date", async () => {
    const saved = show();
    fireEvent.click(screen.getByRole("radio", { name: "Not sure" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to the timeline" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith(
      "save_timeline_event",
      expect.objectContaining({ p_date_precision: "unknown" }),
    );
  });
});

describe("person name fields", () => {
  it("initialises a legacy record with clean given names and preserves married surname on save", async () => {
    const saved = showPerson([], {
      ...other,
      full_name: "Jane Meja Mabulana",
      surname: "Mabulana",
      married_surname: "Thobejane",
    });
    expect(screen.getByLabelText("First & middle name(s)")).toHaveValue("Jane Meja");
    expect(screen.getByLabelText("Birth / Maiden surname")).toHaveValue("Mabulana");
    expect(screen.getByLabelText("Married surname (optional)")).toHaveValue("Thobejane");
    fireEvent.click(screen.getByRole("button", { name: "Save family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          full_name: "Jane Meja",
          surname: "Mabulana",
          married_surname: "Thobejane",
        }),
      }),
    );
  });
  it("never shows or saves a married surname inside the first and middle names", async () => {
    const saved = showPerson([], {
      ...other,
      full_name: "Meja Jane Thobejane",
      surname: "Mabulana",
      married_surname: "Thobejane",
    });
    const names = screen.getByLabelText("First & middle name(s)");
    expect(names).toHaveValue("Meja Jane");
    expect(screen.getByLabelText("Birth / Maiden surname")).toHaveValue("Mabulana");
    expect(screen.getByLabelText("Married surname (optional)")).toHaveValue("Thobejane");
    fireEvent.change(names, { target: { value: "Meja Jane Thobejane" } });
    expect(screen.getByText(/Shown on tree as: Meja Jane Mabulana \(/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          full_name: "Meja Jane",
          surname: "Mabulana",
          married_surname: "Thobejane",
        }),
      }),
    );
  });
  it("saves only first and middle names when a trailing surname was typed", async () => {
    const saved = showPerson();
    fireEvent.change(screen.getByLabelText("First & middle name(s)"), {
      target: { value: "Jane Meja Mabulana" },
    });
    fireEvent.change(screen.getByLabelText("Birth / Maiden surname"), {
      target: { value: "Mabulana" },
    });
    fireEvent.change(screen.getByLabelText("Married surname (optional)"), {
      target: { value: "Thobejane" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add family member" }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith(
      "save_person",
      expect.objectContaining({
        p_person: expect.objectContaining({
          full_name: "Jane Meja",
          surname: "Mabulana",
          married_surname: "Thobejane",
        }),
      }),
    );
  });
});

describe("a relative's cellphone number", () => {
  const phone = () => screen.queryByLabelText("Cellphone / WhatsApp number (optional)");
  const savedPhone = () => rpc.mock.calls[0]?.[1].p_person.phone_number;
  const save = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  it("saves the number of someone living", async () => {
    const saved = showPerson();
    fireEvent.change(phone() as HTMLElement, { target: { value: " 071 370 4395 " } });
    save("Add family member");
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(savedPhone()).toBe("071 370 4395");
  });
  it("hides the number of someone who has passed away and says it will be removed", async () => {
    const saved = showPerson([], { ...other, is_living: true, phone_number: "071 370 4395" });
    expect(phone()).toHaveValue("071 370 4395");
    fireEvent.click(screen.getByLabelText("This person has passed away"));
    expect(phone()).not.toBeInTheDocument();
    expect(screen.getByText(/number will be removed when you save/)).toBeVisible();
    save("Save family member");
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(savedPhone()).toBe("");
  });
  it("asks for a full number instead of saving one that can't be rung", () => {
    showPerson();
    fireEvent.change(phone() as HTMLElement, { target: { value: "071 370" } });
    save("Add family member");
    expect(screen.getByRole("alert")).toHaveTextContent(/Check the cellphone number/);
    expect(rpc).not.toHaveBeenCalled();
  });
});
