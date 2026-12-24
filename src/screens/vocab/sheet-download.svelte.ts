import { errorText } from "../../domain/format";
import type { SheetLayout } from "../../domain/vocab/sheet";
import { downloadFile } from "../../state/download";
import { sheetFileName, type SheetFileKind } from "./sheet-make";
import { sheetPdf, type PdfOptions } from "./sheet-render";

/** 紙面の PDF のメニュー（解く画面と採点画面で共通の状態） */
export class SheetDownload {
  menuOpen = $state(false);
  busy = $state(false);
  error = $state("");

  async save(sheet: SheetLayout, kind: SheetFileKind, o: PdfOptions) {
    if (this.busy) return;
    this.busy = true;
    this.error = "";
    this.menuOpen = false;
    try {
      const bytes = await sheetPdf(sheet, o);
      downloadFile(
        new Blob([bytes as BlobPart], { type: "application/pdf" }),
        sheetFileName(kind),
      );
    } catch (e) {
      this.error = `PDF を作れませんでした: ${errorText(e)}`;
    } finally {
      this.busy = false;
    }
  }
}
