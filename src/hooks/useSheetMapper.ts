import { useEffect, useMemo, useRef, useState } from 'react';
import type { SchemaField, ColumnState, MappedResult, ParsedColumn, SheetMapperError, MatcherFn, RowIssue, RowValidator } from '../types';
import { parseFile } from '../utils/parseFile';
import { autoMatch } from '../utils/autoMatch';
import { toRows } from '../utils/toRows';

export interface UseSheetMapperOptions {
    previewRows?: number;
    /** Called to produce the column name when the file has no headers (e.g. "Column 1"). */
    columnLabel?: (index: number) => string;
    /** Replace the built-in auto-match algorithm. Receives parsed columns + schema fields, returns Map<columnIndex, fieldKey>. */
    matcher?: MatcherFn;
    /** Automatically set unmatched columns to 'ignore' after auto-matching, so the user only deals with recognized columns. Default: false. */
    autoIgnore?: boolean;
    /** Maximum file size in bytes. Files larger than this are rejected before parsing. */
    maxFileSize?: number;
    /** Maximum number of data rows allowed. Files with more rows are rejected after parsing. */
    maxRows?: number;
    /** Initial value of hasHeaders when a file is loaded or reset. Default: true. */
    defaultHasHeaders?: boolean;
    /** TextDecoder label (e.g. 'shift-jis') forcing the encoding of CSV/text files. Detected automatically when omitted; ignored for .xlsx and .xls. */
    encoding?: string;
    /** Checks the mapped rows and reports problems. Runs after the mapping checks pass. */
    validateRows?: RowValidator;
}

export interface UseSheetMapperReturn {
    /** Column states for the uploaded file. */
    columns: ColumnState[];
    /** Whether the first row of the file is currently treated as headers. */
    hasHeaders: boolean;
    /** True while a file is being read and parsed. */
    loading: boolean;
    /** Error state if parsing or validation failed. */
    error: SheetMapperError | null;
    /** The currently loaded File instance, or null. */
    file: File | null;
    /** True when a file has been loaded and parsed. */
    hasFile: boolean;
    /** Set of schema field keys that are currently assigned to at least one column (excluding 'ignore'). */
    takenKeys: Set<string>;
    /** Columns that have not yet been assigned to a schema field or marked as ignored. */
    unassignedColumns: ColumnState[];
    /** Fields with requireColumn: true that no column is mapped to yet. */
    missingRequiredFields: SchemaField[];
    /** True when every column is assigned or ignored and every requireColumn field is mapped. */
    isValid: boolean;
    /** Mapping dictionary mapping spreadsheet column index (`ColumnState.index`) to field key
     *  (omitting ignored and unassigned columns). Not the position in the `columns` array. */
    mapping: Record<number, string>;
    /** Read and parse an Excel (.xlsx, .xls) or CSV file, running auto-matching against the schema. */
    loadFile: (file: File) => Promise<void>;
    /** Assign a schema field key (or 'ignore' or null) to a column.
     *  `columnIndex` is the position in the `columns` array, not `ColumnState.index`. */
    assignField: (columnIndex: number, fieldKey: string | null) => void;
    /** Mark a column as ignored.
     *  `columnIndex` is the position in the `columns` array, not `ColumnState.index`. */
    ignoreColumn: (columnIndex: number) => void;
    /** Mark all currently unassigned columns as ignored in one action. */
    ignoreUnassignedColumns: () => void;
    /** Clear the assignment of a column back to unassigned (null).
     *  `columnIndex` is the position in the `columns` array, not `ColumnState.index`. */
    clearColumn: (columnIndex: number) => void;
    /** Toggle whether row 1 is treated as headers or data rows. */
    toggleHeaders: () => void;
    /** Validate the current mapping. Returns MappedResult[] on success, or sets error and returns null on failure. */
    validate: () => MappedResult[] | null;
    /** Problems reported by the last checkRows() run. */
    issues: RowIssue[];
    /** True while the validateRows option is running. */
    checkingRows: boolean;
    /** Run the validateRows option over the mapped rows. Returns [] when no validator is configured. */
    checkRows: () => Promise<RowIssue[]>;
    /** Spreadsheet row number for an issue, 1-based, accounting for the header row. */
    issueRow: (issue: RowIssue) => number;
    /** Reset state back to dropzone mode, clearing file and columns. */
    reset: () => void;
    /** Replace the current error. */
    setError: (error: SheetMapperError | null) => void;
    /** Clear the current error. */
    dismissError: () => void;
}

/** Mutable state held by the hook and mirrored into React state for rendering. */
export interface SheetMapperState {
    columns: ColumnState[];
    hasHeaders: boolean;
    loading: boolean;
    error: SheetMapperError | null;
    file: File | null;
    issues: RowIssue[];
    checkingRows: boolean;
}

function formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
}

function isMapped(key: string | null): key is string {
    return !!key && key !== 'ignore';
}

/** Field keys assigned to at least one column, excluding 'ignore'. */
function takenKeysOf(columns: ColumnState[]): Set<string> {
    const s = new Set<string>();
    columns.forEach((c) => {
        if (isMapped(c.assignedKey)) s.add(c.assignedKey);
    });
    return s;
}

/** Spreadsheet column index to field key, omitting ignored and unassigned columns. */
export function mappingOf(columns: ColumnState[]): Record<number, string> {
    const map: Record<number, string> = {};
    columns.forEach((col) => {
        if (isMapped(col.assignedKey)) map[col.index] = col.assignedKey;
    });
    return map;
}

function missingRequiredOf(columns: ColumnState[], fields: SchemaField[]): SchemaField[] {
    const taken = takenKeysOf(columns);
    return fields.filter((f) => f.requireColumn && !taken.has(f.key));
}

/**
 * Hook behind `<SheetMapper>`: the public API plus `current()`, which reads the
 * latest state synchronously from outside render.
 */
export function useSheetMapperCore(
    fields: SchemaField[],
    options: UseSheetMapperOptions = {},
): { api: UseSheetMapperReturn; current: () => SheetMapperState } {
    // Latest-ref: callbacks always see the props of the most recent render.
    const fieldsRef = useRef(fields);
    fieldsRef.current = fields;
    const optionsRef = useRef(options);
    optionsRef.current = options;

    const [state, setState] = useState<SheetMapperState>(() => ({
        columns: [],
        hasHeaders: options.defaultHasHeaders ?? true,
        loading: false,
        error: null,
        file: null,
        issues: [],
        checkingRows: false,
    }));
    const stateRef = useRef(state);

    // Raw parsed columns kept so we can re-apply the hasHeaders toggle.
    const rawParsed = useRef<ParsedColumn[]>([]);

    // Columns the user explicitly assigned, ignored or cleared.
    // Auto-matching never overwrites them.
    const touched = useRef(new Set<number>());

    const actions = useMemo(() => {
        const opts = () => optionsRef.current;
        const previewRows = () => opts().previewRows ?? 5;
        const columnLabel = (i: number) => (opts().columnLabel ?? ((n: number) => `Column ${n + 1}`))(i);
        const matchFn = (): MatcherFn => opts().matcher ?? autoMatch;
        const defaultHasHeaders = () => opts().defaultHasHeaders ?? true;

        const get = () => stateRef.current;
        function commit(patch: Partial<SheetMapperState>): void {
            stateRef.current = { ...stateRef.current, ...patch };
            setState(stateRef.current);
        }

        function buildColumnStates(parsed: ParsedColumn[], matches: Map<number, string>): ColumnState[] {
            return parsed.map((col, i) => ({
                index: col.index,
                name: col.name,
                previewData: col.data.slice(0, previewRows()),
                data: col.data,
                assignedKey: matches.get(i) ?? (opts().autoIgnore ? 'ignore' : null),
            }));
        }

        async function loadFile(f: File): Promise<void> {
            commit({ loading: true, error: null, issues: [], columns: [], file: null });
            const { maxFileSize, maxRows, encoding } = opts();

            if (maxFileSize !== undefined && f.size > maxFileSize) {
                commit({
                    loading: false,
                    error: {
                        code: 'FILE_TOO_LARGE',
                        message: `File exceeds the maximum allowed size of ${formatBytes(maxFileSize)}.`,
                        maxSize: formatBytes(maxFileSize),
                    },
                });
                return;
            }

            try {
                rawParsed.current = await parseFile(f, encoding);
            } catch (e) {
                commit({ loading: false, error: e as SheetMapperError });
                return;
            }

            if (maxRows !== undefined) {
                const rowCount = rawParsed.current[0].data.length;
                if (rowCount > maxRows) {
                    commit({
                        loading: false,
                        error: {
                            code: 'TOO_MANY_ROWS',
                            message: `File has ${rowCount} rows, which exceeds the limit of ${maxRows}.`,
                            rowCount,
                        },
                    });
                    return;
                }
            }

            const matches = matchFn()(rawParsed.current, fieldsRef.current);
            touched.current.clear();
            commit({
                file: f,
                hasHeaders: defaultHasHeaders(),
                columns: buildColumnStates(rawParsed.current, matches),
                loading: false,
            });
        }

        /** Applies the assignment without marking the column as touched. */
        function setAssignment(columnIndex: number, fieldKey: string | null): void {
            const cols = get().columns;
            if (!cols[columnIndex]) return;
            commit({
                columns: cols.map((c, i) => {
                    if (i === columnIndex) return { ...c, assignedKey: fieldKey };
                    // If another column already has this field, unassign it first
                    if (isMapped(fieldKey) && c.assignedKey === fieldKey) return { ...c, assignedKey: null };
                    return c;
                }),
            });
        }

        function assignField(columnIndex: number, fieldKey: string | null): void {
            if (!get().columns[columnIndex]) return;
            touched.current.add(columnIndex);
            setAssignment(columnIndex, fieldKey);
        }

        function ignoreColumn(columnIndex: number): void {
            assignField(columnIndex, 'ignore');
        }

        function ignoreUnassignedColumns(): void {
            commit({
                columns: get().columns.map((col, i) => {
                    if (col.assignedKey !== null) return col;
                    touched.current.add(i);
                    return { ...col, assignedKey: 'ignore' };
                }),
            });
        }

        function clearColumn(columnIndex: number): void {
            assignField(columnIndex, null);
        }

        function toggleHeaders(): void {
            const raw = rawParsed.current;
            if (get().hasHeaders) {
                // Headers → no headers: prepend header row back into data
                const columns = get().columns.map((col, i) => {
                    const data = [raw[i].name, ...col.data];
                    const name = columnLabel(i);
                    raw[i] = { index: raw[i].index, name, data };
                    return { ...col, name, data, previewData: data.slice(0, previewRows()) };
                });
                commit({ columns, hasHeaders: false });
            } else {
                // No headers → headers: shift first data row up as name
                const columns = get().columns.map((col, i) => {
                    const name = col.data[0] ?? '';
                    const data = col.data.slice(1);
                    raw[i] = { index: raw[i].index, name, data };
                    return { ...col, name, data, previewData: data.slice(0, previewRows()) };
                });
                commit({ columns, hasHeaders: true });
            }
        }

        /** Re-runs auto-matching on the columns the user has not touched. */
        function rematch(newFields: SchemaField[]): void {
            const cols = get().columns;
            if (!rawParsed.current.length || !cols.length) return;

            // Keys the user already decided on are off-limits to auto-matching
            const reserved = new Set<string>();
            cols.forEach((col, i) => {
                if (touched.current.has(i) && isMapped(col.assignedKey)) reserved.add(col.assignedKey);
            });

            const matches = matchFn()(rawParsed.current, newFields);
            commit({
                columns: cols.map((col, i) => {
                    if (touched.current.has(i)) return col;
                    const key = matches.get(i);
                    const assignedKey = key && !reserved.has(key) ? key : null;
                    return col.assignedKey === assignedKey ? col : { ...col, assignedKey };
                }),
            });
        }

        function setError(error: SheetMapperError | null): void {
            commit({ error });
        }

        function validate(): MappedResult[] | null {
            const { columns } = get();

            // All columns must be assigned or ignored
            const unassigned = columns.filter((c) => c.assignedKey === null).map((c) => c.name);
            if (unassigned.length > 0) {
                setError({
                    code: 'UNASSIGNED_COLUMNS',
                    message: 'Some columns have no assignment.',
                    unassignedColumns: unassigned,
                });
                return null;
            }

            // Reachable through a custom matcher, which assignField cannot police.
            const seen = new Set<string>();
            const duplicates = new Set<string>();
            columns.forEach((c) => {
                if (!isMapped(c.assignedKey)) return;
                if (seen.has(c.assignedKey)) duplicates.add(c.assignedKey);
                seen.add(c.assignedKey);
            });
            if (duplicates.size > 0) {
                setError({
                    code: 'DUPLICATE_ASSIGNMENTS',
                    message: 'The same field is assigned to more than one column.',
                    duplicateFields: [...duplicates],
                });
                return null;
            }

            // Every requireColumn field needs a column
            const missing = missingRequiredOf(columns, fieldsRef.current).map((f) => f.key);
            if (missing.length > 0) {
                setError({
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: 'Required fields are not mapped.',
                    missingFields: missing,
                });
                return null;
            }

            setError(null);

            return columns
                .filter((c) => isMapped(c.assignedKey))
                .map((c) => ({
                    field: c.assignedKey!,
                    columnName: c.name,
                    data: c.data,
                }));
        }

        /** Spreadsheet row for an issue: 1-based, plus the header line when present. */
        function issueRow(issue: RowIssue): number {
            return issue.index + (get().hasHeaders ? 2 : 1);
        }

        async function checkRows(): Promise<RowIssue[]> {
            commit({ issues: [] });
            const validator = opts().validateRows;
            if (!validator) return [];

            const results = validate();
            if (!results) return [];

            commit({ checkingRows: true });
            try {
                commit({ issues: await validator(toRows(results)) });
            } finally {
                commit({ checkingRows: false });
            }
            return get().issues;
        }

        function reset(): void {
            touched.current.clear();
            rawParsed.current = [];
            commit({
                file: null,
                columns: [],
                issues: [],
                error: null,
                hasHeaders: defaultHasHeaders(),
            });
        }

        return {
            rematch,
            current: get,
            api: {
                loadFile,
                assignField,
                ignoreColumn,
                ignoreUnassignedColumns,
                clearColumn,
                toggleHeaders,
                validate,
                checkRows,
                issueRow,
                reset,
                setError,
                dismissError: () => setError(null),
            },
        };
    }, []);

    // Automatically re-evaluate auto-matching when the fields change by value (e.g. async fetch from backend)
    const fieldsKey = JSON.stringify(fields);
    const lastFieldsKey = useRef(fieldsKey);
    useEffect(() => {
        if (lastFieldsKey.current === fieldsKey) return;
        lastFieldsKey.current = fieldsKey;
        actions.rematch(fieldsRef.current);
    }, [fieldsKey, actions]);

    const derived = useMemo(() => {
        const takenKeys = takenKeysOf(state.columns);
        const unassignedColumns = state.columns.filter((c) => c.assignedKey === null);
        const missingRequiredFields = fields.filter((f) => f.requireColumn && !takenKeys.has(f.key));
        return {
            takenKeys,
            unassignedColumns,
            missingRequiredFields,
            isValid: state.columns.length > 0 && unassignedColumns.length === 0 && missingRequiredFields.length === 0,
            mapping: mappingOf(state.columns),
        };
        // fieldsKey stands in for `fields` so an inline array does not recompute every render.
    }, [state.columns, fieldsKey]);

    return {
        current: actions.current,
        api: {
            ...state,
            hasFile: state.file !== null,
            ...derived,
            ...actions.api,
        },
    };
}

/**
 * Headless hook that encapsulates all sheet parsing, column auto-matching,
 * manual assignment, header toggling, and validation logic.
 *
 * Re-evaluates auto-matching when the content of `fields` changes, so fields may
 * arrive asynchronously; a new array with the same content does not trigger it.
 * `options` are read fresh on every call.
 */
export function useSheetMapper(fields: SchemaField[], options: UseSheetMapperOptions = {}): UseSheetMapperReturn {
    return useSheetMapperCore(fields, options).api;
}
