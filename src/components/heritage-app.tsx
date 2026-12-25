import { ClientOnly, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Album,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookHeart,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  CircleUserRound,
  Clock3,
  Copy,
  Crown,
  FileText,
  GitBranch,
  Heart,
  ImagePlus,
  Landmark,
  Leaf,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  MailPlus,
  MapPin,
  Mic2,
  PencilLine,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TreePine,
  UsersRound,
  Menu,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { permissionsFor, type FamilyRole } from "@/lib/heritage-permissions";
import {
  buildTimeline,
  eventDateOf,
  fileTitle,
  formatHeritageDate,
  getGenerationDepth,
  getRelatives,
  languages,
  toFamilyLinks,
  type FamilyLink,
  type Person,
} from "@/lib/heritage-data";
import {
  AlbumForm,
  ClanForm,
  FormError,
  InviteForm,
  MemoryUploadForm,
  NewFamilyForm,
  PersonForm,
  PraiseForm,
  ProfileForm,
  RelationshipForm,
  TimelineForm,
} from "@/components/workspace-forms";
import { CollaboratorControls, RevokeInviteButton } from "@/components/collaborator-controls";
import { StoryForm } from "@/components/story-form";
import { PersonProfile } from "@/components/person-profile";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

const FamilyTreeIsland = lazy(() =>
  import("@/components/family-tree").then((module) => ({ default: module.FamilyTree })),
);

type Family = Database["public"]["Tables"]["families"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type FamilyRoleRow = Database["public"]["Tables"]["family_roles"]["Row"];
type Clan = Database["public"]["Tables"]["clan_profiles"]["Row"];
type Praise = Database["public"]["Tables"]["praise_poetry"]["Row"];
type AlbumRow = Database["public"]["Tables"]["albums"]["Row"];
type MediaRow = Database["public"]["Tables"]["media"]["Row"];
type OralHistory = Database["public"]["Tables"]["oral_histories"]["Row"] & { person_ids: string[] };
type TimelineEvent = Database["public"]["Tables"]["timeline_events"]["Row"] & {
  person_ids: string[];
};
type FamilyStory = Database["public"]["Tables"]["family_stories"]["Row"];
type FamilyInvite = Database["public"]["Tables"]["family_invites"]["Row"];
type MediaItem = MediaRow & { person_ids: string[]; signedUrl: string | null };

/** Private links for stored files, all in one request; files that can't be opened are left out. */
async function signFiles(paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  if (!wanted.length) return new Map<string, string>();
  const { data } = await supabase.storage.from("heritage-media").createSignedUrls(wanted, 3600);
  return new Map(
    data?.flatMap((link) => (link.path && link.signedUrl ? [[link.path, link.signedUrl]] : [])),
  );
}

const personIds = (tags: { person_id: string }[]) => tags.map((tag) => tag.person_id);
// A person's first clan and cultural group are the ones their record shows.
const oldestFirst = (first: { created_at: string }, second: { created_at: string }) =>
  first.created_at.localeCompare(second.created_at);

type WorkspaceData = {
  family: Family;
  coverUrl: string | null;
  role: FamilyRole;
  people: Person[];
  personPhotos: Record<string, string>;
  roles: FamilyRoleRow[];
  relationships: FamilyLink[];
  clans: Clan[];
  poetry: Praise[];
  albums: AlbumRow[];
  media: MediaItem[];
  histories: OralHistory[];
  events: TimelineEvent[];
  stories: FamilyStory[];
  invites: FamilyInvite[];
  memberProfiles: (Profile & { avatarUrl: string | null })[];
};

const sections = [
  { id: "overview", label: "Our home", icon: Album },
  { id: "tree", label: "Family tree", icon: GitBranch },
  { id: "heritage", label: "Clan & praises", icon: BookHeart },
  { id: "memories", label: "Photos & voices", icon: Camera },
  { id: "timeline", label: "Family timeline", icon: CalendarDays },
  { id: "stories", label: "Our stories", icon: Sparkles },
  { id: "relatives", label: "Relatives", icon: UsersRound },
  { id: "profile", label: "My profile", icon: CircleUserRound },
] as const;
type SectionId = (typeof sections)[number]["id"];
// On a phone the five everyday sections stay one tap away; the rest sit behind "More".
const phoneTabs: Record<string, string> = {
  overview: "Home",
  tree: "Tree",
  heritage: "Clan",
  memories: "Memories",
  timeline: "Timeline",
};
type DialogMode =
  | "person"
  | "relationship"
  | "clan"
  | "praise"
  | "timeline"
  | "album"
  | "invite"
  | "story"
  | "profile"
  | "upload"
  | "new-family"
  | null;

const storyPermissionHint =
  "Selected family details are shared with Lovable AI only after you confirm for this story.";

export function HeritageApp({
  userId,
  familyId: requestedFamilyId,
  section: requestedSection,
  albumId,
  personSearch,
  personId,
  inviteToken,
  onSectionChange,
  onFamilyChange,
  onAlbumChange,
  onPersonSearchChange,
  onPersonChange,
  onInviteHandled,
}: {
  userId: string;
  familyId?: string;
  section?: string;
  albumId?: string;
  personSearch?: string;
  personId?: string;
  inviteToken?: string;
  onSectionChange: (section: string) => void;
  onFamilyChange: (familyId: string, section?: string) => void;
  onAlbumChange: (albumId: string) => void;
  onPersonSearchChange: (search: string) => void;
  onPersonChange: (personId: string, section?: string) => void;
  onInviteHandled: () => void;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [editingClan, setEditingClan] = useState<Clan | undefined>();
  const [families, setFamilies] = useState<Family[]>([]);
  const [familyId, setFamilyId] = useState(requestedFamilyId ?? "");
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [starting, setStarting] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [dialog, setDialog] = useState<DialogMode>(null);
  const [editingPerson, setEditingPerson] = useState<Person | undefined>();
  const [connectFrom, setConnectFrom] = useState("");
  const [editingRelationship, setEditingRelationship] = useState<FamilyLink | undefined>();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [acceptingInvite, setAcceptingInvite] = useState(Boolean(inviteToken));
  const [inviteAttempted, setInviteAttempted] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const handledInvite = useRef("");
  const activeWorkspaceLoad = useRef(0);
  const latestRequestedFamilyId = useRef(requestedFamilyId);
  const navigate = useNavigate({ from: "/app" });
  const queryClient = useQueryClient();
  const currentSection = sections.some((item) => item.id === requestedSection)
    ? (requestedSection as SectionId)
    : "overview";

  const refreshFamilyList = useCallback(async () => {
    const readProfile = () => supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    const [{ data: savedProfile, error: profileError }, { data: familyRows, error: familyError }] =
      await Promise.all([
        readProfile(),
        supabase.from("families").select("*").order("created_at", { ascending: true }),
      ]);
    if (profileError || familyError)
      throw new Error("We couldn't load your family space. Please refresh and try again.");
    let profileRow = savedProfile;
    if (!profileRow) {
      // Every account has a profile; add it if signing up didn't.
      await supabase.rpc("ensure_own_profile");
      profileRow = (await readProfile()).data;
    }
    setProfile(profileRow);
    void signFiles([profileRow?.avatar_storage_path ?? null]).then((links) =>
      setProfilePhoto(links.get(profileRow?.avatar_storage_path ?? "") ?? null),
    );
    const nextFamilies = familyRows ?? [];
    // Keep the same list when nothing changed, so the open family is not loaded again.
    setFamilies((previous) =>
      JSON.stringify(previous) === JSON.stringify(nextFamilies) ? previous : nextFamilies,
    );
    const requestedId = latestRequestedFamilyId.current;
    const nextId =
      requestedId && nextFamilies.some((family) => family.id === requestedId)
        ? requestedId
        : (nextFamilies[0]?.id ?? "");
    setFamilyId(nextId);
    if (nextId && nextId !== requestedId) onFamilyChange(nextId);
  }, [onFamilyChange, userId]);

  useEffect(() => {
    latestRequestedFamilyId.current = requestedFamilyId;
  }, [requestedFamilyId]);

  useEffect(() => {
    let active = true;
    void refreshFamilyList()
      .catch(() => {
        if (active)
          toast.error("We couldn't load your family space. Please refresh and try again.");
      })
      .finally(() => {
        if (active) setStarting(false);
      });
    return () => {
      active = false;
    };
  }, [refreshFamilyList]);

  useEffect(() => {
    if (requestedFamilyId) setFamilyId(requestedFamilyId);
  }, [requestedFamilyId]);

  const loadWorkspace = useCallback(async () => {
    if (!familyId) {
      setData(null);
      return;
    }
    // The family list is still on its way; this runs again once it arrives.
    if (!families.length) return;
    const requestId = activeWorkspaceLoad.current + 1;
    activeWorkspaceLoad.current = requestId;
    setWorkspaceLoading(true);
    try {
      const selectedFamily = families.find((family) => family.id === familyId);
      if (!selectedFamily) {
        await refreshFamilyList();
        return;
      }
      const [
        people,
        roles,
        parentLinks,
        unions,
        clans,
        poetry,
        albums,
        media,
        histories,
        events,
        stories,
        invites,
      ] = await Promise.all([
        supabase
          .from("persons")
          .select(
            "*, person_clan_affiliations(created_at, affiliation_type_code, clan_profiles(clan_name)), person_cultural_affiliations(created_at, affiliation_label)",
          )
          .eq("family_id", familyId)
          .order("birth_sort_date", { ascending: true }),
        supabase
          .from("family_roles")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("parent_child_links")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("unions")
          .select("*, union_partners(person_id)")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("clan_profiles")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("praise_poetry")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("albums")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: true }),
        supabase
          .from("media")
          .select("*, media_person_tags(person_id)")
          .eq("family_id", familyId)
          .order("created_at", { ascending: false }),
        supabase
          .from("oral_histories")
          .select("*, oral_history_persons(person_id)")
          .eq("family_id", familyId)
          .order("created_at", { ascending: false }),
        supabase
          .from("timeline_events")
          .select("*, timeline_event_persons(person_id)")
          .eq("family_id", familyId)
          .order("sort_date", { ascending: false }),
        supabase
          .from("family_stories")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: false }),
        supabase
          .from("family_invites")
          .select("*")
          .eq("family_id", familyId)
          .order("created_at", { ascending: false }),
      ]);
      const readError = [
        people,
        roles,
        parentLinks,
        unions,
        clans,
        poetry,
        albums,
        media,
        histories,
        events,
        stories,
        invites,
      ].find((result) => result.error)?.error;
      if (readError) throw readError;
      if (requestId !== activeWorkspaceLoad.current) return;

      const memberIds = [...new Set((roles.data ?? []).map((member) => member.user_id))];
      const memberProfiles = memberIds.length
        ? await supabase.from("profiles").select("*").in("id", memberIds)
        : { data: [], error: null };
      if (memberProfiles.error) throw memberProfiles.error;
      const fileLinks = await signFiles([
        selectedFamily.cover_storage_path,
        ...(media.data ?? []).map((item) => item.web_storage_path),
        ...(people.data ?? []).map((person) => person.avatar_storage_path),
        ...(memberProfiles.data ?? []).map((member) => member.avatar_storage_path),
      ]);
      const linkFor = (path: string | null) => (path && fileLinks.get(path)) || null;
      const personPhotos: Record<string, string> = {};
      for (const person of people.data ?? []) {
        const link = linkFor(person.avatar_storage_path);
        if (link) personPhotos[person.id] = link;
      }
      const memberRole = roles.data?.find((member) => member.user_id === userId)?.role;
      const role: FamilyRole =
        memberRole === "owner" || memberRole === "editor" ? memberRole : "viewer";
      if (requestId !== activeWorkspaceLoad.current) return;
      setData({
        family: selectedFamily,
        coverUrl: linkFor(selectedFamily.cover_storage_path),
        role,
        people: (people.data ?? []).map(
          ({
            person_clan_affiliations: clanLinks,
            person_cultural_affiliations: groups,
            ...person
          }) => {
            const clanLink = clanLinks.sort(oldestFirst)[0];
            return {
              ...person,
              clan_name: clanLink?.clan_profiles.clan_name ?? "",
              clan_affiliation_type: clanLink?.affiliation_type_code ?? null,
              cultural_label: groups.sort(oldestFirst)[0]?.affiliation_label ?? "",
            };
          },
        ),
        personPhotos,
        roles: roles.data ?? [],
        relationships: toFamilyLinks(parentLinks.data ?? [], unions.data ?? []),
        clans: clans.data ?? [],
        poetry: poetry.data ?? [],
        albums: albums.data ?? [],
        media: (media.data ?? []).map(({ media_person_tags: tags, ...item }) => ({
          ...item,
          person_ids: personIds(tags),
          signedUrl: linkFor(item.web_storage_path),
        })),
        histories: (histories.data ?? []).map(({ oral_history_persons: tags, ...history }) => ({
          ...history,
          person_ids: personIds(tags),
        })),
        events: (events.data ?? []).map(({ timeline_event_persons: tags, ...event }) => ({
          ...event,
          person_ids: personIds(tags),
        })),
        stories: stories.data ?? [],
        invites: invites.data ?? [],
        memberProfiles: (memberProfiles.data ?? []).map((member) => ({
          ...member,
          avatarUrl: linkFor(member.avatar_storage_path),
        })),
      });
    } catch {
      if (requestId === activeWorkspaceLoad.current)
        toast.error("We couldn't load your family records. Please try again.");
    } finally {
      if (requestId === activeWorkspaceLoad.current) setWorkspaceLoading(false);
    }
  }, [families, familyId, refreshFamilyList, userId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!inviteToken || handledInvite.current === inviteToken) return;
    handledInvite.current = inviteToken;
    setAcceptingInvite(true);
    const accept = async () => {
      try {
        const { data: result, error } = await supabase.rpc("accept_family_invite", {
          invite_token: inviteToken,
        });
        onInviteHandled();
        setAcceptingInvite(false);
        if (error || !result?.[0]?.family_id) {
          setInviteAttempted(true);
          toast.error(
            error?.message.includes("different email")
              ? "This invitation was made for a different email address. Sign in with the invited email."
              : "This family invitation may have expired or already been used.",
          );
          return;
        }
        const joinedId = result[0].family_id;
        await refreshFamilyList();
        setFamilyId(joinedId);
        onFamilyChange(joinedId, "overview");
        toast.success("You’re now part of your family space.");
      } catch {
        onInviteHandled();
        setAcceptingInvite(false);
        setInviteAttempted(true);
        toast.error("We couldn't accept this invitation. Ask your relative for a fresh link.");
      }
    };
    void accept();
  }, [inviteToken, onFamilyChange, onInviteHandled, onSectionChange, refreshFamilyList]);

  const permissions = data ? permissionsFor(data.role) : permissionsFor("viewer");
  const finishEdit = (message: string) => () => {
    setDialog(null);
    void loadWorkspace();
    toast.success(message);
  };

  const openClan = (clan: Clan | undefined) => {
    setEditingClan(clan);
    setDialog("clan");
  };

  // Show a collaborator change at once, then confirm it against the saved records.
  const updateCollaborators = (
    change: (
      current: WorkspaceData,
    ) => Pick<WorkspaceData, "roles"> | Pick<WorkspaceData, "invites">,
  ) => {
    setData((current) => (current ? { ...current, ...change(current) } : current));
    void loadWorkspace();
  };

  const createFamily = async (newFamilyId: string) => {
    setDialog(null);
    const { data: newFamily, error } = await supabase
      .from("families")
      .select("*")
      .eq("id", newFamilyId)
      .maybeSingle();
    if (error || !newFamily) {
      toast.error(
        "Your family was created, but the list hasn't refreshed yet. Please refresh the page.",
      );
      return;
    }
    setFamilies((previous) =>
      previous.some((item) => item.id === newFamilyId)
        ? previous.map((item) => (item.id === newFamilyId ? newFamily : item))
        : [...previous, newFamily],
    );
    setData(null);
    setFamilyId(newFamilyId);
    onFamilyChange(newFamilyId, "overview");
    toast.success("Your family space is ready. This is a lovely place to begin.");
  };

  const createInvite = async (token: string) => {
    setDialog(null);
    void loadWorkspace();
    const url = `${window.location.origin}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Your private invitation link is ready and copied.");
    } catch {
      toast.success("Your private invitation link is ready. Copy it from the Relatives page.");
    }
  };

  const onFilesSelected = (files: FileList | null) => {
    if (!files?.length) return;
    setPendingFiles(Array.from(files));
    setDialog("upload");
    if (fileInput.current) fileInput.current.value = "";
  };

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("We couldn't sign you out yet. Please try again.");
      return;
    }
    await navigate({ to: "/auth", search: {}, replace: true });
  };

  if (starting || acceptingInvite) {
    return (
      <LoadingPage
        label={acceptingInvite ? "Welcoming you to your family…" : "Gathering your family space…"}
      />
    );
  }

  if (!families.length) {
    if (inviteAttempted) {
      return <EmptyInvitation onBack={() => void navigate({ to: "/auth", search: {} })} />;
    }
    return (
      <main className="min-h-screen bg-background px-5 py-8 sm:px-8">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between">
            <BrandLockup />
            <Button variant="ghost" onClick={() => void handleSignOut()}>
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
          <div className="mt-12 grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
            <section className="pt-4">
              <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
                <TreePine className="size-6" />
              </span>
              <p className="mt-7 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                A place to begin
              </p>
              <h1 className="heritage-display mt-3 text-5xl leading-tight">
                The best stories start with a name.
              </h1>
              <p className="mt-4 leading-7 text-muted-foreground">
                Create a private home for your family. You can grow it slowly, one person and one
                memory at a time.
              </p>
              <div className="mt-8 space-y-3 text-sm text-muted-foreground">
                <p className="flex gap-2">
                  <Check className="size-4 text-primary" /> Your family becomes its own private
                  space
                </p>
                <p className="flex gap-2">
                  <Check className="size-4 text-primary" /> You begin as its Owner
                </p>
                <p className="flex gap-2">
                  <Check className="size-4 text-primary" /> Your name begins the family tree
                </p>
              </div>
            </section>
            <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-8">
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                  First, your family
                </p>
                <h2 className="heritage-display mt-2 text-3xl">Give your story a home.</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Start with what you know. There is no need to have everything ready.
                </p>
              </div>
              <NewFamilyForm profileName={profile?.display_name ?? ""} onCreated={createFamily} />
            </section>
          </div>
        </div>
      </main>
    );
  }

  if (data && familyId && data.family.id !== familyId) {
    return <LoadingPage label="Opening this family’s private space…" />;
  }

  const family = data?.family ?? families.find((item) => item.id === familyId) ?? families[0];
  const displayName = profile?.display_name.trim() || "Friend";
  const filteredPeople =
    data?.people.filter((person) =>
      person.full_name.toLowerCase().includes((personSearch ?? "").trim().toLowerCase()),
    ) ?? [];
  const visibleRelations =
    data?.relationships.filter(
      (relation) =>
        filteredPeople.some((person) => person.id === relation.person_id) &&
        filteredPeople.some((person) => person.id === relation.related_person_id),
    ) ?? [];
  const roleOptions = [
    {
      key: "owner",
      label: "Owner",
      count: data?.roles.filter((member) => member.role === "owner").length ?? 0,
    },
    {
      key: "editor",
      label: "Editor",
      count: data?.roles.filter((member) => member.role === "editor").length ?? 0,
    },
    {
      key: "viewer",
      label: "Viewer",
      count: data?.roles.filter((member) => member.role === "viewer").length ?? 0,
    },
  ];
  const openPerson =
    currentSection === "tree" ? data?.people.find((person) => person.id === personId) : undefined;
  const generationDepth = getGenerationDepth(data?.people ?? [], data?.relationships ?? []);
  const checkItems = [
    { title: "Name your family", done: Boolean(family?.surname), section: "overview" },
    { title: "Add yourself to the tree", done: Boolean(data?.people.length), section: "tree" },
    {
      title: "Connect parents",
      done: Boolean(data?.relationships.some((link) => link.relationship_type === "parent")),
      section: "tree",
    },
    { title: "Welcome three generations", done: generationDepth >= 2, section: "tree" },
    {
      title: "Write down your clan name",
      done: Boolean(data?.clans.length),
      section: "heritage",
    },
    {
      title: "Keep a praise or family saying",
      done: Boolean(data?.poetry.length),
      section: "heritage",
    },
    {
      title: "Save your first photo",
      done: Boolean(data?.media.some((item) => item.media_type === "photo")),
      section: "memories",
    },
    {
      title: "Keep a voice or oral history",
      done: Boolean(data?.histories.length),
      section: "memories",
    },
    { title: "Create a family story", done: Boolean(data?.stories.length), section: "stories" },
    {
      title: "Invite a relative",
      done: Boolean(data?.roles.length && data.roles.length > 1),
      section: "relatives",
    },
  ];
  const completed = checkItems.filter((item) => item.done).length;

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="hidden min-h-screen flex-col bg-sidebar px-4 py-6 text-sidebar-foreground lg:sticky lg:top-0 lg:flex lg:h-screen">
        <BrandLockup inverse />
        <div className="mt-9 rounded-2xl border border-sidebar-border bg-sidebar-accent/70 px-4 py-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-sidebar-foreground/65">
            Your family space
          </p>
          <div className="relative mt-2">
            <select
              aria-label="Choose a family"
              value={familyId}
              onChange={(event) => {
                setFamilyId(event.target.value);
                onFamilyChange(event.target.value);
              }}
              className="w-full cursor-pointer appearance-none truncate bg-transparent pr-7 text-sm font-semibold text-sidebar-foreground outline-none"
            >
              {families.map((item) => (
                <option key={item.id} value={item.id} className="bg-card text-foreground">
                  {item.surname || "Our family"}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0 top-0.5 size-4 text-sidebar-foreground/65" />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs capitalize text-sidebar-foreground/65">
            <RoleIcon role={data?.role ?? "viewer"} /> {data?.role ?? "viewer"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDialog("new-family")}
          className="mt-2 flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-medium text-sidebar-foreground/75 transition hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <Plus className="size-3.5" /> Add another family
        </button>

        <p className="mb-2 mt-8 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/50">
          KEEPING OUR STORY
        </p>
        <nav className="flex flex-col gap-1" aria-label="Family space">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSectionChange(id)}
              aria-current={currentSection === id ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm transition ${currentSection === id ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"}`}
            >
              <Icon className="size-[17px] shrink-0" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {id === "relatives" &&
              data?.invites.filter((invite) => !invite.accepted_at).length ? (
                <span className="grid size-5 place-items-center rounded-full bg-sidebar-primary text-[10px] font-semibold text-sidebar-primary-foreground">
                  {data.invites.filter((invite) => !invite.accepted_at).length}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="mt-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-sidebar-foreground">
            <LockKeyhole className="size-3.5" /> A private family space
          </div>
          <p className="mt-2 text-xs leading-5 text-sidebar-foreground/65">
            Only invited relatives can see these stories.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="mt-4 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-sidebar-foreground/75 transition hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <LogOut className="size-[17px]" /> Sign out
        </button>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-border/75 bg-background/95 px-4 py-3 backdrop-blur-md sm:px-7 lg:px-10">
          <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden min-[360px]:gap-3">
              <Link to="/" className="shrink-0 lg:hidden" aria-label="Heritage Roots home">
                <BrandMark className="size-9" />
              </Link>
              <div className="min-w-0 max-sm:flex-1">
                {families.length > 1 ? (
                  <div className="relative rounded-lg max-sm:has-[select:focus-visible]:ring-2 max-sm:has-[select:focus-visible]:ring-inset max-sm:has-[select:focus-visible]:ring-ring">
                    {/* A select can't wrap its text, so phones show the name here with the select on top. */}
                    <span
                      aria-hidden="true"
                      className="flex min-h-11 items-center gap-0.5 py-0.5 sm:hidden"
                    >
                      <span className="line-clamp-2 min-w-0 break-words text-[15px] min-[360px]:text-base font-semibold leading-tight">
                        {family?.surname || "Our family"}
                      </span>
                      <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                    </span>
                    <select
                      aria-label="Choose a family"
                      value={familyId}
                      onChange={(event) => {
                        setFamilyId(event.target.value);
                        onFamilyChange(event.target.value);
                      }}
                      className="absolute inset-0 block size-full cursor-pointer rounded-lg bg-transparent text-base font-semibold opacity-0 outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:static sm:h-auto sm:min-h-10 sm:max-w-[260px] sm:truncate sm:py-1 sm:opacity-100"
                    >
                      {families.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.surname || "Our family"}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <p className="hidden text-xs text-muted-foreground sm:block">
                      YOUR FAMILY SPACE
                    </p>
                    <h1
                      className="line-clamp-2 break-words text-base font-semibold leading-tight sm:mt-0.5 sm:block sm:truncate sm:leading-normal"
                      title={family?.surname ? `${family.surname} family` : "Our family"}
                    >
                      {family?.surname || "Our family"}
                      {family?.surname && <span className="max-sm:sr-only"> family</span>}
                    </h1>
                  </>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <span className="hidden items-center gap-2 text-xs text-muted-foreground md:inline-flex">
                <span className="size-2 rounded-full bg-primary" /> Private to your relatives
              </span>
              {permissions.canManageCollaborators && (
                <Button
                  size="sm"
                  className="h-10 rounded-xl px-3 shadow-none sm:px-4"
                  aria-label="Invite relative"
                  onClick={() => setDialog("invite")}
                >
                  <MailPlus className="size-4" />
                  <span className="hidden sm:inline">Invite relative</span>
                  <span className="hidden min-[360px]:inline sm:hidden">Invite</span>
                </Button>
              )}
              <button
                type="button"
                onClick={() => onSectionChange("profile")}
                className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground"
                aria-label="Open my profile"
              >
                {profilePhoto ? (
                  <img
                    src={profilePhoto}
                    alt=""
                    className="size-full object-cover"
                    width={40}
                    height={40}
                  />
                ) : (
                  displayName.slice(0, 1).toUpperCase()
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1320px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-12 lg:pt-10">
          {workspaceLoading && (
            <div className="mb-5 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" /> Gathering your family records…
            </div>
          )}
          {!data && (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
            >
              {family ? "Your family space is opening…" : "Choose a family space to begin."}
            </div>
          )}

          {data && currentSection === "overview" && (
            <OverviewSection
              data={data}
              displayName={displayName}
              canEdit={permissions.canEdit}
              checkItems={checkItems}
              completed={completed}
              onSectionChange={onSectionChange}
              onAddPerson={() => {
                setEditingPerson(undefined);
                setDialog("person");
              }}
              onInvite={() => setDialog("invite")}
            />
          )}

          {data && currentSection === "tree" && (
            <section>
              <PageHeading
                eyebrow="OUR PEOPLE"
                title="The family tree"
                description="Add names as they come to mind. You can fill in the details when you are ready."
                icon={<GitBranch className="size-5" />}
              >
                {permissions.canEdit && (
                  <Button
                    variant="outline"
                    className="h-11 rounded-xl"
                    onClick={() => {
                      setConnectFrom("");
                      setEditingRelationship(undefined);
                      setDialog("relationship");
                    }}
                    disabled={data.people.length < 2}
                  >
                    <Plus /> Add connection
                  </Button>
                )}
                {permissions.canEdit && (
                  <Button
                    className="h-11 rounded-xl shadow-none"
                    onClick={() => {
                      setEditingPerson(undefined);
                      setDialog("person");
                    }}
                  >
                    <Plus /> Add a person
                  </Button>
                )}
              </PageHeading>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="relative max-w-md">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search family members"
                    value={personSearch ?? ""}
                    onChange={(event) => onPersonSearchChange(event.target.value)}
                    placeholder="Search the family tree"
                    className="h-11 rounded-xl bg-card pl-10"
                  />
                </div>
                <div className="text-xs text-muted-foreground">
                  {data.people.length} {data.people.length === 1 ? "person" : "people"} ·{" "}
                  {Math.max(generationDepth + 1, data.people.length ? 1 : 0)}{" "}
                  {generationDepth === 0 ? "generation" : "generations"}
                </div>
              </div>
              {data.people.length ? (
                <ClientOnly fallback={<TreeFallback />}>
                  <Suspense fallback={<TreeFallback />}>
                    <FamilyTreeIsland
                      people={filteredPeople}
                      relationships={visibleRelations}
                      photoUrls={data.personPhotos}
                      {...(openPerson ? { selectedPersonId: openPerson.id } : {})}
                      editable={permissions.canEdit}
                      onOpenPerson={(person) => onPersonChange(person.id)}
                      onEditPerson={(person) => {
                        setEditingPerson(person);
                        setDialog("person");
                      }}
                    />
                  </Suspense>
                </ClientOnly>
              ) : (
                <EmptyState
                  icon={<UsersRound />}
                  title="Start with the names you remember."
                  copy="The tree grows one family member and one connection at a time."
                  action={
                    permissions.canEdit ? (
                      <Button
                        onClick={() => {
                          setEditingPerson(undefined);
                          setDialog("person");
                        }}
                      >
                        Add the first person
                      </Button>
                    ) : undefined
                  }
                />
              )}
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Tap a person to see their photo, dates and family · drag to move around, pinch to
                zoom
              </p>
            </section>
          )}

          {data && currentSection === "heritage" && (
            <section>
              <PageHeading
                eyebrow="ROOTED IN WHERE WE COME FROM"
                title="Clan & praises"
                description="Keep cultural identity and the words your family wishes to preserve, in the way your family remembers them."
                icon={<Landmark className="size-5" />}
              >
                {permissions.canEdit && (
                  <Button
                    className="h-11 rounded-xl shadow-none"
                    onClick={() => openClan(undefined)}
                  >
                    <Plus /> {data.clans.length ? "Add another clan" : "Add clan details"}
                  </Button>
                )}
              </PageHeading>
              {data.clans.length ? (
                <div className="mb-8 space-y-4">
                  {data.clans.map((clan) => {
                    const language = languages.find(([code]) => code === clan.language_code)?.[1];
                    return (
                      <article
                        key={clan.id}
                        className="grid grid-cols-1 gap-5 rounded-3xl border border-border bg-card p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-8"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                            Clan identity{language ? ` · ${language}` : ""}
                          </p>
                          <h2 className="heritage-display mt-2 break-words text-4xl">
                            {clan.clan_name}
                          </h2>
                          <p className="mt-3 max-w-3xl whitespace-pre-line break-words leading-7 text-muted-foreground">
                            {clan.origin_story ||
                              "Your family's account of this name can live here."}
                          </p>
                        </div>
                        {permissions.canEdit ? (
                          <Button
                            variant="outline"
                            className="h-11 rounded-xl"
                            aria-label={`Edit clan details: ${clan.clan_name}`}
                            onClick={() => openClan(clan)}
                          >
                            <PencilLine /> Edit
                          </Button>
                        ) : (
                          <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-primary">
                            <Leaf className="size-6" />
                          </span>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={<Leaf />}
                  title="Every family has its own way of telling the story."
                  copy="Add the clan name and notes your family chooses to share."
                  action={
                    permissions.canEdit ? (
                      <Button onClick={() => openClan(undefined)}>Add clan identity</Button>
                    ) : undefined
                  }
                />
              )}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                    Words with a long memory
                  </p>
                  <h2 className="heritage-display mt-2 text-3xl">Praise poetry & sayings</h2>
                </div>
                {permissions.canEdit && (
                  <Button
                    variant="outline"
                    className="h-10 rounded-xl"
                    onClick={() => setDialog("praise")}
                  >
                    <Plus /> Keep some words
                  </Button>
                )}
              </div>
              {data.poetry.length ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {data.poetry.map((entry) => (
                    <article
                      key={entry.id}
                      className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-8"
                    >
                      <span className="absolute right-4 top-4 text-accent-foreground/35">
                        <BookHeart className="size-7" />
                      </span>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {formatPoetryType(entry.poetry_type)}
                        {" · "}
                        {entry.reciter_person_id
                          ? `Recited by ${data.people.find((person) => person.id === entry.reciter_person_id)?.full_name ?? "a family member"}`
                          : entry.reciter_label
                            ? `Recited by ${entry.reciter_label}`
                            : "Shared by our family"}
                      </p>
                      <h3 className="heritage-display mt-3 break-words pr-9 text-2xl">
                        {entry.title}
                      </h3>
                      <div className="mt-5 whitespace-pre-wrap break-words font-serif text-base leading-8 text-foreground/85">
                        {entry.vernacular_text}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
                  <p className="heritage-display text-2xl">What words does your family carry?</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Save praise poetry, names, or a family saying in the language and form your
                    relatives choose.
                  </p>
                  {permissions.canEdit && (
                    <Button
                      variant="outline"
                      className="mt-5 rounded-xl"
                      onClick={() => setDialog("praise")}
                    >
                      <Plus /> Add the first words
                    </Button>
                  )}
                </div>
              )}
              {data.people.filter((person) => person.clan_name || person.praise_name).length >
                0 && (
                <div className="mt-9">
                  <h3 className="heritage-display mb-4 text-2xl">Names carried by our people</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {data.people
                      .filter((person) => person.clan_name || person.praise_name)
                      .map((person) => (
                        <article
                          key={person.id}
                          className="break-words rounded-2xl border border-border bg-card px-5 py-4"
                        >
                          <h4 className="font-semibold">{person.full_name}</h4>
                          {person.clan_name && (
                            <p className="mt-2 text-sm text-muted-foreground">
                              Clan: {person.clan_name}
                            </p>
                          )}
                          {person.praise_name && (
                            <p className="mt-1 text-sm text-muted-foreground">
                              Praise name: {person.praise_name}
                            </p>
                          )}
                        </article>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {data && currentSection === "memories" && (
            <section>
              <PageHeading
                eyebrow="PHOTOGRAPHS, VOICES & LETTERS"
                title="Photos & voices"
                description="A place for the photographs, recordings and notes your family wants to keep together."
                icon={<Camera className="size-5" />}
              >
                {permissions.canEdit && (
                  <Button
                    variant="outline"
                    className="h-11 rounded-xl"
                    onClick={() => setDialog("album")}
                  >
                    <Album /> New album
                  </Button>
                )}
                {permissions.canEdit && (
                  <Button
                    className="h-11 rounded-xl shadow-none"
                    onClick={() => fileInput.current?.click()}
                  >
                    <ImagePlus /> Upload memories
                  </Button>
                )}
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept="image/*,audio/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,.docx"
                  onChange={(event) => onFilesSelected(event.currentTarget.files)}
                  className="sr-only"
                  aria-label="Choose family photographs, audio recordings or documents"
                />
              </PageHeading>
              <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter family albums">
                <button
                  type="button"
                  onClick={() => onAlbumChange("")}
                  aria-pressed={!albumId}
                  className={`min-h-10 rounded-full px-4 text-sm font-medium ${!albumId ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}
                >
                  All memories
                </button>
                {data.albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => onAlbumChange(album.id)}
                    aria-pressed={albumId === album.id}
                    className={`min-h-10 max-w-full break-words rounded-full px-4 py-1.5 text-sm font-medium ${albumId === album.id ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}
                  >
                    {album.title}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-7 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="heritage-display text-2xl">Family memories</h2>
                    <span className="text-xs text-muted-foreground">
                      {data.media.filter((item) => !albumId || item.album_id === albumId).length}{" "}
                      kept
                    </span>
                  </div>
                  {data.media.filter((item) => !albumId || item.album_id === albumId).length ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                      {data.media
                        .filter((item) => !albumId || item.album_id === albumId)
                        .map((item) => (
                          <MemoryCard
                            key={item.id}
                            item={item}
                            album={data.albums.find((album) => album.id === item.album_id)}
                            people={data.people.filter((person) =>
                              item.person_ids.includes(person.id),
                            )}
                          />
                        ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-border bg-card/50 px-5 py-10 text-center">
                      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
                        <ImagePlus className="size-5" />
                      </span>
                      <p className="heritage-display mt-4 text-xl">
                        Every photograph has a place here.
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Upload a picture, an audio recording or a family document to get started.
                      </p>
                      {permissions.canEdit && (
                        <Button
                          className="mt-5 rounded-xl"
                          onClick={() => fileInput.current?.click()}
                        >
                          <ImagePlus /> Add the first memory
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="heritage-display text-2xl">Oral history vault</h2>
                    <span className="text-xs text-muted-foreground">
                      {data.histories.length} saved
                    </span>
                  </div>
                  <div className="space-y-3">
                    {data.histories.length ? (
                      data.histories.map((history) => {
                        const recording = data.media.find((item) => item.id === history.media_id);
                        const contributor =
                          data.memberProfiles.find((member) => member.id === history.created_by)
                            ?.display_name || "A family relative";
                        const relatives = data.people
                          .filter((person) => history.person_ids.includes(person.id))
                          .map((person) => person.full_name)
                          .join(", ");
                        const recorded = recording
                          ? formatHeritageDate(eventDateOf(recording))
                          : "";
                        return (
                          <article
                            key={history.id}
                            className="break-words rounded-2xl border border-border bg-card p-4"
                          >
                            <p className="text-sm font-semibold">{history.title}</p>
                            {history.summary && (
                              <p className="mt-1 text-sm text-muted-foreground">
                                {history.summary}
                              </p>
                            )}
                            <p className="mt-2 text-xs text-muted-foreground">
                              Shared by {contributor}
                              {relatives ? ` · about ${relatives}` : ""}
                              {recorded ? ` · recorded ${recorded}` : ""}
                            </p>
                            {recording?.signedUrl && (
                              <audio
                                controls
                                preload="none"
                                src={recording.signedUrl}
                                className="mt-3 w-full"
                                aria-label={`Play recording: ${history.title}`}
                              />
                            )}
                          </article>
                        );
                      })
                    ) : (
                      <div className="rounded-2xl border border-dashed border-border bg-card/50 p-5">
                        <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
                          <Mic2 className="size-5" />
                        </span>
                        <p className="mt-3 text-sm font-medium">A voice can bring the past near.</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          Upload an audio recording to keep it in your oral history vault.
                        </p>
                        {permissions.canEdit && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="mt-4 rounded-lg"
                            onClick={() => fileInput.current?.click()}
                          >
                            <AudioLines /> Add a recording
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  {data.media.some((item) => item.media_type === "document") && (
                    <div className="mt-7">
                      <h3 className="mb-3 text-sm font-semibold">Family documents</h3>
                      <div className="space-y-2">
                        {data.media
                          .filter((item) => item.media_type === "document")
                          .map((item) => (
                            <a
                              key={item.id}
                              href={item.signedUrl ?? undefined}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm hover:bg-secondary/50"
                            >
                              <FileText className="size-4 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1 truncate">
                                {item.caption ||
                                  fileTitle(item.web_storage_path) ||
                                  "Family document"}
                              </span>
                              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                            </a>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <p className="mt-8 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
                <LockKeyhole className="size-3.5 shrink-0" /> Every photograph, document and
                recording is stored privately for this family’s collaborators.
              </p>
            </section>
          )}

          {data && currentSection === "timeline" && (
            <TimelineSection
              data={data}
              editable={permissions.canEdit}
              onAdd={() => setDialog("timeline")}
            />
          )}

          {data && currentSection === "stories" && (
            <section>
              <PageHeading
                eyebrow="A STORY THAT SOUNDS LIKE YOUR FAMILY"
                title="Our family stories"
                description="Create a keepsake from details your family has chosen to preserve. Read each draft together and change any detail that doesn’t feel right."
                icon={<Sparkles className="size-5" />}
              >
                {permissions.canEdit && (
                  <Button
                    className="h-11 rounded-xl shadow-none"
                    onClick={() => setDialog("story")}
                  >
                    <Sparkles /> Generate a family story
                  </Button>
                )}
              </PageHeading>
              <div className="mb-7 grid grid-cols-1 gap-4 rounded-3xl border border-border bg-card p-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-6">
                <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
                  <LockKeyhole className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Your family stays in control.</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {storyPermissionHint} The generator leaves out biographies, photos, recordings
                    and documents.
                  </p>
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  {data.stories.length} saved {data.stories.length === 1 ? "story" : "stories"}
                </span>
              </div>
              {data.stories.length ? (
                <div className="space-y-5">
                  {data.stories.map((story) => (
                    <article
                      key={story.id}
                      className="rounded-3xl border border-border bg-card p-6 sm:p-10"
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                        Kept with care · {formatDate(story.created_at.slice(0, 10))}
                      </p>
                      <h2 className="heritage-display mt-3 break-words text-3xl sm:text-4xl">
                        {story.title}
                      </h2>
                      <div className="mt-6 max-w-3xl whitespace-pre-wrap break-words font-serif text-base leading-8 text-foreground/85">
                        {story.story_content}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<BookHeart />}
                  title="Your family's story is still unfolding."
                  copy="When you’re ready, gather the details you’ve chosen to keep and shape them into a story."
                  action={
                    permissions.canEdit ? (
                      <Button onClick={() => setDialog("story")}>
                        <Sparkles /> Begin a family story
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </section>
          )}

          {data && currentSection === "relatives" && (
            <section>
              <PageHeading
                eyebrow="THE PEOPLE YOU WELCOME IN"
                title="Family relatives"
                description="Share your family space with people you trust. Owners invite relatives and choose what they can do."
                icon={<UsersRound className="size-5" />}
              >
                {permissions.canManageCollaborators && (
                  <Button
                    className="h-11 rounded-xl shadow-none"
                    onClick={() => setDialog("invite")}
                  >
                    <MailPlus /> Invite a relative
                  </Button>
                )}
              </PageHeading>
              <div className="mb-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {roleOptions.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                      <RoleIcon role={item.key} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{item.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.count} {item.count === 1 ? "relative" : "relatives"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
                <section className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                      <UsersRound className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold">In this family space</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        People who can see your shared family records.
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {data.roles.map((member) => {
                      const memberProfile = data.memberProfiles.find(
                        (item) => item.id === member.user_id,
                      );
                      const memberName = memberProfile?.display_name || "Family relative";
                      return (
                        <div key={member.id} className="py-4">
                          <div className="flex items-center gap-3">
                            <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                              {memberProfile?.avatarUrl ? (
                                <img
                                  src={memberProfile.avatarUrl}
                                  alt=""
                                  width={40}
                                  height={40}
                                  className="size-full object-cover"
                                />
                              ) : (
                                memberProfile?.display_name?.slice(0, 1).toUpperCase() || "R"
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-semibold sm:truncate">
                                {memberName}
                                {member.user_id === userId && (
                                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-xs capitalize text-muted-foreground">
                                {member.role}
                              </p>
                            </div>
                            {member.role === "owner" ? (
                              <Crown className="size-4 shrink-0 text-accent-foreground" />
                            ) : member.role === "editor" ? (
                              <PencilLine className="size-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />
                            )}
                          </div>
                          {permissions.canManageCollaborators &&
                            member.user_id !== userId &&
                            member.role !== "owner" && (
                              <CollaboratorControls
                                member={member}
                                name={memberName}
                                onRoleChanged={(role) =>
                                  updateCollaborators(({ roles }) => ({
                                    roles: roles.map((item) =>
                                      item.id === member.id ? { ...item, role } : item,
                                    ),
                                  }))
                                }
                                onRemoved={() =>
                                  updateCollaborators(({ roles }) => ({
                                    roles: roles.filter((item) => item.id !== member.id),
                                  }))
                                }
                                onStale={() => void loadWorkspace()}
                              />
                            )}
                        </div>
                      );
                    })}
                  </div>
                </section>
                <section className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                      <MailPlus className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold">Private invitation links</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Invitation links expire after 14 days.
                      </p>
                    </div>
                  </div>
                  {permissions.canManageCollaborators ? (
                    data.invites.length ? (
                      <div className="space-y-3">
                        {data.invites.map((invite) => (
                          <InviteCard
                            key={invite.id}
                            invite={invite}
                            canManage={permissions.canManageCollaborators}
                            onRevoked={() =>
                              updateCollaborators(({ invites }) => ({
                                invites: invites.filter((item) => item.id !== invite.id),
                              }))
                            }
                            onStale={() => void loadWorkspace()}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-secondary/60 p-4">
                        <p className="text-sm font-medium">
                          Your family space is yours alone for now.
                        </p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          Create a private invite link when you are ready to welcome another
                          relative.
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-4 rounded-lg"
                          onClick={() => setDialog("invite")}
                        >
                          <Plus /> Create an invite
                        </Button>
                      </div>
                    )
                  ) : (
                    <p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground">
                      Only your family’s Owner can create invitation links. You can still add a
                      person to the family tree as an Editor.
                    </p>
                  )}
                  <div className="mt-5 rounded-xl border border-border p-4 text-xs leading-5 text-muted-foreground">
                    <span className="mb-1 inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <LockKeyhole className="size-3.5" /> A note about privacy
                    </span>
                    <br />
                    Family records stay inside this family space. Viewers can read; Editors can add
                    and update; only Owners manage invitations and remove records.
                  </div>
                </section>
              </div>
            </section>
          )}

          {data && currentSection === "profile" && (
            <ProfileSection
              profile={profile}
              photoUrl={profilePhoto}
              data={data}
              onEdit={() => setDialog("profile")}
              onSignOut={() => void handleSignOut()}
            />
          )}
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
          aria-label="Family space sections"
        >
          {sections
            .filter(({ id }) => phoneTabs[id])
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSectionChange(id)}
                aria-label={label}
                aria-current={currentSection === id ? "page" : undefined}
                className={`flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[11px] max-[359px]:px-0 max-[359px]:tracking-tight font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${currentSection === id ? "text-primary" : "text-muted-foreground"}`}
              >
                <span
                  className={`grid h-7 w-11 place-items-center rounded-full ${currentSection === id ? "bg-primary text-primary-foreground" : ""}`}
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="max-w-full truncate">{phoneTabs[id]}</span>
              </button>
            ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More sections"
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={`flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[11px] max-[359px]:px-0 max-[359px]:tracking-tight font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${phoneTabs[currentSection] ? "text-muted-foreground" : "text-primary"}`}
          >
            <span
              className={`grid h-7 w-11 place-items-center rounded-full ${phoneTabs[currentSection] ? "" : "bg-primary text-primary-foreground"}`}
            >
              <Menu className="size-[18px]" />
            </span>
            <span className="max-w-full truncate">More</span>
          </button>
        </nav>

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[85svh] overflow-y-auto rounded-t-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 lg:hidden"
          >
            <SheetTitle className="heritage-display text-xl">More for your family</SheetTitle>
            <SheetDescription className="sr-only">
              Other sections of your family space
            </SheetDescription>
            <div className="mt-4 grid gap-1">
              {sections
                .filter(({ id }) => !phoneTabs[id])
                .map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onSectionChange(id);
                    }}
                    aria-current={currentSection === id ? "page" : undefined}
                    className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm outline-hidden transition focus-visible:ring-2 focus-visible:ring-ring ${currentSection === id ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-secondary"}`}
                  >
                    <Icon className="size-[18px] shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                  </button>
                ))}
              <div className="my-2 border-t border-border" />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setDialog("new-family");
                }}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm text-foreground outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-[18px] shrink-0" /> Add another family
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void handleSignOut();
                }}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm text-foreground outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="size-[18px] shrink-0" /> Sign out
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {data && openPerson && (
        <PersonProfile
          person={openPerson}
          relatives={getRelatives(openPerson.id, data.people, data.relationships)}
          photoUrls={data.personPhotos}
          canEdit={permissions.canEdit}
          canDelete={permissions.canDelete}
          people={data.people}
          connections={data.relationships.filter(
            (link) => link.person_id === openPerson.id || link.related_person_id === openPerson.id,
          )}
          onEditConnection={(link) => {
            setEditingRelationship(link);
            setConnectFrom("");
            setDialog("relationship");
          }}
          onConnectionRemoved={finishEdit("Family link removed. Both people are still here.")}
          onPersonDeleted={() => {
            onPersonChange("");
            finishEdit("Person deleted. Family memories have been kept.")();
          }}
          onOpenPerson={(id) => onPersonChange(id)}
          onOpenTimeline={() => onPersonChange("", "timeline")}
          onClose={() => onPersonChange("")}
          onEdit={() => {
            setEditingPerson(openPerson);
            setDialog("person");
          }}
          onAddConnection={() => {
            setConnectFrom(openPerson.id);
            setEditingRelationship(undefined);
            setDialog("relationship");
          }}
          onPhotoSaved={finishEdit("Photo saved.")}
        />
      )}

      {data && (
        <Dialog
          open={dialog !== null}
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:max-w-xl sm:p-7">
            <DialogHeader className="mb-2 pr-7 text-left">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                {family?.surname || "Your family"}
              </p>
              <DialogTitle className="heritage-display text-3xl">{dialogTitle(dialog)}</DialogTitle>
              <DialogDescription className="leading-6">
                {dialogDescription(dialog)}
              </DialogDescription>
            </DialogHeader>
            {dialog === "person" && (
              <PersonForm
                key={editingPerson?.id ?? "new-person"}
                familyId={familyId}
                {...(editingPerson ? { person: editingPerson } : {})}
                clanNames={data.clans.map((clan) => clan.clan_name)}
                onSaved={finishEdit("Family member saved.")}
              />
            )}
            {dialog === "relationship" && (
              <RelationshipForm
                key={editingRelationship?.id ?? (connectFrom || "new-connection")}
                familyId={familyId}
                {...(editingRelationship ? { relationship: editingRelationship } : {})}
                relationships={data.relationships}
                {...(connectFrom ? { initialFirst: connectFrom } : {})}
                people={data.people}
                onSaved={finishEdit("Family connection saved.")}
              />
            )}
            {dialog === "clan" && (
              <ClanForm
                familyId={familyId}
                {...(editingClan ? { clan: editingClan } : {})}
                onSaved={finishEdit("Clan identity saved.")}
              />
            )}
            {dialog === "praise" && (
              <PraiseForm
                familyId={familyId}
                userId={userId}
                people={data.people}
                onSaved={finishEdit("These words are now part of your family story.")}
              />
            )}
            {dialog === "timeline" && (
              <TimelineForm
                familyId={familyId}
                people={data.people}
                onSaved={finishEdit("Added to your family timeline.")}
              />
            )}
            {dialog === "album" && (
              <AlbumForm
                familyId={familyId}
                userId={userId}
                onSaved={finishEdit("Your family album is ready.")}
              />
            )}
            {dialog === "invite" && (
              <InviteForm familyId={familyId} userId={userId} onCreated={createInvite} />
            )}
            {dialog === "story" && (
              <StoryForm
                familyId={familyId}
                onSaved={finishEdit("Your family's story has been saved.")}
              />
            )}
            {dialog === "profile" && profile && (
              <ProfileForm
                profile={profile}
                onSaved={() => {
                  setDialog(null);
                  void refreshFamilyList();
                  toast.success("Your profile has been saved.");
                }}
              />
            )}
            {dialog === "upload" && (
              <MemoryUploadForm
                familyId={familyId}
                people={data.people}
                albums={data.albums}
                files={pendingFiles}
                onSaved={({ added, skipped }) => {
                  setDialog(null);
                  setPendingFiles([]);
                  void loadWorkspace();
                  if (added)
                    toast.success(
                      `${added} ${added === 1 ? "memory" : "memories"} added to your family space.`,
                    );
                  if (skipped)
                    toast.error(
                      `${skipped} file${skipped === 1 ? "" : "s"} could not be added. Check the file type, size, or your Editor access.`,
                    );
                }}
              />
            )}
            {dialog === "new-family" && (
              <NewFamilyForm profileName={profile?.display_name ?? ""} onCreated={createFamily} />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function OverviewSection({
  data,
  displayName,
  canEdit,
  checkItems,
  completed,
  onSectionChange,
  onAddPerson,
  onInvite,
}: {
  data: WorkspaceData;
  displayName: string;
  canEdit: boolean;
  checkItems: { title: string; done: boolean; section: string }[];
  completed: number;
  onSectionChange: (section: string) => void;
  onAddPerson: () => void;
  onInvite: () => void;
}) {
  const firstName = displayName.split(/\s+/)[0] || "Friend";
  const photoCount = data.media.filter((item) => item.media_type === "photo").length;
  const recentEvents = buildTimeline(data).slice(0, 3);
  const ringStyle = {
    background: `conic-gradient(var(--color-primary) ${(completed / checkItems.length) * 360}deg, var(--color-secondary) 0deg)`,
  };
  return (
    <section>
      <div className="relative overflow-hidden rounded-[2rem] bg-primary px-6 py-8 text-primary-foreground sm:px-9 sm:py-10">
        <div className="absolute -right-10 -top-32 size-72 rounded-full border border-primary-foreground/10" />
        <div className="absolute -right-2 -top-20 size-52 rounded-full border border-primary-foreground/10" />
        <div
          className={`relative grid grid-cols-1 gap-6 ${data.coverUrl ? "sm:grid-cols-[minmax(0,1fr)_minmax(230px,300px)]" : ""}`}
        >
          <div className="flex min-w-0 flex-col justify-between gap-6">
            <div className="min-w-0 break-words">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground/65">
                {data.family.surname ? `${data.family.surname} family` : "Your family space"}
              </p>
              <h2 className="heritage-display mt-3 text-4xl leading-tight sm:text-5xl">
                Welcome home, {firstName}.
              </h2>
              {data.family.motto && (
                <p className="mt-4 max-w-2xl text-lg font-medium leading-7 text-primary-foreground">
                  “{data.family.motto}”
                </p>
              )}
              <p className="mt-3 max-w-2xl whitespace-pre-line leading-7 text-primary-foreground/75">
                {data.family.description ||
                  "Every name, every remembered word, every photograph begins to make a bigger story. Your family's space is ready when you are."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <Button variant="secondary" className="rounded-xl" onClick={onAddPerson}>
                  <Plus /> Add someone
                </Button>
              )}
              {permissionsFor(data.role).canManageCollaborators && (
                <Button
                  className="rounded-xl border border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={onInvite}
                >
                  <MailPlus /> Invite family
                </Button>
              )}
            </div>
          </div>
          {data.coverUrl && (
            <div className="overflow-hidden rounded-2xl border border-primary-foreground/15 sm:min-h-64">
              <img
                src={data.coverUrl}
                alt={`Cover photograph for the ${data.family.surname} family`}
                width={640}
                height={420}
                fetchPriority="high"
                className="h-48 w-full object-cover sm:h-full sm:min-h-64"
              />
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<UsersRound />}
          label="In the family tree"
          value={data.people.length.toString()}
          note={`${data.relationships.length} connections`}
        />
        <StatCard
          icon={<Camera />}
          label="Photos and memories"
          value={data.media.length.toString()}
          note={`${photoCount} ${photoCount === 1 ? "photograph" : "photographs"}`}
        />
        <StatCard
          icon={<AudioLines />}
          label="Voices kept close"
          value={data.histories.length.toString()}
          note="Oral histories"
        />
        <StatCard
          icon={<BookHeart />}
          label="Words remembered"
          value={data.poetry.length.toString()}
          note={`${data.stories.length} family stories`}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                A gentle guide
              </p>
              <h2 className="heritage-display mt-1.5 text-3xl">Keep the story growing.</h2>
            </div>
            <span
              className="grid size-[68px] shrink-0 place-items-center rounded-full p-1"
              style={ringStyle}
            >
              <span className="grid size-full place-items-center rounded-full bg-card text-sm font-semibold">
                {completed}/{checkItems.length}
              </span>
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            There is no rush. Come back to a step whenever you’re ready.
          </p>
          <div className="mt-5 divide-y divide-border">
            {checkItems.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  if (!item.done) onSectionChange(item.section);
                }}
                className={`flex min-h-12 w-full items-center gap-3 py-2 text-left ${item.done ? "" : "group"}`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full border ${item.done ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}
                >
                  {item.done ? (
                    <Check className="size-3.5" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-border" />
                  )}
                </span>
                <span
                  className={`min-w-0 flex-1 text-sm ${item.done ? "text-muted-foreground line-through decoration-foreground/25" : "text-foreground"}`}
                >
                  {item.title}
                </span>
                {!item.done && (
                  <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
                )}
              </button>
            ))}
          </div>
        </section>

        <div className="min-w-0 space-y-6">
          <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                  The story so far
                </p>
                <h2 className="heritage-display mt-1.5 text-2xl">A family's beginning.</h2>
              </div>
              <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
                <GitBranch className="size-5" />
              </span>
            </div>
            {data.people.length ? (
              <div className="mt-5 space-y-3">
                {data.people.slice(0, 4).map((person) => (
                  <div key={person.id} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                      {person.full_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{person.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[person.birth_year, person.birth_place].filter(Boolean).join(" · ") ||
                          "Part of your family story"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Begin with one name, then add relatives over time.
              </p>
            )}
            <button
              type="button"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
              onClick={() => onSectionChange("tree")}
            >
              Open the family tree <ArrowRight className="size-4" />
            </button>
          </section>

          <section className="rounded-3xl border border-border bg-secondary/65 p-5 sm:p-7">
            <div className="flex gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary">
                <Heart className="size-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                  A saying to pass along
                </p>
                <h2 className="heritage-display mt-1.5 text-2xl">Some words stay with us.</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Keep the phrases, praises and promises your relatives hope the next generation
                  will remember.
                </p>
                <button
                  type="button"
                  onClick={() => onSectionChange("heritage")}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  Visit clan & praises <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          </section>

          {recentEvents.length > 0 && (
            <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Remembered over time
              </p>
              <h2 className="heritage-display mt-1.5 text-2xl">From the family timeline.</h2>
              <div className="mt-4 space-y-3">
                {recentEvents.slice(0, 2).map((event) => (
                  <div key={event.key} className="flex gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-foreground/60" />
                    <div className="min-w-0 break-words">
                      <p className="text-sm font-medium">{event.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {event.year}
                        {event.location ? ` · ${event.location}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSectionChange("timeline")}
                className="mt-4 text-sm font-semibold text-primary"
              >
                See all family memories →
              </button>
            </section>
          )}
        </div>
      </div>
      <p className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="size-3.5" /> Your family details are private to the people you
        invite.
      </p>
    </section>
  );
}

function TimelineSection({
  data,
  editable,
  onAdd,
}: {
  data: WorkspaceData;
  editable: boolean;
  onAdd: () => void;
}) {
  const timeline = buildTimeline(data);
  return (
    <section>
      <PageHeading
        eyebrow="LIFE, AS YOUR FAMILY REMEMBERS IT"
        title="Family timeline"
        description="Births and remembrance dates come from the family tree. Add the moves, celebrations and milestones that connect them."
        icon={<CalendarDays className="size-5" />}
      >
        {editable && (
          <Button className="h-11 rounded-xl shadow-none" onClick={onAdd}>
            <Plus /> Add a memory
          </Button>
        )}
      </PageHeading>
      {timeline.length ? (
        <div className="relative ml-3 max-w-4xl border-l border-border pl-7 sm:ml-6 sm:pl-10">
          {timeline.map((item) => (
            <article key={item.key} className="relative break-words pb-9 last:pb-0">
              <span className="absolute -left-[34px] top-1 grid size-5 place-items-center rounded-full border-4 border-background bg-primary sm:-left-[47px]" />
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                {item.year} · {item.kind}
              </p>
              <h2 className="heritage-display mt-2 text-2xl">{item.title}</h2>
              {item.description && (
                <p className="mt-2 max-w-2xl leading-7 text-muted-foreground">{item.description}</p>
              )}
              {item.location && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="size-4" />
                  {item.location}
                </p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Clock3 />}
          title="The years will find their place here."
          copy="Births and remembrance dates are gathered automatically. Add a milestone or a move when you’re ready."
          action={
            editable ? (
              <Button onClick={onAdd}>
                <Plus /> Add the first memory
              </Button>
            ) : undefined
          }
        />
      )}
      <p className="mt-10 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
        <CalendarDays className="size-3.5 shrink-0" /> Birth and remembrance dates follow each
        family member's saved details; you can update them in the family tree.
      </p>
    </section>
  );
}

function ProfileSection({
  profile,
  photoUrl,
  data,
  onEdit,
  onSignOut,
}: {
  profile: Profile | null;
  photoUrl: string | null;
  data: WorkspaceData;
  onEdit: () => void;
  onSignOut: () => void;
}) {
  return (
    <section>
      <PageHeading
        eyebrow="A LITTLE ABOUT YOU"
        title="My profile"
        description="Your account profile is separate from the stories your family keeps."
        icon={<CircleUserRound className="size-5" />}
      >
        <Button variant="outline" className="h-11 rounded-xl" onClick={onEdit}>
          <PencilLine /> Edit my profile
        </Button>
      </PageHeading>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-9">
          <div className="flex items-center gap-5">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Your profile"
                width={72}
                height={72}
                className="size-[72px] shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground">
                {profile?.display_name.slice(0, 1).toUpperCase() || "R"}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Shown to family collaborators
              </p>
              <h2 className="heritage-display mt-1 break-words text-2xl sm:text-3xl">
                {profile?.display_name || "Your name"}
              </h2>
            </div>
          </div>
          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-secondary/55 p-4">
              <p className="text-xs text-muted-foreground">Current family role</p>
              <p className="mt-1 capitalize font-semibold">{data.role}</p>
            </div>
            <div className="rounded-xl bg-secondary/55 p-4">
              <p className="text-xs text-muted-foreground">Family space</p>
              <p className="mt-1 break-words font-semibold">
                {data.family.surname || "Our family"}
              </p>
            </div>
          </div>
        </section>
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
          <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
            <LockKeyhole className="size-5" />
          </span>
          <h2 className="heritage-display mt-4 text-2xl">Kept for your family.</h2>
          <p className="mt-2 leading-6 text-muted-foreground">
            Your profile name and photo are visible to relatives in families you share. Your
            heritage records stay private to their own family collaborators.
          </p>
          <Button variant="outline" className="mt-6 rounded-xl" onClick={onSignOut}>
            <LogOut /> Sign out
          </Button>
        </section>
      </div>
    </section>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          {icon}
          {eyebrow}
        </p>
        <h1 className="heritage-display mt-2 text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary">
          {icon}
        </span>
      </div>
      <p className="heritage-display mt-3 text-3xl">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}

function MemoryCard({
  item,
  album,
  people,
}: {
  item: MediaItem;
  album: AlbumRow | undefined;
  people: Person[];
}) {
  const name = item.caption || fileTitle(item.web_storage_path) || "A family memory";
  const date = formatHeritageDate(eventDateOf(item));
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="aspect-[4/3] bg-secondary/60">
        {item.media_type === "photo" && item.signedUrl ? (
          <img
            src={item.signedUrl}
            alt={name}
            loading="lazy"
            width={640}
            height={480}
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center text-primary">
            {item.media_type === "audio" ? (
              <AudioLines className="size-9" />
            ) : (
              <FileText className="size-9" />
            )}
          </div>
        )}
      </div>
      <div className="break-words p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="line-clamp-3 min-w-0 text-sm font-semibold">{name}</p>
          {item.media_type === "audio" ? (
            <AudioLines className="size-4 shrink-0 text-primary" />
          ) : item.media_type === "document" ? (
            <FileText className="size-4 shrink-0 text-primary" />
          ) : null}
        </div>
        {people.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            With {people.map((person) => person.full_name).join(", ")}
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {album?.title ?? "Family memories"}
          {date ? ` · ${date}` : ""}
        </p>
        {item.media_type === "audio" && item.signedUrl && (
          <audio
            controls
            preload="none"
            src={item.signedUrl}
            className="mt-3 w-full"
            aria-label={`Play ${name}`}
          />
        )}
        {item.media_type === "document" && item.signedUrl && (
          <a
            href={item.signedUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary"
          >
            Open family document <ArrowRight className="size-4" />
          </a>
        )}
      </div>
    </article>
  );
}

function InviteCard({
  invite,
  canManage,
  onRevoked,
  onStale,
}: {
  invite: FamilyInvite;
  canManage: boolean;
  onRevoked: () => void;
  onStale: () => void;
}) {
  const expired = new Date(invite.expires_at).getTime() <= Date.now() && !invite.accepted_at;
  const status = invite.accepted_at ? "Accepted" : expired ? "Expired" : "Waiting to be accepted";
  const copy = async () => {
    const url = `${window.location.origin}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invitation link copied.");
    } catch {
      toast.error("Your browser couldn't copy the link. Open the invitation to copy it manually.");
    }
  };
  return (
    <article className="min-w-0 rounded-xl border border-border p-4">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p
          className="min-w-0 break-words text-sm font-semibold sm:truncate"
          title={invite.invited_email || undefined}
        >
          {invite.invited_email || "Shared invitation link"}
        </p>
        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold capitalize text-secondary-foreground">
          {invite.role}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {status} · expires {formatDate(invite.expires_at.slice(0, 10))}
      </p>
      {!invite.accepted_at && !expired && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void copy()}
            className="h-11 rounded-lg"
          >
            <Copy /> Copy invitation link
          </Button>
          {canManage && (
            <RevokeInviteButton invite={invite} onRevoked={onRevoked} onStale={onStale} />
          )}
        </div>
      )}
    </article>
  );
}

function EmptyState({
  icon,
  title,
  copy,
  action,
}: {
  icon: ReactNode;
  title: string;
  copy: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-72 place-items-center rounded-3xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
      <div className="max-w-md">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
          {icon}
        </span>
        <h2 className="heritage-display mt-4 text-2xl">{title}</h2>
        <p className="mt-2 leading-6 text-muted-foreground">{copy}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

function TreeFallback() {
  return (
    <div className="grid h-[500px] place-items-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin" /> Arranging the family tree…
      </span>
    </div>
  );
}

function LoadingPage({ label }: { label: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background">
      <div className="flex items-center gap-3 rounded-full border border-border bg-card px-5 py-3 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin text-primary" />
        {label}
      </div>
    </main>
  );
}

function EmptyInvitation({ onBack }: { onBack: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
          <MailPlus className="size-5" />
        </span>
        <h1 className="heritage-display mt-5 text-3xl">Your invitation could not be accepted.</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sign in with the invited email, or ask your relative for a fresh link.
        </p>
        <Button className="mt-5 rounded-xl" onClick={onBack}>
          Return to sign in
        </Button>
      </section>
    </main>
  );
}

function BrandLockup({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      to="/"
      className={`flex w-fit items-center gap-3 ${inverse ? "text-sidebar-foreground" : "text-foreground"}`}
    >
      <BrandMark className="size-10" />
      <span className="text-[13px] font-semibold tracking-[0.13em]">HERITAGE ROOTS</span>
    </Link>
  );
}

function RoleIcon({ role }: { role: string }) {
  return role === "owner" ? (
    <Crown className="size-3.5" />
  ) : role === "editor" ? (
    <PencilLine className="size-3.5" />
  ) : (
    <ShieldCheck className="size-3.5" />
  );
}

function dialogTitle(mode: DialogMode) {
  switch (mode) {
    case "person":
      return "A person in your story";
    case "relationship":
      return "Connect family members";
    case "clan":
      return "Clan identity";
    case "praise":
      return "Words worth keeping";
    case "timeline":
      return "A day the family remembers";
    case "album":
      return "A new family album";
    case "invite":
      return "Welcome a relative";
    case "story":
      return "Create a family story";
    case "profile":
      return "Your profile";
    case "upload":
      return "Add family memories";
    case "new-family":
      return "Create another family";
    default:
      return "Your family";
  }
}

function dialogDescription(mode: DialogMode) {
  switch (mode) {
    case "person":
      return "Add what you know now. You can return and fill in more details later.";
    case "relationship":
      return "Choose two people and describe how they are connected.";
    case "clan":
      return "Use the name and description your family recognizes.";
    case "praise":
      return "Keep these words in the form and language your relatives use.";
    case "timeline":
      return "Add a celebration, a move or another family milestone.";
    case "album":
      return "Create a place to gather related family photographs.";
    case "invite":
      return "Choose an Editor or Viewer. Only this family’s Owner can invite relatives.";
    case "story":
      return "Your family chooses what details to share before each story.";
    case "profile":
      return "This profile is separate from the sign-in details for your account.";
    case "upload":
      return "Add a caption, connect a relative and remember when this was made.";
    case "new-family":
      return "Start a new private family space. Your profile remains the same across the families you create.";
    default:
      return "";
  }
}

function formatPoetryType(type: string) {
  const labels: Record<string, string> = {
    dithoko: "Dithoko",
    izithakazelo: "Izithakazelo",
    clan_praises: "Clan praises",
    family_motto: "Family motto",
  };
  return labels[type] ?? "Family words";
}

function formatDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric" }).format(
        parsed,
      );
}
