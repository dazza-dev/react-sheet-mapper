import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import type { Messages, Icons } from '../types';
import { IconUpload, IconFile } from '../icons';

/** Props passed to a custom dropzone renderer. */
export interface DropzoneRenderProps {
    /** Opens the native file picker. */
    open: () => void;
    isDragging: boolean;
    file: File | null;
}

export interface SheetDropzoneProps {
    file: File | null;
    messages: Messages;
    accept?: string;
    icons?: Icons;
    onFileSelected?: (file: File) => void;
    onReset?: () => void;
    /** Replaces the whole dropzone area. */
    renderDropzone?: (props: DropzoneRenderProps) => ReactNode;
}

export interface SheetDropzoneHandle {
    open: () => void;
}

/** File picker area with drag-and-drop and a hidden file input. */
export const SheetDropzone = forwardRef<SheetDropzoneHandle, SheetDropzoneProps>(function SheetDropzone(
    { file, messages, accept, icons, onFileSelected, onReset, renderDropzone },
    ref,
) {
    const UploadIcon = icons?.upload ?? IconUpload;
    const FileIcon = icons?.file ?? IconFile;
    const inputRef = useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = useState(false);

    function open() {
        inputRef.current?.click();
    }

    useImperativeHandle(ref, () => ({ open }));

    function onInputChange(e: ChangeEvent<HTMLInputElement>) {
        const f = e.target.files?.[0];
        if (f) onFileSelected?.(f);
        e.target.value = '';
    }

    function onDrop(e: DragEvent) {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer?.files?.[0];
        if (f) onFileSelected?.(f);
    }

    const areaClass = [
        'rsm-dropzone__area',
        isDragging && 'rsm-dropzone__area--over',
        file && 'rsm-dropzone__area--has-file',
    ].filter(Boolean).join(' ');

    return (
        <div className="rsm-dropzone">
            {renderDropzone ? renderDropzone({ open, isDragging, file }) : (
                <div
                    className={areaClass}
                    role="group"
                    aria-label={messages.dropzone.title}
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                    onDrop={onDrop}
                >
                    {!file ? (
                        <>
                            <div className="rsm-dropzone__icon">
                                <UploadIcon width={48} height={48} aria-hidden="true" />
                            </div>
                            <p className="rsm-dropzone__title">{messages.dropzone.title}</p>
                            <p className="rsm-dropzone__subtitle">{messages.dropzone.subtitle}</p>
                            <button type="button" className="rsm-btn rsm-btn--primary" onClick={open}>
                                {messages.dropzone.button}
                            </button>
                        </>
                    ) : (
                        <>
                            <div className="rsm-dropzone__icon rsm-dropzone__icon--success">
                                <FileIcon width={48} height={48} aria-hidden="true" />
                            </div>
                            <p className="rsm-dropzone__filename">{file.name}</p>
                            <button type="button" className="rsm-btn rsm-btn--secondary" onClick={onReset}>
                                {messages.dropzone.changeFile}
                            </button>
                        </>
                    )}
                </div>
            )}

            <input
                ref={inputRef}
                type="file"
                accept={accept}
                aria-label={messages.dropzone.button}
                className="rsm-dropzone__input"
                onChange={onInputChange}
            />
        </div>
    );
});
