"use client";

import * as React from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  KeyRound,
  Link2,
  List,
  ListOrdered,
  Mic,
  MicOff,
  Quote,
  Radio,
  Redo2,
  Square,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface NoteToolbarProps {
  disabled: boolean;
  zoom: string;
  onZoomChange: (value: string) => void;
  onExecCommand: (cmd: string, value?: string) => void;
  onInsertChecklist: () => void;
  onOpenLinkDialog: () => void;
  onUploadImage: (file: File) => void;
  uploadingImage: boolean;
  onOpenVaultEmbed: () => void;
  canEmbedVault: boolean;
  isListening: boolean;
  isTranscribing: boolean;
  onToggleDictation: () => void;
  isRecordingAudio: boolean;
  onToggleAudioRecording: () => void;
}

export function NoteToolbar({
  disabled,
  zoom,
  onZoomChange,
  onExecCommand,
  onInsertChecklist,
  onOpenLinkDialog,
  onUploadImage,
  uploadingImage,
  onOpenVaultEmbed,
  canEmbedVault,
  isListening,
  isTranscribing,
  onToggleDictation,
  isRecordingAudio,
  onToggleAudioRecording,
}: NoteToolbarProps) {
  const imageInputRef = React.useRef<HTMLInputElement>(null);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadImage(file);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  return (
    <div className="px-3 py-2 border-b border-border/50 bg-card/90">
      <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide bg-muted/40 dark:bg-muted/20 border border-border/40 rounded-full px-2.5 py-1">
        <Input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleImagePick}
          placeholder="Select image to insert"
          className="hidden"
        />

        {/* Undo / Redo */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("undo")}
          title="Undo"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("redo")}
          title="Redo"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </Button>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Zoom selector (exact Google Docs cue) */}
        <Select value={zoom} onValueChange={onZoomChange}>
          <SelectTrigger className="h-7 w-[74px] text-xs border-0 bg-transparent hover:bg-muted rounded-lg px-2 shrink-0 cursor-pointer">
            <SelectValue placeholder="100%" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="90%">90%</SelectItem>
            <SelectItem value="100%">100%</SelectItem>
            <SelectItem value="110%">110%</SelectItem>
            <SelectItem value="125%">125%</SelectItem>
          </SelectContent>
        </Select>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Headings */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("formatBlock", "H1")}
          title="Heading 1"
        >
          <Heading1 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("formatBlock", "H2")}
          title="Heading 2"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("formatBlock", "H3")}
          title="Heading 3"
        >
          <Heading3 className="h-3.5 w-3.5" />
        </Button>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Text formatting */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("bold")}
          title="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("italic")}
          title="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("underline")}
          title="Underline"
        >
          <Underline className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("strikeThrough")}
          title="Strikethrough"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </Button>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Alignment */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("justifyLeft")}
          title="Align Left"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("justifyCenter")}
          title="Align Center"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("justifyRight")}
          title="Align Right"
        >
          <AlignRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("justifyFull")}
          title="Justify"
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </Button>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Lists & Blocks */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("insertUnorderedList")}
          title="Bullet List"
        >
          <List className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("insertOrderedList")}
          title="Numbered List"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={onInsertChecklist}
          title="Checklist Item"
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("formatBlock", "BLOCKQUOTE")}
          title="Blockquote"
        >
          <Quote className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("formatBlock", "PRE")}
          title="Code Block"
        >
          <Code className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 text-destructive/80 hover:text-destructive cursor-pointer"
          disabled={disabled}
          onClick={() => onExecCommand("removeFormat")}
          title="Clear Formatting"
        >
          <Eraser className="h-3.5 w-3.5" />
        </Button>

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Insert Link, Image, Vault */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={onOpenLinkDialog}
          title="Insert Link"
        >
          <Link2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled || uploadingImage}
          onClick={() => imageInputRef.current?.click()}
          title="Upload & Insert Image"
        >
          <ImagePlus className="h-3.5 w-3.5" />
        </Button>
        {canEmbedVault && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2.5 text-xs gap-1 rounded-lg shrink-0 cursor-pointer"
            disabled={disabled}
            onClick={onOpenVaultEmbed}
            title="Embed Vault Credential Reference"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-500" />
            <span className="hidden sm:inline">Vault</span>
          </Button>
        )}

        <div className="h-4 w-px bg-border mx-1 shrink-0" />

        {/* Voice Dictation & Audio Note */}
        <Button
          type="button"
          variant={isListening ? "destructive" : "ghost"}
          size="sm"
          className={cn(
            "h-7 px-2.5 text-xs gap-1 rounded-lg shrink-0 cursor-pointer",
            isListening && "animate-pulse"
          )}
          disabled={disabled || isTranscribing}
          onClick={onToggleDictation}
          title="Voice Dictation (Gemini Transcribe)"
        >
          {isListening ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-primary" />
          )}
          <span className="hidden sm:inline">
            {isTranscribing
              ? "Transcribing..."
              : isListening
                ? "Stop Dictation"
                : "Dictate"}
          </span>
        </Button>

        <Button
          type="button"
          variant={isRecordingAudio ? "destructive" : "ghost"}
          size="sm"
          className="h-7 px-2.5 text-xs gap-1 rounded-lg shrink-0 cursor-pointer"
          disabled={disabled}
          onClick={onToggleAudioRecording}
          title="Record Voice Memo Attachment"
        >
          {isRecordingAudio ? (
            <Square className="h-3 w-3 fill-current" />
          ) : (
            <Radio className="h-3.5 w-3.5 text-rose-500" />
          )}
          <span className="hidden sm:inline">
            {isRecordingAudio ? "Stop Audio" : "Voice Note"}
          </span>
        </Button>
      </div>
    </div>
  );
}
