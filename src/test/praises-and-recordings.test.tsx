import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OralHistoryForm, type OralHistory } from "@/components/oral-history-form";
import { PraiseForm, type Praise } from "@/components/praise-form";
import { MemoryUploadForm } from "@/components/workspace-forms";
import { MemoriesSection } from "@/components/workspace/memories-section";
import { PraiseCard } from "@/components/workspace/praise-card";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { noLookups } from "@/hooks/use-heritage-lookups";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import { pairStanzas } from "@/lib/heritage-data";
import { permissionsFor } from "@/lib/heritage-permissions";

const backend = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
  single: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: backend.rpc,
    from: () => ({
      update: backend.update,
      select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
    }),
    storage: { from: () => ({ upload: backend.upload, remove: backend.remove }) },
  },
}));

const lookups = {
  ...noLookups,
  languages: [
    { code: "st", label: "Sesotho", is_active: true },
    { code: "zu", label: "isiZulu", is_active: true },
    { code: "other", label: "Another language", is_active: true },
  ],
  source_types: [
    { code: "documented", label: "Documented record", is_active: true },
    { code: "oral_tradition", label: "Oral tradition", is_active: true },
    { code: "family_memory", label: "Family memory", is_active: true },
  ],
};
const data = {
  people: [
    { id: "elder", full_name: "Gogo Dineo", clans: [], cultures: [] },
    { id: "mentioned", full_name: "Thabo", clans: [], cultures: [] },
  ],
  personPhotos: {},
  memberProfiles: [],
  albums: [],
  clans: [{ id: "clan", clan_name: "Bakoena", clan_branch: "", surname_variants: [] }],
  media: [
    {
      id: "recording",
      media_type: "audio",
      caption: "Voice note",
      web_storage_path: "family/note.mp3",
      signedUrl: "https://example.test/note.mp3",
      person_ids: ["mentioned"],
    },
  ],
  histories: [
    {
      id: "history",
      title: "Our move",
      media_id: "recording",
      summary: "They moved together.",
      transcript: "Original words",
      language_code: "st",
      source_type_code: "oral_tradition",
      recorded_location: "Polokwane",
      storyteller_person_id: "elder",
      person_ids: ["mentioned"],
      created_by: "account",
    },
  ],
} as unknown as FamilyWorkspace;
const praise = {
  id: "praise",
  title: "Dithoko",
  poetry_type: "dithoko",
  vernacular_text: "Ke Mokoena\nWa kwena\n\nKe wa noka",
  translation_text: "I am Mokoena\nOf the crocodile\n\nI am of the river",
  language_code: "st",
  source_type_code: "oral_tradition",
  clan_profile_id: "clan",
  reciter_person_id: "elder",
  reciter_label: null,
  audio_media_id: "recording",
} as Praise;
const history = data.histories[0] as OralHistory;
const soundFile = new File(["voice"], "voice.m4a", { type: "audio/mp4" });
const show = (element: ReactElement) => {
  const client = new QueryClient();
  client.setQueryData(["heritage-lookups"], lookups);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
};
beforeEach(() => {
  vi.resetAllMocks();
  backend.rpc.mockResolvedValue({ data: "id", error: null });
  backend.upload.mockResolvedValue({ error: null });
  backend.remove.mockResolvedValue({ error: null });
  backend.single.mockResolvedValue({ data: { id: "history" }, error: null });
  backend.update.mockImplementation(() => ({
    eq: () => ({ select: () => ({ single: backend.single }) }),
  }));
  URL.createObjectURL = vi.fn(() => "blob:local");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("praises with translations and recitations", () => {
  it("saves language, source, clan, external elder, original words and translation with a new recording", async () => {
    const onSaved = vi.fn();
    show(<PraiseForm familyId="family" data={data} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("A name for these words"), {
      target: { value: "New Dithoko" },
    });
    fireEvent.change(screen.getByLabelText("Tradition"), { target: { value: "dithoko" } });
    fireEvent.change(screen.getByLabelText("Language"), { target: { value: "st" } });
    fireEvent.change(screen.getByLabelText("Where the words come from"), {
      target: { value: "oral_tradition" },
    });
    fireEvent.change(screen.getByLabelText("Clan (optional)"), { target: { value: "clan" } });
    fireEvent.change(screen.getByLabelText("The words, as they are recited"), {
      target: { value: "Original words" },
    });
    fireEvent.change(screen.getByLabelText("Translation (optional)"), {
      target: { value: "Translated words" },
    });
    // A previously chosen tree person must not accompany an external elder.
    fireEvent.click(screen.getByRole("radio", { name: "Someone in our tree" }));
    fireEvent.change(screen.getByLabelText("Who recited it"), { target: { value: "elder" } });
    fireEvent.click(screen.getByRole("radio", { name: "An elder not in our tree" }));
    fireEvent.change(screen.getByLabelText("Name of the elder"), {
      target: { value: "Ntate Mokoena" },
    });
    fireEvent.change(screen.getByLabelText("Choose a sound file of the recitation"), {
      target: { files: [soundFile] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Keep these words" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith("save_praise", {
      p_family_id: "family",
      p_praise: {
        title: "New Dithoko",
        poetry_type: "dithoko",
        vernacular_text: "Original words",
        translation_text: "Translated words",
        language_code: "st",
        source_type_code: "oral_tradition",
        clan_profile_id: "clan",
        reciter_person_id: null,
        reciter_label: "Ntate Mokoena",
        audio_media_id: null,
      },
      p_recitation: {
        storage_path: backend.upload.mock.calls[0]?.[0],
        mime_type: "audio/mp4",
        file_size_bytes: soundFile.size,
      },
    });
    expect(backend.remove).not.toHaveBeenCalled();
  });

  it("editing keeps every detail and the existing recording, with no upload", async () => {
    const onSaved = vi.fn();
    show(<PraiseForm familyId="family" data={data} praise={praise} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("A name for these words"), {
      target: { value: "Edited Dithoko" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith("save_praise", {
      p_family_id: "family",
      p_praise_id: "praise",
      p_praise: {
        title: "Edited Dithoko",
        poetry_type: "dithoko",
        vernacular_text: praise.vernacular_text,
        translation_text: praise.translation_text,
        language_code: "st",
        source_type_code: "oral_tradition",
        clan_profile_id: "clan",
        reciter_person_id: "elder",
        reciter_label: null,
        audio_media_id: "recording",
      },
    });
    expect(backend.upload).not.toHaveBeenCalled();
  });

  it("a refused praise removes the uploaded recording and leaves the form open", async () => {
    backend.rpc.mockResolvedValue({ error: { message: "refused" } });
    const onSaved = vi.fn();
    show(<PraiseForm familyId="family" data={data} praise={praise} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: "Take off" }));
    fireEvent.change(screen.getByLabelText("Choose a sound file of the recitation"), {
      target: { files: [soundFile] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("couldn't save"));
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("offers an existing family recording and can take it off without deleting it", async () => {
    const onSaved = vi.fn();
    show(
      <PraiseForm
        familyId="family"
        data={data}
        praise={{ ...praise, audio_media_id: null }}
        onSaved={onSaved}
      />,
    );
    fireEvent.change(screen.getByLabelText("Use a recording your family already keeps"), {
      target: { value: "recording" },
    });
    expect(screen.getByLabelText("Play the recitation")).toHaveAttribute(
      "src",
      data.media[0]?.signedUrl,
    );
    fireEvent.click(screen.getByRole("button", { name: "Take off" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_praise",
      expect.objectContaining({ p_praise: expect.objectContaining({ audio_media_id: null }) }),
    );
    expect(backend.remove).not.toHaveBeenCalled();
  });

  it("refuses a document instead of a recording", async () => {
    show(<PraiseForm familyId="family" data={data} onSaved={() => {}} />);
    fireEvent.change(screen.getByLabelText("Choose a sound file of the recitation"), {
      target: { files: [new File(["pdf"], "doc.pdf", { type: "application/pdf" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Please choose a sound file");
    expect(screen.queryByLabelText("Play the recitation")).not.toBeInTheDocument();
  });

  it("shows original stanzas first, toggleable parallel translations, attribution and playable audio to a Viewer", () => {
    const onOpen = vi.fn();
    show(<PraiseCard praise={praise} data={data} onOpenPerson={onOpen} />);
    expect(screen.getByText("Sesotho")).toBeInTheDocument();
    expect(screen.getByText("Oral tradition")).toBeInTheDocument();
    expect(screen.getByText("Clan: Bakoena")).toBeInTheDocument();
    expect(screen.getByText(/Ke Mokoena/)).toBeInTheDocument();
    expect(screen.queryByText(/I am Mokoena/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Play recitation: Dithoko")).toHaveAttribute(
      "src",
      data.media[0]?.signedUrl,
    );
    fireEvent.click(screen.getByRole("button", { name: "See Gogo Dineo's profile" }));
    expect(onOpen).toHaveBeenCalledWith("elder");
    fireEvent.click(screen.getByRole("button", { name: "Show translation" }));
    expect(screen.getByText(/I am Mokoena/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide translation" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide translation" }));
    expect(screen.queryByText(/I am Mokoena/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
  });

  it("keeps a whole translation together when it doesn't divide into the same stanzas", () => {
    expect(pairStanzas("One\n\nTwo", "First\n\nSecond")).toEqual([
      { original: ["One"], translated: ["First"] },
      { original: ["Two"], translated: ["Second"] },
    ]);
    expect(pairStanzas("One\n\nTwo", "Meaning of both")).toEqual([
      { original: ["One", "Two"], translated: ["Meaning of both"] },
    ]);
  });
});

describe("oral history editing", () => {
  it("saves only recording details, keeping media and mentioned relatives alone", async () => {
    const onSaved = vi.fn();
    show(<OralHistoryForm history={history} people={data.people} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Summary (optional)"), {
      target: { value: "New summary" },
    });
    fireEvent.change(screen.getByLabelText("Transcript (optional)"), {
      target: { value: "New transcript" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.update).toHaveBeenCalledWith({
      title: "Our move",
      summary: "New summary",
      transcript: "New transcript",
      language_code: "st",
      source_type_code: "oral_tradition",
      recorded_location: "Polokwane",
      storyteller_person_id: "elder",
    });
    expect(backend.rpc).not.toHaveBeenCalled();
    expect(backend.upload).not.toHaveBeenCalled();
  });
  it("doesn't claim a refused edit was saved", async () => {
    backend.single.mockResolvedValue({ error: { message: "refused" } });
    const onSaved = vi.fn();
    show(<OralHistoryForm history={history} people={data.people} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("couldn't save"));
    expect(onSaved).not.toHaveBeenCalled();
  });
  it.each(["owner", "editor", "viewer"] as const)(
    "gives %s the right controls, and lets everyone read a transcript",
    (role) => {
      const onOpen = vi.fn();
      show(
        <MemoriesSection
          data={data}
          permissions={permissionsFor(role)}
          albumId={undefined}
          onAlbumChange={() => {}}
          onOpen={onOpen}
          onOpenPerson={() => {}}
        />,
      );
      const edit = screen.queryByRole("button", { name: "Edit recording details: Our move" });
      expect(screen.queryAllByRole("button", { name: "Record a voice story" })).toHaveLength(
        role === "viewer" ? 0 : 1,
      );
      if (role === "viewer") expect(edit).not.toBeInTheDocument();
      else {
        expect(edit).toBeInTheDocument();
        if (edit) fireEvent.click(edit);
        expect(onOpen).toHaveBeenCalledWith({ mode: "history", history });
      }
      expect(screen.getByText("Original words")).not.toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Read the transcript" }));
      expect(screen.getByText("Original words")).toBeVisible();
      expect(screen.getByText(/recorded at Polokwane/)).toBeInTheDocument();
    },
  );
  it("uploads separate summary, transcript, language, source and location with the recording", async () => {
    const onSaved = vi.fn();
    show(
      <MemoryUploadForm
        familyId="family"
        people={data.people}
        albums={[]}
        files={[soundFile]}
        onSaved={onSaved}
      />,
    );
    for (const [label, value] of [
      ["Summary (optional)", "Summary"],
      ["Transcript (optional)", "Transcript"],
      ["Language spoken", "st"],
      ["Where the story comes from", "documented"],
      ["Where it was recorded (optional)", "Qwaqwa"],
    ])
      fireEvent.change(screen.getByLabelText(label as string), { target: { value } });
    fireEvent.change(screen.getByLabelText("Who tells the story in the recording?"), {
      target: { value: "elder" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Thabo" }));
    fireEvent.click(screen.getByRole("button", { name: "Save family memories" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_memory",
      expect.objectContaining({
        p_storyteller_person_id: "elder",
        p_person_ids: ["mentioned"],
        p_history: {
          summary: "Summary",
          transcript: "Transcript",
          language_code: "st",
          source_type_code: "documented",
          recorded_location: "Qwaqwa",
        },
      }),
    );
  });
});

describe("recording an elder's voice", () => {
  const microphone = () => {
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    class Recorder {
      static isTypeSupported = (type: string) => type.startsWith("audio/mp4");
      pause() {
        this.state = "paused";
      }
      resume() {
        this.state = "recording";
      }
      mimeType = "audio/mp4";
      state = "inactive";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["voice"], { type: this.mimeType }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", Recorder);
    return { track, getUserMedia };
  };
  it("asks for the microphone only when recording starts, and stops listening with a playable file", async () => {
    const { track, getUserMedia } = microphone();
    const recorded = vi.fn();
    const { result } = renderHook(() => useVoiceRecorder(recorded));
    expect(getUserMedia).not.toHaveBeenCalled();
    act(() => result.current.start());
    await waitFor(() => expect(result.current.state).toBe("recording"));
    act(() => result.current.stop());
    expect(track.stop).toHaveBeenCalledOnce();
    expect(recorded.mock.calls[0]?.[0]).toMatchObject({
      name: "recitation.m4a",
      type: "audio/mp4",
    });
    expect(result.current.state).toBe("idle");
  });
  it("gives back the microphone when the form is closed, without saving", async () => {
    const { track } = microphone();
    const recorded = vi.fn();
    const { result, unmount } = renderHook(() => useVoiceRecorder(recorded));
    act(() => result.current.start());
    await waitFor(() => expect(result.current.state).toBe("recording"));
    unmount();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(recorded).not.toHaveBeenCalled();
  });
  it("counts only the time spent recording, and records on after a pause", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    try {
      microphone();
      const recorded = vi.fn();
      const { result } = renderHook(() => useVoiceRecorder(recorded));
      await act(async () => result.current.start());
      act(() => void vi.advanceTimersByTime(5000));
      act(() => result.current.pause());
      act(() => void vi.advanceTimersByTime(60_000));
      expect([result.current.state, result.current.seconds]).toEqual(["paused", 5]);
      act(() => result.current.resume());
      act(() => void vi.advanceTimersByTime(3000));
      expect([result.current.state, result.current.seconds]).toEqual(["recording", 8]);
      act(() => result.current.stop());
      expect(recorded).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  const recordStory = async (onSaved: () => void) => {
    microphone();
    show(
      <MemoryUploadForm
        recording
        familyId="family"
        people={data.people}
        albums={[]}
        onSaved={onSaved}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
    fireEvent.click(await screen.findByRole("button", { name: "Finished" }));
    expect(screen.getByRole("button", { name: "Listen back" })).toBeInTheDocument();
    expect(backend.upload).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Who tells the story in the recording?"), {
      target: { value: "elder" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save this voice story" }));
  };

  it("saves a voice story recorded in the app as an oral history", async () => {
    const onSaved = vi.fn();
    await recordStory(onSaved);
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.upload.mock.calls[0]?.[0]).toMatch(/^family\/.+voice-story\.m4a$/);
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_memory",
      expect.objectContaining({
        p_media_type: "audio",
        p_mime_type: "audio/mp4",
        p_storyteller_person_id: "elder",
      }),
    );
  });

  it("keeps the recording in the open form when saving fails", async () => {
    backend.upload.mockResolvedValue({ error: { message: "offline" } });
    const onSaved = vi.fn();
    await recordStory(onSaved);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("it is still here"));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Listen back" })).toBeInTheDocument();
  });

  it("asks before deleting a recording to start again", async () => {
    await recordStory(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Record again" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.getByRole("button", { name: "Listen back" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete it" }));
    expect(screen.getByRole("button", { name: "Start recording" })).toBeInTheDocument();
  });

  it("explains how to allow a blocked microphone, and what to do instead", async () => {
    const { getUserMedia } = microphone();
    getUserMedia.mockRejectedValue(new DOMException("refused", "NotAllowedError"));
    show(<PraiseForm familyId="family" data={data} onSaved={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /allow the microphone.*You can also choose a sound file below/,
    );
  });
});
