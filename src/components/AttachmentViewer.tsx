import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Paperclip, X } from 'lucide-react';
import { fetchAuthenticatedAttachmentBlob } from '../api';
import type { ComplaintAttachment } from '../types';

interface AttachmentListProps {
  token: string;
  attachments: ComplaintAttachment[];
}

export function AttachmentList({ token, attachments }: AttachmentListProps) {
  const [previewItem, setPreviewItem] = useState<{
    att: ComplaintAttachment;
    objectUrl: string;
  } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewItem?.objectUrl) {
        URL.revokeObjectURL(previewItem.objectUrl);
      }
    };
  }, [previewItem]);

  if (attachments.length === 0) {
    return (
      <p className="text-xs text-slate-500">No attachments included.</p>
    );
  }

  async function handleOpen(att: ComplaintAttachment) {
    setError(null);
    setLoadingId(att.id);
    try {
      const url = await fetchAuthenticatedAttachmentBlob(token, att.id);
      if (att.mime_type.startsWith('image/')) {
        if (previewItem?.objectUrl) {
          URL.revokeObjectURL(previewItem.objectUrl);
        }
        setPreviewItem({ att, objectUrl: url });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = att.label;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open file.');
    } finally {
      setLoadingId(null);
    }
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {attachments.map((att) => {
          const isImage = att.mime_type.startsWith('image/');
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => handleOpen(att)}
              disabled={loadingId === att.id}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isImage ? (
                <Eye className="h-3.5 w-3.5 text-blue-600" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="font-mono">{att.label}</span>
              <span className="text-slate-400 tabular-nums">
                ({formatBytes(att.size_bytes)})
              </span>
              {!isImage && <Download className="h-3 w-3 text-slate-400" />}
            </button>
          );
        })}
      </div>

      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Attachment preview"
        >
          <div className="relative max-w-3xl w-full bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <Paperclip className="h-4 w-4 text-blue-600" />
                <span className="font-mono">{previewItem.att.label}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewItem.objectUrl}
                  download={previewItem.att.label}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewItem.objectUrl}
                alt={previewItem.att.label}
                className="max-h-[68vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
