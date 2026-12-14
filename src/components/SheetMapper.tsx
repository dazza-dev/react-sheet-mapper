import { useRef } from 'react';
import type { ReactNode } from 'react';
import type {
    SchemaField,
    MappedResult,
    MappingOutput,
    Locale,
    MessagesOverride,
    Icons,
    MatcherFn,
    TransformFn,
    RowIssue,
    RowValidator,
    SheetMapperError,
} from '../types';
import { toRows } from '../utils/toRows';
import { useSheetMapperCore, mappingOf } from '../hooks/useSheetMapper';
import { getMessages } from '../i18n';
import { SheetDropzone } from './SheetDropzone';
import type { DropzoneRenderProps } from './SheetDropzone';
import { ColumnCard } from './ColumnCard';
import type { ColumnHeaderRenderProps, ColumnSelectRenderProps } from './ColumnCard';
import { IconFile, IconCheck, IconBan, IconAlert, IconSpinner, IconUpload } from '../icons';

/** Props passed to `renderError`. */
export interface ErrorRenderProps {
    error: SheetMapperError;
    dismiss: () => void;
}

/** Props passed to `renderIssues`. */
export interface IssuesRenderProps {
    issues: RowIssue[];
    /** Spreadsheet row number for an issue. */
    row: (issue: RowIssue) => number;
    /** Runs the whole validation again. */
    recheck: () => Promise<void>;
}

/** Props passed to `renderConfirm`. */
export interface ConfirmRenderProps {
    validate: () => Promise<void>;
    loading: boolean;
}

export interface SheetMapperProps {
    fields: SchemaField[];
    previewRows?: number;
    locale?: Locale;
    messages?: MessagesOverride;
    icons?: Icons;
    matcher?: MatcherFn;
    autoIgnore?: boolean;
    autoConfirm?: boolean;
    transform?: TransformFn<unknown>;
    maxFileSize?: number;
    maxRows?: number;
    defaultHasHeaders?: boolean;
    /** What `onMapped` receives: the row-oriented results ('rows', default), or the raw
     *  file plus the mapping dictionary ('mapping'). Ignores `transform` when 'mapping'. */
    output?: 'rows' | 'mapping';
    /** TextDecoder label (e.g. 'shift-jis') forcing the encoding of CSV/text files.
     *  Detected automatically when omitted; ignored for .xlsx and .xls. */
    encoding?: string;
    /** Checks the mapped rows and reports problems. The library never inspects
     *  values itself — bring zod, yup, your own function or your backend. */
    validateRows?: RowValidator;
    /** How many problems to list at once. Default 50. */
    maxIssuesShown?: number;
    /** File types the file picker offers. Default `.csv,.xls,.xlsx`. */
    accept?: string;
    /** Extra class names for the root element. */
    className?: string;

    onMapped?: (results: MappedResult[] | MappingOutput | unknown[]) => void;
    onError?: (error: SheetMapperError) => void;
    onFilePicked?: (file: File) => void;
    onColumnsLoaded?: (columns: { name: string; assignedKey: string | null }[]) => void;
    onInvalid?: (issues: RowIssue[]) => void;
    /** Called when the user clicks "change file" and returns to the dropzone. */
    onReset?: () => void;

    renderDropzone?: (props: DropzoneRenderProps) => ReactNode;
    renderError?: (props: ErrorRenderProps) => ReactNode;
    renderIssues?: (props: IssuesRenderProps) => ReactNode;
    renderConfirm?: (props: ConfirmRenderProps) => ReactNode;
    renderColumnHeader?: (props: ColumnHeaderRenderProps) => ReactNode;
    renderColumnSelect?: (props: ColumnSelectRenderProps) => ReactNode;
}

/** Excel and CSV import: users upload a file and match each column to one of your fields. */
export function SheetMapper(props: SheetMapperProps) {
    const {
        fields,
        previewRows = 5,
        locale = 'en',
        messages,
        icons,
        maxIssuesShown = 50,
        accept = '.csv,.xls,.xlsx',
        className,
        renderDropzone,
        renderError,
        renderIssues,
        renderConfirm,
        renderColumnHeader,
        renderColumnSelect,
    } = props;

    // Latest-ref: async handlers read the props of the most recent render.
    const propsRef = useRef(props);
    propsRef.current = props;

    const msgs = getMessages(locale, messages);

    const resolvedIcons = {
        upload: icons?.upload ?? IconUpload,
        file: icons?.file ?? IconFile,
        assigned: icons?.assigned ?? IconCheck,
        ignored: icons?.ignored ?? IconBan,
        unassigned: icons?.unassigned ?? IconAlert,
        spinner: icons?.spinner ?? IconSpinner,
        confirm: icons?.confirm ?? IconCheck,
    };

    const { api: mapper, current } = useSheetMapperCore(fields, {
        previewRows,
        columnLabel: (i) => msgs.columns.columnFallback.replace('{n}', String(i + 1)),
        matcher: props.matcher,
        autoIgnore: props.autoIgnore,
        maxFileSize: props.maxFileSize,
        maxRows: props.maxRows,
        defaultHasHeaders: props.defaultHasHeaders ?? true,
        encoding: props.encoding,
        validateRows: props.validateRows,
    });
    const { columns, hasHeaders, loading, error, file, hasFile, takenKeys, issues, checkingRows, issueRow } = mapper;

    function errorMessage(e: SheetMapperError): string {
        const m = msgs.errors;
        switch (e.code) {
            case 'INVALID_FILE_TYPE': return m.invalidFileType;
            case 'FILE_READ_ERROR': return m.fileReadError;
            case 'FILE_TOO_LARGE': return m.fileTooLarge.replace('{size}', e.maxSize ?? '');
            case 'TOO_MANY_ROWS': return m.tooManyRows.replace('{max}', String(props.maxRows ?? ''));
            case 'NO_WORKSHEET': return m.noWorksheet;
            case 'EMPTY_WORKSHEET': return m.emptyWorksheet;
            case 'UNASSIGNED_COLUMNS': return m.unassignedColumns;
            case 'MISSING_REQUIRED_FIELDS': return m.missingRequiredFields;
            case 'DUPLICATE_ASSIGNMENTS': return m.duplicateAssignments;
            case 'NO_FILE': return m.noFile;
            default: return e.message;
        }
    }

    function fieldLabel(key: string): string {
        return fields.find((f) => f.key === key)?.label ?? key;
    }

    function errorList(e: SheetMapperError): string[] {
        if (e.missingFields) return e.missingFields.map(fieldLabel);
        if (e.duplicateFields) return e.duplicateFields.map(fieldLabel);
        if (e.unassignedColumns) return e.unassignedColumns;
        return [];
    }

    async function onFileSelected(f: File) {
        propsRef.current.onFilePicked?.(f);
        await mapper.loadFile(f);
        const state = current();
        if (state.error) {
            propsRef.current.onError?.(state.error);
            return;
        }
        propsRef.current.onColumnsLoaded?.(state.columns.map((c) => ({ name: c.name, assignedKey: c.assignedKey })));
        if (propsRef.current.autoConfirm) await handleValidate();
    }

    async function handleValidate() {
        const p = propsRef.current;
        const results = mapper.validate();
        if (!results) {
            const e = current().error;
            if (e) p.onError?.(e);
            return;
        }

        if (p.validateRows) {
            const found = await mapper.checkRows();
            if (found.length) {
                p.onInvalid?.(found);
                return;
            }
        }

        if (p.output === 'mapping') {
            const state = current();
            p.onMapped?.({
                file: state.file!,
                mapping: mappingOf(state.columns),
                hasHeaders: state.hasHeaders,
            });
            return;
        }

        if (p.transform) {
            const transform = p.transform;
            p.onMapped?.(toRows(results).map((row) => transform(row)).filter((r) => r !== null));
        } else {
            p.onMapped?.(results);
        }
    }

    function reset() {
        mapper.reset();
        propsRef.current.onReset?.();
    }

    const shownIssues = issues.slice(0, maxIssuesShown);
    const affectedRows = new Set(issues.map((i) => i.index)).size;
    const FileIcon = resolvedIcons.file;
    const ConfirmIcon = resolvedIcons.confirm;
    const SpinnerIcon = resolvedIcons.spinner;

    const errorBanner = (e: SheetMapperError, withList: boolean) => {
        const list = withList ? errorList(e) : [];
        return (
            <div className="rsm__error-banner" role="alert">
                <strong>{msgs.errors.title}:</strong>
                <span>{errorMessage(e)}</span>
                {list.length > 0 && (
                    <ul className="rsm__error-list">
                        {list.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                )}
                <button className="rsm__error-dismiss" type="button" aria-label={msgs.errors.dismiss} onClick={mapper.dismissError}>
                    ✕
                </button>
            </div>
        );
    };

    return (
        <div className={className ? `rsm ${className}` : 'rsm'} aria-busy={loading}>
            {!hasFile ? (
                <SheetDropzone
                    file={file}
                    messages={msgs}
                    accept={accept}
                    icons={resolvedIcons}
                    onFileSelected={onFileSelected}
                    onReset={reset}
                    renderDropzone={renderDropzone}
                />
            ) : (
                <>
                    <div className="rsm__toolbar">
                        <button type="button" className="rsm-btn rsm-btn--secondary rsm__change-file" onClick={reset}>
                            <FileIcon width={16} height={16} aria-hidden="true" />
                            {file?.name}
                        </button>
                        <button type="button" className="rsm-btn rsm-btn--ghost" aria-pressed={hasHeaders} onClick={mapper.toggleHeaders}>
                            {hasHeaders ? msgs.columns.toggleHasHeaders : msgs.columns.toggleNoHeaders}
                        </button>
                    </div>

                    {error && (
                        <div className="rsm__error">
                            {renderError ? renderError({ error, dismiss: mapper.dismissError }) : errorBanner(error, true)}
                        </div>
                    )}

                    {issues.length > 0 && (
                        <div className="rsm__issues">
                            {renderIssues ? renderIssues({ issues, row: issueRow, recheck: handleValidate }) : (
                                <div className="rsm__issues-panel" role="alert">
                                    <strong className="rsm__issues-title">
                                        {msgs.issues.title.replace('{n}', String(affectedRows))}
                                    </strong>
                                    <ul className="rsm__issues-list">
                                        {shownIssues.map((issue, i) => (
                                            <li key={i} className="rsm__issue">
                                                <span className="rsm__issue-row">{msgs.issues.row.replace('{n}', String(issueRow(issue)))}</span>
                                                {issue.field && <span className="rsm__issue-field">{fieldLabel(issue.field)}</span>}
                                                <span className="rsm__issue-message">{issue.message}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    {issues.length > shownIssues.length && (
                                        <p className="rsm__issues-more">
                                            {msgs.issues.more.replace('{n}', String(shownIssues.length)).replace('{total}', String(issues.length))}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="rsm__columns" role="list">
                        {columns.map((col, i) => (
                            <ColumnCard
                                key={i}
                                column={col}
                                index={i}
                                fields={fields}
                                takenKeys={takenKeys}
                                messages={msgs}
                                icons={resolvedIcons}
                                onAssign={(key) => mapper.assignField(i, key)}
                                onIgnore={() => mapper.ignoreColumn(i)}
                                onClear={() => mapper.clearColumn(i)}
                                renderHeader={renderColumnHeader}
                                renderSelect={renderColumnSelect}
                            />
                        ))}
                    </div>

                    <div className="rsm__footer">
                        {renderConfirm ? renderConfirm({ validate: handleValidate, loading }) : (
                            <button
                                type="button"
                                className="rsm-btn rsm-btn--primary rsm-btn--lg"
                                disabled={loading || checkingRows}
                                onClick={handleValidate}
                            >
                                <ConfirmIcon width={18} height={18} aria-hidden="true" />
                                {checkingRows ? msgs.issues.checking : issues.length ? msgs.issues.retry : msgs.confirm}
                            </button>
                        )}
                    </div>
                </>
            )}

            {loading && !hasFile && (
                <div className="rsm__loading" role="status" aria-label={msgs.loading}>
                    <SpinnerIcon className="rsm__spinner" width={32} height={32} aria-hidden="true" />
                </div>
            )}

            {error && !hasFile && (
                <div className="rsm__parse-error">
                    {renderError ? renderError({ error, dismiss: mapper.dismissError }) : errorBanner(error, false)}
                </div>
            )}
        </div>
    );
}
