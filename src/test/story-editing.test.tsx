import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditStoryForm, type FamilyStory } from "@/components/story-form";
import { StoryContent } from "@/components/story-content";
import { StoriesSection } from "@/components/workspace/stories-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";
const backend = vi.hoisted(() => ({ update: vi.fn(), single: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ update: backend.update }) },
}));
vi.mock("@/lib/family-stories.functions", () => ({ generateFamilyStory: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/use-family-workspace", () => ({ useFamilyUpdates: () => ({ refresh: vi.fn() }) }));
const story: FamilyStory = {
  id: "story",
  family_id: "family",
  created_by: "owner",
  title: "Our roots",
  story_content: "### Roots\n\n**Together** we grew.",
  story_origin_code: "ai_draft",
  created_at: "2026-12-26T00:00:00Z",
  updated_at: "2026-12-26T00:00:00Z",
};
const wrap = (element: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      {element}
    </QueryClientProvider>,
  );
beforeEach(() => {
  vi.clearAllMocks();
  const chain = { eq: vi.fn(), select: vi.fn(), single: backend.single };
  chain.eq.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  backend.update.mockReturnValue(chain);
  backend.single.mockResolvedValue({ data: { id: "story" }, error: null });
});
describe("saved story controls", () => {
  it("shows safe headings and emphasis without executing written HTML", () => {
    const { container } = render(
      <StoryContent
        content={
          "# Roots\n\n## Our people\n\n### A home\n**Together**\n<img src=x onerror=alert(1)>"
        }
      />,
    );
    expect(screen.getByRole("heading", { name: "Roots" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "A home" })).toBeVisible();
    expect(container.textContent).not.toContain("###");
    expect(container.querySelector("strong")?.textContent).toBe("Together");
    expect(container.querySelector("img")).toBeNull();
  });
  it.each(["owner", "editor", "viewer"] as const)("exposes only the %s controls", (role) => {
    const data = { family: { id: "family" }, stories: [story] } as unknown as FamilyWorkspace;
    wrap(<StoriesSection data={data} permissions={permissionsFor(role)} onOpen={vi.fn()} />);
    expect(screen.getByText("AI-assisted draft · Review with your family")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Edit story$/ }) !== null).toBe(
      role !== "viewer",
    );
    expect(screen.queryByRole("button", { name: "Delete story: Our roots" }) !== null).toBe(
      role === "owner",
    );
  });
  it("saves revised words and marks the AI draft as edited", async () => {
    const saved = vi.fn();
    wrap(<EditStoryForm story={story} onSaved={saved} />);
    fireEvent.change(screen.getByLabelText("Story title"), { target: { value: "Our home" } });
    fireEvent.change(screen.getByLabelText("Story words"), {
      target: { value: "Family corrections." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save story changes" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(backend.update).toHaveBeenCalledWith({
      title: "Our home",
      story_content: "Family corrections.",
      story_origin_code: "ai_edited",
    });
  });
  it("keeps words in the form if saving is refused", async () => {
    backend.single.mockResolvedValue({ error: { message: "refused" } });
    const saved = vi.fn();
    wrap(<EditStoryForm story={story} onSaved={saved} />);
    fireEvent.click(screen.getByRole("button", { name: "Save story changes" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Story words")).toHaveValue(story.story_content);
    expect(saved).not.toHaveBeenCalled();
  });
});
