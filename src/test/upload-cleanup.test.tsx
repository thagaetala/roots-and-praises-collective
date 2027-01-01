import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryUploadForm, NewFamilyForm, ProfileForm } from "@/components/workspace-forms";
import type { Person } from "@/lib/heritage-data";
import { phonePhoto, stubCanvas } from "@/test/fake-canvas";

const backend = vi.hoisted(() => ({
  rpc: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { warning: backend.warning } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: backend.rpc,
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
      update: () => ({ eq: () => ({ select: () => ({ single: backend.update }) }) }),
    }),
    storage: { from: () => ({ upload: backend.upload, remove: backend.remove }) },
  },
}));

const ok = { data: null, error: null };
const refused = { data: null, error: { message: "refused" } };
const photo = new File(["photo"], "gogo.jpg", { type: "image/jpeg" });
const recording = new File(["voice"], "gogo.mp3", { type: "audio/mpeg" });

const show = (form: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{form}</QueryClientProvider>);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.resetAllMocks();
  backend.rpc.mockResolvedValue({ data: "new-id", error: null });
  for (const call of [backend.update, backend.upload, backend.remove]) call.mockResolvedValue(ok);
});

describe("adding memories", () => {
  const save = async (files: File[]) => {
    const onSaved = vi.fn();
    show(
      <MemoryUploadForm
        familyId="family"
        people={[]}
        albums={[]}
        files={files}
        onSaved={onSaved}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save family memories" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    return onSaved.mock.calls[0]?.[0] as unknown;
  };

  it("counts a photo and a recording that both save, and keeps their files", async () => {
    expect(await save([photo, recording])).toEqual({ added: 2, skipped: 0 });
    expect(backend.remove).not.toHaveBeenCalled();
  });

  it("removes the uploaded file when a photo's record is refused", async () => {
    backend.rpc.mockResolvedValue(refused);
    expect(await save([photo])).toEqual({ added: 0, skipped: 1 });
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
  });

  it("skips a recording that cannot be fully saved and removes its file", async () => {
    backend.rpc.mockResolvedValue(refused);
    expect(await save([recording])).toEqual({ added: 0, skipped: 1 });
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
  });
});

describe("adding a large photo", () => {
  const save = async () => {
    stubCanvas();
    const onSaved = vi.fn();
    show(
      <MemoryUploadForm
        familyId="family"
        people={[]}
        albums={[]}
        files={[phonePhoto()]}
        onSaved={onSaved}
      />,
    );
    expect(await screen.findByText(/3\.0 MB is now 1 KB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save family memories" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    return backend.upload.mock.calls.map(([path]) => path as string);
  };

  it("records the photo together with its preview", async () => {
    const [web, thumb] = await save();
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_memory",
      expect.objectContaining({
        p_storage_path: web,
        p_thumb_storage_path: thumb,
        p_mime_type: "image/webp",
      }),
    );
    expect(backend.remove).not.toHaveBeenCalled();
  });

  it("removes both files when the record is refused", async () => {
    backend.rpc.mockResolvedValue(refused);
    const paths = await save();
    expect(paths).toHaveLength(2);
    expect(backend.remove).toHaveBeenCalledWith(paths);
  });
});

describe("changing a profile photo", () => {
  const profile = {
    id: "me",
    auth_user_id: "me",
    display_name: "Lerato",
    avatar_storage_path: "profiles/me/old.jpg",
    avatar_url: null,
    created_at: "",
    updated_at: "",
  };
  const change = () => {
    const onSaved = vi.fn();
    show(<ProfileForm profile={profile} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText(/Profile photo/), { target: { files: [photo] } });
    fireEvent.click(screen.getByRole("button", { name: "Save my profile" }));
    return onSaved;
  };

  it("replaces the old private file", async () => {
    const onSaved = change();
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(backend.upload.mock.calls[0]?.[0]).toMatch(/^profiles\/me\//);
    expect(backend.remove).toHaveBeenCalledWith(["profiles/me/old.jpg"]);
  });

  it("removes the new file and keeps the old one when the profile is not saved", async () => {
    backend.update.mockResolvedValue(refused);
    const onSaved = change();
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't save your profile yet");
    expect(onSaved).not.toHaveBeenCalled();
    expect(backend.remove.mock.calls).toEqual([[[backend.upload.mock.calls[0]?.[0]]]]);
  });
});

describe("creating a family", () => {
  const create = (cover?: File) => {
    const onCreated = vi.fn();
    show(<NewFamilyForm profileName="Lerato" onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Family surname or name"), {
      target: { value: "Mokoena" },
    });
    if (cover)
      fireEvent.change(screen.getByLabelText(/family cover photograph/), {
        target: { files: [cover] },
      });
    fireEvent.click(screen.getByRole("button", { name: "Create our family space" }));
    return onCreated;
  };

  it("uploads nothing when the family itself is not created", async () => {
    backend.rpc.mockResolvedValue(refused);
    const onCreated = create(photo);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't create your family");
    expect(onCreated).not.toHaveBeenCalled();
    expect(backend.upload).not.toHaveBeenCalled();
  });

  it("still opens the family, with a warning, when the cover is not a photo", async () => {
    const onCreated = create(new File(["x"], "notes.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new-id"));
    await waitFor(() => expect(backend.warning).toHaveBeenCalledOnce());
    expect(backend.upload).not.toHaveBeenCalled();
  });

  it("still opens the family, with a warning, when the cover is larger than 100 MB", async () => {
    const large = new File(["x"], "large.jpg", { type: "image/jpeg" });
    Object.defineProperty(large, "size", { value: 100 * 1024 * 1024 + 1 });
    const onCreated = create(large);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new-id"));
    await waitFor(() => expect(backend.warning).toHaveBeenCalledOnce());
    expect(backend.upload).not.toHaveBeenCalled();
  });

  it("removes the uploaded cover and warns when it cannot be linked to the family", async () => {
    backend.update.mockResolvedValue(refused);
    const onCreated = create(photo);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new-id"));
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
    await waitFor(() => expect(backend.warning).toHaveBeenCalledOnce());
  });

  it("gives no warning when the cover saves", async () => {
    const onCreated = create(photo);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new-id"));
    expect(backend.warning).not.toHaveBeenCalled();
  });
});

describe("additional family starter choices", () => {
  it("keeps first-family setup unchanged and starts with the account name", () => {
    show(<NewFamilyForm profileName="Lerato" onCreated={vi.fn()} />);
    expect(screen.getByLabelText("Your name in the family story")).toHaveValue("Lerato");
    expect(screen.queryByRole("radio", { name: "Skip for now" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Copy my details" })).not.toBeInTheDocument();
  });

  const linked = {
    full_name: "Lerato",
    surname: "Mokoena",
    married_surname: "Molefe",
    gender: "female",
    birth_year: 1980,
    birth_month: null,
    birth_day: null,
    birth_precision_code: "circa",
    birth_date: null,
    birth_place: "Matlala",
    phone_number: "071 000 0000",
    minor_override: false,
    is_living: true,
    clans: [{ clan_name: "Bakwena" }],
    cultures: [],
  } as unknown as Person;
  const open = (copy = true) => {
    const onCreated = vi.fn();
    show(
      <NewFamilyForm
        isAdditionalFamily
        existingSelfPerson={copy ? linked : null}
        profileName="Lerato"
        onCreated={onCreated}
      />,
    );
    fireEvent.change(screen.getByLabelText("Family surname or name"), {
      target: { value: "Demo Family" },
    });
    return onCreated;
  };
  it("defaults to skipping and sends no personal details", async () => {
    const saved = open();
    expect(screen.getByRole("radio", { name: "Skip for now" })).toBeChecked();
    expect(screen.queryByLabelText("Your name in the family story")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create our family space" }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith("new-id"));
    expect(backend.rpc).toHaveBeenCalledWith(
      "create_family_space",
      expect.objectContaining({
        p_create_self: false,
        p_self_name: "",
        p_self_details: {},
        p_birth_precision: "unknown",
      }),
    );
  });
  it("copies the linked person's details without using the new family surname", async () => {
    const saved = open();
    fireEvent.click(screen.getByRole("radio", { name: "Copy my details" }));
    expect(screen.getByLabelText("Your name in the family story")).toHaveValue("Lerato");
    expect(screen.getByLabelText("Your birthplace or home village")).toHaveValue("Matlala");
    fireEvent.click(screen.getByRole("button", { name: "Create our family space" }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith("new-id"));
    expect(backend.rpc).toHaveBeenCalledWith(
      "create_family_space",
      expect.objectContaining({
        p_create_self: true,
        p_self_name: "Lerato",
        p_birth_year: 1980,
        p_birth_precision: "circa",
        p_self_details: {
          surname: "Mokoena",
          married_surname: "Molefe",
          gender: "female",
          phone_number: "071 000 0000",
          minor_override: false,
          clan_name: "Bakwena",
        },
      }),
    );
  });

  it("discards copied personal details from a skipped starter request", async () => {
    const saved = open();
    fireEvent.click(screen.getByRole("radio", { name: "Copy my details" }));
    fireEvent.click(screen.getByRole("radio", { name: "Skip for now" }));
    fireEvent.click(screen.getByRole("button", { name: "Create our family space" }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith("new-id"));
    expect(backend.rpc).toHaveBeenCalledWith(
      "create_family_space",
      expect.objectContaining({
        p_create_self: false,
        p_self_name: "",
        p_self_details: {},
        p_birth_place: "",
        p_birth_precision: "unknown",
      }),
    );
  });
  it("offers manual entry without a linked profile", () => {
    open(false);
    expect(screen.queryByRole("radio", { name: "Copy my details" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Enter manually" }));
    expect(screen.getByLabelText("Your name in the family story")).toHaveValue("Lerato");
  });
});
