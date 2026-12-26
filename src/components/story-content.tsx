/** Render a small, safe Markdown subset as React text, never as HTML. */
export function StoryContent({ content }: { content: string }) {
  const blocks: string[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push(paragraph.join("\n"));
    paragraph = [];
  };
  for (const line of content.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*#{1,6}/.test(line)) {
      flush();
      blocks.push(line);
    } else if (!line.trim()) flush();
    else paragraph.push(line);
  }
  flush();
  return (
    <div className="space-y-5 wrap-anywhere font-serif text-base leading-8 text-foreground/85">
      {blocks
        .filter((block) => block.trim())
        .map((block, index) => {
          const heading = /^\s*#{1,6}/.test(block);
          const text = block.replace(/^\s*#{1,6}\s*/gm, "").replace(/\s*#+\s*$/gm, "");
          const words = text
            .split(/(\*\*[^*]+\*\*)/g)
            .map((part, i) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={i}>{part.slice(2, -2)}</strong>
              ) : (
                part.replace(/\*\*/g, "")
              ),
            );
          return heading ? (
            <h3 key={index} className="heritage-display text-2xl text-foreground">
              {words}
            </h3>
          ) : (
            <p key={index} className="whitespace-pre-wrap">
              {words}
            </p>
          );
        })}
    </div>
  );
}
