import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryUploadForm, NewFamilyForm } from "@/components/workspace-forms";

const backend = vi.hoisted(() => ({
  rpc: vi.fn(),
  insert: vi.fn(),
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
      insert: backend.insert,
      update: () => ({ eq: backend.update }),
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

beforeEach(() => {
  vi.resetAllMocks();
  backend.rpc.mockResolvedValue({ data: "new-id", error: null });
  for (const call of [backend.insert, backend.update, backend.upload, backend.remove])
    call.mockResolvedValue(ok);
});

describe("adding memories", () => {
  const save = async (files: File[]) => {
    const onSaved = vi.fn();
    show(
      <MemoryUploadForm
        familyId="family"
        userId="user"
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
    backend.insert.mockResolvedValue(refused);
    expect(await save([photo])).toEqual({ added: 0, skipped: 1 });
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
  });

  it("skips a recording that cannot be fully saved and removes its file", async () => {
    backend.rpc.mockResolvedValue(refused);
    expect(await save([recording])).toEqual({ added: 0, skipped: 1 });
    expect(backend.remove).toHaveBeenCalledWith([backend.upload.mock.calls[0]?.[0]]);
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
