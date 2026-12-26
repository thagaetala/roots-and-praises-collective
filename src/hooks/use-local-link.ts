import { useEffect, useState } from "react";

/** A link for playing a file before it is stored. */
export function useLocalLink(file: File | null) {
  const [link, setLink] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLink(url);
    return () => {
      URL.revokeObjectURL(url);
      setLink("");
    };
  }, [file]);
  return link;
}
