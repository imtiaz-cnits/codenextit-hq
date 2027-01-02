"use client";

import * as React from "react";
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  Folder,
  Loader2,
  Pin,
  Save,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  toggleNoteFavorite,
  toggleNotePin,
  updateNote,
  type NoteDto,
  type NoteFolderDto,
  type NoteVaultEmbedOption,
} from "@/app/actions/notes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAudioRecorder } from "@/hooks/use-audio-recorder";
import { useSpeechToText } from "@/hooks/use-speech-to-text";
import { formatDate } from "@/lib/format";
import { escapeHtml, isSafeUrl, sanitizeNoteHtml } from "@/lib/sanitize-html";
import { cn } from "@/lib/utils";
import { VaultEmbedDialog } from "./note-dialogs";
import { NoteToolbar } from "./note-toolbar";

interface NoteEditorPanelProps {
  note: NoteDto;
  folders: NoteFolderDto[];
  clients: Array<{ id: string; companyName: string }>;
  vaultOptions: NoteVaultEmbedOption[];
  onBack: () => void;
  onSaved: (noteId: string, patch: Partial<NoteDto>) => void;
  onShare: (note: NoteDto) => void;
  onDelete: (note: NoteDto) => void;
}

type SaveState = "saved" | "unsaved" | "saving";

export function NoteEditorPanel({
  note,
  folders,
  clients,
  vaultOptions,
  onBack,
  onSaved,
  onShare,
  onDelete,
}: NoteEditorPanelProps) {
  const [title, setTitle] = React.useState(note.title);
  const [clientId, setClientId] = React.useState<string>(note.clientId ?? "__NONE__");
  const [folderId, setFolderId] = React.useState<string>(note.folderId ?? "__UNFILED__");
  const [audioUrl, setAudioUrl] = React.useState<string | null>(note.audioUrl);
  const [saveState, setSaveState] = React.useState<SaveState>("saved");
  const [zoom, setZoom] = React.useState("100%");
  const [uploadingImage, setUploadingImage] = React.useState(false);

  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkLabel, setLinkLabel] = React.useState("");
  const [vaultDialogOpen, setVaultDialogOpen] = React.useState(false);

  const editorRef = React.useRef<HTMLDivElement>(null);
  const autoSaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLoadedNoteIdRef = React.useRef<string | null>(null);

  const {
    isListening,
    isTranscribing,
    transcript,
    startListening,
    stopListening,
    setTranscript,
  } = useSpeechToText();

  const {
    isRecording: isRecordingAudio,
    audioBlob,
    startRecording,
    stopRecording,
    uploadAudio,
    setAudioBlob,
  } = useAudioRecorder();

  const canEdit = note.permissionLevel === "EDIT";
  const editableFolders = React.useMemo(
    () => folders.filter((f) => f.permissionLevel === "EDIT"),
    [folders]
  );

  // Hydrate sanitized HTML whenever switching note
  React.useEffect(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (lastLoadedNoteIdRef.current !== note.id) {
      lastLoadedNoteIdRef.current = note.id;
      setTitle(note.title);
      setClientId(note.clientId ?? "__NONE__");
      setFolderId(note.folderId ?? "__UNFILED__");
      setAudioUrl(note.audioUrl);
      setSaveState("saved");
      if (editorRef.current) {
        editorRef.current.innerHTML = sanitizeNoteHtml(note.content);
      }
    }
  }, [note]);

  const persistCurrentNote = React.useCallback(
    async (overrides?: {
      title?: string;
      folderId?: string | null;
      clientId?: string | null;
      audioFileId?: string | null;
      audioUrl?: string | null;
    }) => {
      if (!canEdit) return;
      const nextTitle = (overrides?.title ?? title).trim() || "Untitled Document";
      const nextFolder =
        overrides && "folderId" in overrides
          ? overrides.folderId
          : folderId === "__UNFILED__"
            ? null
            : folderId;
      const nextClient =
        overrides && "clientId" in overrides
          ? overrides.clientId
          : clientId === "__NONE__"
            ? null
            : clientId;
      const rawHtml = editorRef.current?.innerHTML ?? note.content;
      const safeHtml = sanitizeNoteHtml(rawHtml);

      setSaveState("saving");
      const res = await updateNote({
        id: note.id,
        title: nextTitle,
        content: safeHtml,
        folderId: nextFolder,
        clientId: nextClient,
        ...(overrides && "audioFileId" in overrides
          ? { audioFileId: overrides.audioFileId, audioUrl: overrides.audioUrl }
          : {}),
      });

      if (!res.ok) {
        setSaveState("unsaved");
        toast.error(res.error);
        return;
      }

      setSaveState("saved");
      onSaved(note.id, {
        title: nextTitle,
        content: safeHtml,
        folderId: nextFolder,
        folderName: nextFolder
          ? folders.find((f) => f.id === nextFolder)?.name ?? null
          : null,
        clientId: nextClient,
        clientName: nextClient
          ? clients.find((c) => c.id === nextClient)?.companyName ?? null
          : null,
        ...(overrides && "audioUrl" in overrides
          ? { audioUrl: overrides.audioUrl ?? null }
          : {}),
        updatedAt: res.data.updatedAt,
      });
    },
    [note, canEdit, title, folderId, clientId, folders, clients, onSaved]
  );

  const scheduleAutoSave = React.useCallback(() => {
    if (!canEdit) return;
    setSaveState("unsaved");
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      void persistCurrentNote();
    }, 1200);
  }, [canEdit, persistCurrentNote]);

  // Flush unsaved edits cleanly before returning to Drive dashboard
  const handleBack = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
      if (canEdit && saveState === "unsaved") {
        await persistCurrentNote();
      }
    }
    onBack();
  };

  // Append transcribed dictation when finished
  React.useEffect(() => {
    if (
      !isListening &&
      !isTranscribing &&
      transcript.trim() &&
      canEdit &&
      editorRef.current
    ) {
      const safe = escapeHtml(transcript.trim());
      editorRef.current.insertAdjacentHTML("beforeend", `<p>${safe}</p>`);
      setTranscript("");
      scheduleAutoSave();
      toast.success("Dictation inserted");
    }
  }, [isListening, isTranscribing, transcript, canEdit, setTranscript, scheduleAutoSave]);

  // Auto-upload finished voice memo
  React.useEffect(() => {
    if (!audioBlob || !canEdit) return;
    const blob = audioBlob;
    setAudioBlob(null);
    void (async () => {
      const uploaded = await uploadAudio(note.id, blob);
      if (!uploaded) {
        toast.error("Failed to save voice note");
        return;
      }
      setAudioUrl(uploaded.url);
      await persistCurrentNote({ audioFileId: uploaded.id, audioUrl: uploaded.url });
      toast.success("Voice note attached");
    })();
  }, [audioBlob, note.id, canEdit, setAudioBlob, uploadAudio, persistCurrentNote]);

  React.useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const handleExecCommand = (cmd: string, value?: string) => {
    if (!canEdit || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, value);
    scheduleAutoSave();
  };

  const handleInsertChecklist = () => {
    if (!canEdit || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(
      "insertHTML",
      false,
      `<p><input type="checkbox" /> <span>Task item</span></p>`
    );
    scheduleAutoSave();
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !editorRef.current) return;
    const trimmedUrl = linkUrl.trim();
    if (!isSafeUrl(trimmedUrl)) {
      toast.error("Please enter a valid http://, https://, or mailto: URL");
      return;
    }
    const label = escapeHtml(linkLabel.trim() || trimmedUrl);
    const safeHref = escapeHtml(trimmedUrl);
    editorRef.current.focus();
    document.execCommand(
      "insertHTML",
      false,
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>&nbsp;`
    );
    setLinkUrl("");
    setLinkLabel("");
    setLinkDialogOpen(false);
    scheduleAutoSave();
  };

  const handleUploadImage = async (file: File) => {
    if (!canEdit) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "NOTE_ASSET");
      fd.append("entityId", note.id);
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const json = (await res.json()) as {
        url?: string;
        originalName?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        toast.error(json.error ?? "Image upload failed");
        return;
      }
      if (editorRef.current) {
        const alt = escapeHtml(json.originalName ?? "Image");
        const src = escapeHtml(json.url);
        editorRef.current.insertAdjacentHTML(
          "beforeend",
          `<p><img src="${src}" alt="${alt}" style="max-width:100%;border-radius:10px;" /></p>`
        );
        scheduleAutoSave();
      }
      toast.success("Image embedded");
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  // v1 warm amber-tinted Vault Embed Card HTML (sanitized on save)
  const handleEmbedVault = (item: NoteVaultEmbedOption) => {
    if (!canEdit || !editorRef.current) return;
    const safeTitle = escapeHtml(item.title);
    const safeUser = escapeHtml(item.username ?? "—");
    const safeFolder = escapeHtml(item.folderName ?? "Personal");
    const block = `<div data-vault-id="${escapeHtml(item.id)}" style="border:1px solid rgba(245,158,11,0.35);border-radius:12px;padding:12px 16px;margin:10px 0;background-color:rgba(245,158,11,0.08);"><strong>Vault Credential: ${safeTitle}</strong><br/><small>User: ${safeUser} &bull; Folder: ${safeFolder} &bull; <a href="/vault" target="_blank" rel="noopener noreferrer">Open in Vault</a></small></div><p><br/></p>`;
    editorRef.current.insertAdjacentHTML("beforeend", block);
    scheduleAutoSave();
    toast.success("Vault reference inserted");
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!canEdit) return;
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    const safeInsert = html
      ? sanitizeNoteHtml(html)
      : escapeHtml(text).replace(/\r?\n/g, "<br/>");
    document.execCommand("insertHTML", false, safeInsert);
    scheduleAutoSave();
  };

  const handleTogglePin = async () => {
    if (!canEdit) return;
    const next = !note.isPinned;
    const res = await toggleNotePin(note.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onSaved(note.id, { isPinned: next });
  };

  const handleToggleFavorite = async () => {
    if (!canEdit) return;
    const next = !note.isFavorite;
    const res = await toggleNoteFavorite(note.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onSaved(note.id, { isFavorite: next });
  };

  const zoomFactor = Number.parseInt(zoom, 10) / 100;

  return (
    <div className="-mx-4 -mt-4 -mb-4 md:-mx-6 md:-mt-6 md:-mb-6 lg:-mx-8 lg:-mt-8 lg:-mb-8 pt-2 px-2 pb-0 md:pt-2.5 md:px-2.5 lg:pt-3 lg:px-3 flex flex-col gap-2">
      {/* GOOGLE DOCS A4 EDITOR CANVAS VIEW */}
      <div className="flex flex-col bg-slate-50 dark:bg-slate-950 rounded-3xl border border-border/40 shadow-sm overflow-hidden h-[calc(100vh-88px)] min-h-[600px]">
        {/* Sticky Top Header & Formatting Toolbar */}
        <div className="bg-card shadow-sm rounded-t-3xl shrink-0">
          <div className="flex flex-wrap items-center justify-between border-b border-border/50 bg-card py-2.5 px-3 rounded-t-3xl gap-2.5">
            {/* Left: Circular Back Button + Inline Document Title */}
            <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void handleBack()}
                className="h-8 w-8 rounded-full border border-border bg-background hover:bg-muted shrink-0 cursor-pointer"
                title="Back to Notes"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>

              {canEdit ? (
                <Input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    scheduleAutoSave();
                  }}
                  placeholder="Untitled Document"
                  className="text-base md:text-lg font-bold bg-transparent border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-1 h-8 flex-1 min-w-[140px]"
                />
              ) : (
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <h2 className="text-base md:text-lg font-bold truncate">
                    {title || "Untitled Document"}
                  </h2>
                  <Badge variant="secondary" className="text-[10px] shrink-0">
                    Read-Only
                  </Badge>
                </div>
              )}
            </div>

            {/* Right: Move Popover, Cloud Save Pill, Pin/Favorite, Share, Save, Delete */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {canEdit && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-xl border border-border bg-background hover:bg-muted cursor-pointer shrink-0"
                      title="Move Document"
                    >
                      <Folder className="h-4 w-4 text-primary" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[280px] p-4 bg-card border border-border/60 rounded-2xl shadow-xl z-30"
                    align="end"
                  >
                    <h4 className="font-semibold text-sm mb-3 flex items-center gap-1.5">
                      <Folder className="h-4 w-4 text-primary" /> Move Document
                    </h4>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Client Folder
                        </span>
                        <Select
                          value={clientId}
                          onValueChange={(v) => {
                            setClientId(v);
                            void persistCurrentNote({
                              clientId: v === "__NONE__" ? null : v,
                            });
                          }}
                        >
                          <SelectTrigger className="h-9 text-xs border border-border/60 bg-muted/20 hover:bg-muted/45 rounded-xl px-2.5 font-semibold w-full cursor-pointer">
                            <SelectValue placeholder="Internal / Personal" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__NONE__">Internal / Personal</SelectItem>
                            {clients.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.companyName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Subfolder
                        </span>
                        <Select
                          value={folderId}
                          onValueChange={(v) => {
                            setFolderId(v);
                            void persistCurrentNote({
                              folderId: v === "__UNFILED__" ? null : v,
                            });
                          }}
                        >
                          <SelectTrigger className="h-9 text-xs border border-border/60 bg-muted/20 hover:bg-muted/45 rounded-xl px-2.5 font-semibold w-full cursor-pointer">
                            <SelectValue placeholder="Root Folder" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__UNFILED__">Root Folder</SelectItem>
                            {editableFolders.map((f) => (
                              <SelectItem key={f.id} value={f.id}>
                                {f.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {/* v1 Cloud Status Badge */}
              <div
                className={cn(
                  "flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-xl border text-xs font-semibold select-none shrink-0 h-8 transition-colors duration-200",
                  saveState === "unsaved"
                    ? "bg-amber-500/5 dark:bg-amber-500/10 border-amber-500/15 text-amber-600 dark:text-amber-500"
                    : "bg-emerald-500/5 dark:bg-emerald-500/10 border-emerald-500/15 text-emerald-600 dark:text-emerald-500"
                )}
                title={`Last saved ${formatDate(note.updatedAt)}`}
              >
                {saveState === "saving" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                    <span className="hidden sm:inline">Saving...</span>
                  </>
                ) : saveState === "saved" ? (
                  <>
                    <Cloud className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Saved to Cloud</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="h-4 w-4 shrink-0 text-amber-500" />
                    <span className="hidden sm:inline">Unsaved</span>
                  </>
                )}
              </div>

              {canEdit && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl cursor-pointer"
                    onClick={() => void handleToggleFavorite()}
                    title={note.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  >
                    <Star
                      className={cn(
                        "h-4 w-4",
                        note.isFavorite
                          ? "text-yellow-500 fill-yellow-500"
                          : "text-muted-foreground"
                      )}
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl cursor-pointer"
                    onClick={() => void handleTogglePin()}
                    title={note.isPinned ? "Unpin document" : "Pin document"}
                  >
                    <Pin
                      className={cn(
                        "h-4 w-4",
                        note.isPinned
                          ? "text-primary fill-primary"
                          : "text-muted-foreground"
                      )}
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onShare(note)}
                    className="h-8 rounded-xl border-border/60 hover:bg-muted/40 text-xs gap-1.5 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Share Access</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void persistCurrentNote()}
                    disabled={saveState === "saving"}
                    className="h-8 rounded-xl border-border/60 text-xs gap-1.5 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Save</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                    onClick={() => onDelete(note)}
                    title="Delete document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Formatting & Media Pill Toolbar */}
          <NoteToolbar
            disabled={!canEdit}
            zoom={zoom}
            onZoomChange={setZoom}
            onExecCommand={handleExecCommand}
            onInsertChecklist={handleInsertChecklist}
            onOpenLinkDialog={() => setLinkDialogOpen(true)}
            onUploadImage={(file) => void handleUploadImage(file)}
            uploadingImage={uploadingImage}
            onOpenVaultEmbed={() => setVaultDialogOpen(true)}
            canEmbedVault={vaultOptions.length > 0}
            isListening={isListening}
            isTranscribing={isTranscribing}
            onToggleDictation={() => {
              if (isListening) void stopListening();
              else
                void startListening().catch(() =>
                  toast.error("Microphone permission denied")
                );
            }}
            isRecordingAudio={isRecordingAudio}
            onToggleAudioRecording={() => {
              if (isRecordingAudio) stopRecording();
              else
                void startRecording().catch(() =>
                  toast.error("Microphone permission denied")
                );
            }}
          />

          {/* Optional Voice Memo Player */}
          {audioUrl && (
            <div className="px-4 py-2 border-b border-border/40 bg-muted/20 flex items-center gap-3">
              <span className="text-xs font-medium text-muted-foreground shrink-0">
                Voice Note:
              </span>
              <audio src={audioUrl} controls preload="metadata" className="h-8 flex-1" />
            </div>
          )}
        </div>

        {/* Centered Google Docs A4 Paper Sheet Backdrop */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6 flex justify-center">
          <div className="w-full max-w-[850px] min-h-[72vh] h-fit bg-card border border-border/40 shadow-sm rounded-2xl px-6 sm:px-12 py-8 md:py-10">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-border/30 text-[11px] text-muted-foreground select-none">
              <span>
                Author:{" "}
                <span className="font-medium text-foreground">
                  {note.createdByName ?? "Staff"}
                </span>
                {note.folderName && (
                  <>
                    {" "}
                    • Folder:{" "}
                    <span className="font-medium text-primary">{note.folderName}</span>
                  </>
                )}
              </span>
              <span>
                Updated {formatDate(note.updatedAt)}
                {note.sharedWith.length > 0
                  ? ` • Shared with ${note.sharedWith.length} staff`
                  : ""}
              </span>
            </div>

            <div
              ref={editorRef}
              contentEditable={canEdit}
              suppressContentEditableWarning
              onInput={scheduleAutoSave}
              onPaste={handlePaste}
              style={{
                zoom: zoomFactor !== 1 ? zoomFactor : undefined,
              }}
              className="editor-content min-h-[520px] outline-none prose prose-sm dark:prose-invert max-w-none leading-relaxed text-foreground [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:italic [&_pre]:bg-muted/60 [&_pre]:p-3 [&_pre]:rounded-xl [&_a]:text-primary [&_a]:underline"
            />
          </div>
        </div>
      </div>

      {/* Insert Link Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="max-w-[420px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
          <DialogHeader>
            <DialogTitle>Insert Hyperlink</DialogTitle>
            <DialogDescription>
              Only safe http://, https://, and mailto: URLs are allowed.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInsertLink} className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="link-url" className="text-xs">
                URL
              </Label>
              <Input
                id="link-url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="e.g. https://docs.codenextit.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="link-label" className="text-xs">
                Display Text (Optional)
              </Label>
              <Input
                id="link-label"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="e.g. Architecture Docs"
              />
            </div>
            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLinkDialogOpen(false)}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl cursor-pointer">
                Insert Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <VaultEmbedDialog
        open={vaultDialogOpen}
        onOpenChange={setVaultDialogOpen}
        options={vaultOptions}
        onPick={handleEmbedVault}
      />
    </div>
  );
}
