import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryUploadForm, TimelineForm } from "@/components/workspace-forms";
import { PersonMemories } from "@/components/person-memories";
import { MemoriesSection } from "@/components/workspace/memories-section";
import { TimelineSection } from "@/components/workspace/timeline-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";
import type { Person } from "@/lib/heritage-data";

const backend = vi.hoisted(() => ({ rpc: vi.fn(), file: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: backend.rpc,
    from: () => ({ select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }),
    storage: { from: () => ({ upload: backend.file, remove: backend.file }) },
  },
}));

const names = {
  gogo: "Gogo Dineo",
  thabo: "Thabo",
  lerato: "Lerato",
  sipho: "Sipho",
  ayanda: "Ayanda",
};
const people = Object.entries(names).map(([id, full_name]) => ({
  id,
  full_name,
  birth_year: null,
  death_year: null,
  birth_sort_date: null,
  death_sort_date: null,
})) as Person[];
const person = (id: string) => people.find((candidate) => candidate.id === id) as Person;
const undated = {
  event_year: null,
  event_month: null,
  event_day: null,
  date_precision_code: "unknown",
};
const four = ["thabo", "lerato", "sipho", "ayanda"];
const data = {
  people,
  personPhotos: {},
  albums: [],
  memberProfiles: [],
  media: [
    {
      ...undated,
      id: "reunion",
      media_type: "photo",
      caption: "Reunion 1994",
      web_storage_path: "family/reunion.webp",
      signedUrl: "link:reunion",
      thumbUrl: null,
      person_ids: four,
    },
    {
      ...undated,
      id: "voice",
      media_type: "audio",
      caption: "The move",
      web_storage_path: "family/voice.mp3",
      signedUrl: "link:voice",
      thumbUrl: null,
      person_ids: ["thabo", "lerato"],
    },
  ],
  histories: [
    {
      id: "history",
      media_id: "voice",
      title: "How we left the farm",
      summary: "",
      created_by: "account",
      storyteller_person_id: "gogo",
      person_ids: ["thabo", "lerato"],
    },
  ],
  events: [
    {
      ...undated,
      id: "event",
      title: "Reunion",
      description: "",
      event_type: "milestone",
      location: "",
      sort_date: null,
      person_ids: ["thabo", "sipho"],
    },
  ],
} as unknown as FamilyWorkspace;

const show = (view: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{view}</QueryClientProvider>);
const chips = (inside: HTMLElement, label: string) =>
  within(within(inside).getByRole("list", { name: label }))
    .getAllByRole("button")
    .map((chip) => chip.getAttribute("aria-label"));
const profileOf = (...ids: (keyof typeof names)[]) => ids.map((id) => `See ${names[id]}'s profile`);

beforeEach(() => {
  backend.rpc.mockReset().mockResolvedValue({ data: "new-id", error: null });
  backend.file.mockReset().mockResolvedValue({ error: null });
});

describe("choosing several relatives", () => {
  const upload = (...files: File[]) => {
    const onSaved = vi.fn();
    show(
      <MemoryUploadForm
        familyId="family"
        people={people}
        albums={[]}
        files={files}
        onSaved={onSaved}
      />,
    );
    return onSaved;
  };
  const photo = new File(["photo"], "reunion.jpg", { type: "image/jpeg" });
  const recording = new File(["voice"], "gogo.mp3", { type: "audio/mpeg" });

  it("tags everyone ticked, found by searching or not, except those taken off again", async () => {
    const onSaved = upload(photo);
    for (const name of ["Thabo", "Lerato", "Gogo Dineo"])
      fireEvent.click(screen.getByRole("checkbox", { name }));
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "SIP" } });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sipho" }));
    // Enter in the search box must not save an unfinished form.
    expect(fireEvent.keyDown(search, { key: "Enter" })).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Take off Gogo Dineo" }));
    expect(screen.getByText("3 people chosen:")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save family memories" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_memory",
      expect.objectContaining({ p_person_ids: ["thabo", "lerato", "sipho"] }),
    );
  });

  it("sends the storyteller with the recording only, apart from the people tagged", async () => {
    const onSaved = upload(photo, recording);
    fireEvent.change(screen.getByLabelText("Who tells the story in the recording?"), {
      target: { value: "gogo" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Thabo" }));
    fireEvent.click(screen.getByRole("button", { name: "Save family memories" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    const [first, second] = backend.rpc.mock.calls.map(([, input]) => input as object);
    expect(first).toMatchObject({ p_media_type: "photo", p_person_ids: ["thabo"] });
    expect(first).not.toHaveProperty("p_storyteller_person_id");
    expect(second).toMatchObject({
      p_media_type: "audio",
      p_person_ids: ["thabo"],
      p_storyteller_person_id: "gogo",
    });
  });

  it("asks for no storyteller when there is no recording", () => {
    upload(photo);
    expect(screen.queryByLabelText(/Who tells/)).not.toBeInTheDocument();
  });

  it("tags several relatives on a timeline event", async () => {
    const onSaved = vi.fn();
    show(<TimelineForm familyId="family" people={people} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("What happened?"), { target: { value: "Reunion" } });
    fireEvent.click(screen.getByRole("radio", { name: "Not sure" }));
    for (const name of ["Thabo", "Sipho"]) fireEvent.click(screen.getByRole("checkbox", { name }));
    fireEvent.click(screen.getByRole("button", { name: "Add to the timeline" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_timeline_event",
      expect.objectContaining({ p_person_ids: ["thabo", "sipho"] }),
    );
  });
});

describe("tagged relatives on memories", () => {
  it("names all four people on the photo and the storyteller apart from those mentioned", () => {
    const onOpenPerson = vi.fn();
    show(
      <MemoriesSection
        data={data}
        permissions={permissionsFor("viewer")}
        albumId={undefined}
        onAlbumChange={() => {}}
        onOpen={() => {}}
        onOpenPerson={onOpenPerson}
      />,
    );
    const card = (text: string) => screen.getByText(text).closest("article") as HTMLElement;
    expect(chips(card("Reunion 1994"), "In this photo")).toEqual(
      profileOf("thabo", "lerato", "sipho", "ayanda"),
    );
    for (const recording of [card("The move"), card("How we left the farm")]) {
      expect(chips(recording, "Told by")).toEqual(profileOf("gogo"));
      expect(chips(recording, "Mentions")).toEqual(profileOf("thabo", "lerato"));
    }
    fireEvent.click(
      within(card("Reunion 1994")).getByRole("button", { name: "See Sipho's profile" }),
    );
    expect(onOpenPerson).toHaveBeenCalledWith("sipho");
  });

  it("names everyone who was part of a timeline event", () => {
    const onOpenPerson = vi.fn();
    show(
      <TimelineSection data={data} editable={false} onAdd={() => {}} onOpenPerson={onOpenPerson} />,
    );
    expect(chips(document.body, "Who was part of it")).toEqual(profileOf("thabo", "sipho"));
    fireEvent.click(screen.getByRole("button", { name: "See Thabo's profile" }));
    expect(onOpenPerson).toHaveBeenCalledWith("thabo");
  });
});

describe("photos and oral histories on a profile", () => {
  const profile = (id: string) =>
    show(<PersonMemories person={person(id)} data={data} onOpenPerson={() => {}} />);

  it.each(four)("shows the reunion photo to %s, who is in it", (id) => {
    profile(id);
    expect(screen.getByRole("button", { name: "See larger: Reunion 1994" })).toBeInTheDocument();
  });

  it("shows a storyteller the recording they told, and not as someone it mentions", () => {
    profile("gogo");
    expect(screen.getByText("Told this story")).toBeInTheDocument();
    expect(screen.queryByText("Mentioned in this story")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Photos" })).not.toBeInTheDocument();
    expect(chips(document.body, "Also mentions")).toEqual(profileOf("thabo", "lerato"));
  });

  it("shows someone mentioned the recording once, with who told it", () => {
    profile("thabo");
    expect(screen.getAllByText("How we left the farm")).toHaveLength(1);
    expect(screen.queryByText("The move")).not.toBeInTheDocument();
    expect(screen.getByText("Mentioned in this story")).toBeInTheDocument();
    expect(chips(document.body, "Told by")).toEqual(profileOf("gogo"));
    expect(chips(document.body, "Also mentions")).toEqual(profileOf("lerato"));
  });
});
