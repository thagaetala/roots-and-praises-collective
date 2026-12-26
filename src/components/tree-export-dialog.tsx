import { useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { FileSpreadsheet, GitBranch, Printer, ShieldCheck } from "lucide-react";
import { FamilySummary } from "@/components/family-summary";
import { FormError } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { downloadText } from "@/lib/download";
import { exportFilename, exportToCsv, exportToGedcom } from "@/lib/tree-export";

/** Three ways for an Owner to take the family tree along; every file is made on their own device. */
export function TreeExportDialog({ data }: { data: FamilyWorkspace }) {
  const [saved, setSaved] = useState("");
  const [problem, setProblem] = useState("");
  // The paper version is added only when it is asked for, and stays until the dialog closes.
  const [printing, setPrinting] = useState(false);
  const { family, people, relationships } = data;

  const save = (extension: "ged" | "csv") => {
    setSaved("");
    setProblem("");
    try {
      const filename = exportFilename(family.surname, extension);
      if (extension === "ged")
        downloadText(
          exportToGedcom(family, people, relationships),
          filename,
          "application/x-gedcom",
        );
      else downloadText(exportToCsv(people, relationships), filename, "text/csv");
      setSaved(filename);
    } catch {
      setProblem("The file couldn’t be prepared. Nothing in your family tree has changed.");
    }
  };
  const print = () => {
    setSaved("");
    setProblem("");
    flushSync(() => setPrinting(true));
    window.print();
  };

  return (
    <div className="min-w-0 space-y-4">
      <p className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl bg-accent/50 p-4 text-sm leading-6 text-accent-foreground">
        <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
        <span>
          <strong>Keep this file safe.</strong> It holds private family information, including
          details of living relatives and children, and Setlogo can’t protect a copy outside the
          app. Store it carefully and share it only with permission, as POPIA requires.
        </span>
      </p>
      <ExportCard
        icon={<GitBranch />}
        title="GEDCOM (.ged)"
        action="Download GEDCOM"
        onAction={() => save("ged")}
      >
        Compatible with MyHeritage, FamilySearch and Ancestry. This keeps the most detail about how
        relatives are connected.
      </ExportCard>
      <ExportCard
        icon={<FileSpreadsheet />}
        title="Excel / Spreadsheet (.csv)"
        action="Download spreadsheet"
        onAction={() => save("csv")}
      >
        Opens in Microsoft Excel and Google Sheets, with clan, village and province columns. If
        Excel puts everything in one column, use Data → From Text/CSV instead.
      </ExportCard>
      <ExportCard
        icon={<Printer />}
        title="Print / Save PDF summary"
        action="Print or save as PDF"
        onAction={print}
      >
        Clan praises, a list of relatives by generation and your timeline, laid out for paper. To
        keep a PDF, choose “Save as PDF” in the print window.
      </ExportCard>
      {saved && (
        <p role="status" className="rounded-xl bg-secondary p-4 text-sm leading-6">
          <strong className="wrap-anywhere">{saved}</strong> is ready. Look in your device’s
          downloads.
        </p>
      )}
      <FormError message={problem} />
      <p className="text-sm leading-6 text-muted-foreground">
        Photos and recordings are not included. For all your written records, prepare the family
        archive on the Relatives page.
      </p>
      {printing && createPortal(<FamilySummary data={data} />, document.body)}
    </div>
  );
}

function ExportCard({
  icon,
  title,
  action,
  onAction,
  children,
}: {
  icon: ReactNode;
  title: string;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary [&>svg]:size-5">
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{children}</p>
      </div>
      <Button className="col-span-2 h-12 rounded-xl shadow-none" onClick={onAction}>
        {action}
      </Button>
    </section>
  );
}
