"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Upload, Loader2 } from "lucide-react";

interface FileUploadProps {
  projectId?: string;
  uploadType?: "avatar" | "resume" | "attachment";
  onUploadComplete?: (url: string, name: string) => void;
  accept?: string;
  maxSize?: number;
  buttonText?: string;
}

export function FileUpload({
  uploadType = "attachment",
  onUploadComplete,
  accept = "image/png,image/jpeg,image/webp,application/pdf",
  maxSize = 2 * 1024 * 1024,
  buttonText = "Upload File",
}: FileUploadProps) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  async function uploadFile(file: File) {
    if (file.size > maxSize) {
      toast({
        title: "File too large",
        description: `Max ${Math.round(maxSize / 1024 / 1024)}MB`,
        variant: "destructive",
      });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("type", uploadType);

    setUploading(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast({
          title: "Upload failed",
          description:
            data && typeof data.error === "string"
              ? data.error
              : "Could not upload this file.",
          variant: "destructive",
        });
        return;
      }

      if (!data || typeof data.url !== "string") {
        toast({
          title: "Upload failed",
          description: "Unexpected server response.",
          variant: "destructive",
        });
        return;
      }

      onUploadComplete?.(data.url, file.name);
      toast({ title: "File uploaded" });
    } catch {
      toast({
        title: "Upload failed",
        description: "Network error while uploading file.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) uploadFile(file);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);

    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  }

  return (
    <div className="relative">
      <input
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        disabled={uploading}
      />
      <div
        className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-border hover:border-muted-foreground/50"
        } ${uploading ? "pointer-events-none opacity-50" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {uploading ? (
          <div className="flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Uploading...</span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2">
            <Upload className="h-4 w-4" />
            <span className="text-sm">{buttonText}</span>
          </div>
        )}
      </div>
    </div>
  );
}