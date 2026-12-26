import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrivateAudio, PrivateDocument, PrivateImage } from "@/components/private-file";

const backend = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ download: backend.download }) } },
}));

const show = (element: ReactElement) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}
    >
      {element}
    </QueryClientProvider>,
  );
const madeFrom: Blob[] = [];
beforeEach(() => {
  vi.resetAllMocks();
  madeFrom.length = 0;
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${madeFrom.push(blob)}`);
  URL.revokeObjectURL = vi.fn();
});

describe("opening a family's private files", () => {
  it("checks access afresh for every photo it fetches", async () => {
    backend.download.mockResolvedValue({
      data: new Blob(["x"], { type: "image/webp" }),
      error: null,
    });
    for (const path of ["fam/a.webp", "fam/a.webp"])
      show(<PrivateImage path={path} alt="Reunion" />);
    await waitFor(() => expect(document.querySelectorAll("img")).toHaveLength(2));
    const nonces = backend.download.mock.calls.map(([, options]) => options.cacheNonce);
    expect(new Set(nonces).size).toBe(2);
  });

  it("never lets a drawing's scripts run as part of the app", async () => {
    backend.download.mockResolvedValue({
      data: new Blob(["<svg/>"], { type: "image/svg+xml" }),
      error: null,
    });
    show(<PrivateImage path="fam/a.svg" alt="Crest" />);
    await waitFor(() => expect(document.querySelector("img")?.src).toMatch(/^data:/));
  });

  it("fetches a recording only when it is played, and can try again", async () => {
    backend.download.mockResolvedValue({ data: null, error: new Error("offline") });
    show(<PrivateAudio path="fam/a.mp3" label="Play Gogo" />);
    expect(backend.download).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Play Gogo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't open this recording");
    backend.download.mockResolvedValue({
      data: new Blob(["x"], { type: "audio/mpeg" }),
      error: null,
    });
    fireEvent.click(screen.getByRole("button", { name: "Play Gogo" }));
    await waitFor(() => expect(document.querySelector("audio")?.src).toBe("blob:1"));
  });

  it("opens a PDF only as a PDF, whatever was stored under that name", async () => {
    const tab = { location: { href: "" }, document: {}, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    backend.download.mockResolvedValue({
      data: new Blob(["<svg/>"], { type: "image/svg+xml" }),
      error: null,
    });
    show(<PrivateDocument path="fam/will.pdf">Open family document</PrivateDocument>);
    fireEvent.click(screen.getByRole("button", { name: "Open family document" }));
    await waitFor(() => expect(tab.location.href).toBe("blob:1"));
    expect(madeFrom[0]?.type).toBe("application/pdf");
  });
});
