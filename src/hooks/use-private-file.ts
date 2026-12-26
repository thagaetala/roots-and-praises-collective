import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

async function fetchPrivateFile(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from("heritage-media")
    // A new address each time, so the person's access is checked now and never answered from an
    // earlier copy kept along the way.
    .download(path, { cacheNonce: crypto.randomUUID() });
  if (error) throw error;
  return data;
}

/**
 * One of the family's private files, fetched with the signed-in person's own access once `wanted`.
 * There is no address that works without signing in, so nothing can be passed on or kept in use
 * after someone's access is removed.
 */
export function usePrivateFile(path: string | null | undefined, wanted: boolean) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["private-file", path],
    enabled: Boolean(path) && wanted,
    queryFn: () => fetchPrivateFile(path ?? ""),
    // A stored file never changes; a new photo gets a new path.
    staleTime: Infinity,
    retry: 1,
  });
  return { file: data ?? null, failed: isError, retry: () => void refetch() };
}

/** An address for showing a fetched file on this page only. */
export function usePageLink(file: Blob | null) {
  const [link, setLink] = useState("");
  useEffect(() => {
    if (!file) return;
    if (file.type.includes("svg")) {
      // A drawing can carry scripts. This kind of address never runs them as part of the app, even
      // when the picture is opened in its own tab.
      const reader = new FileReader();
      reader.onload = () => setLink(String(reader.result));
      reader.readAsDataURL(file);
      return () => {
        reader.onload = null;
        setLink("");
      };
    }
    const url = URL.createObjectURL(file);
    setLink(url);
    return () => {
      URL.revokeObjectURL(url);
      setLink("");
    };
  }, [file]);
  return link;
}
