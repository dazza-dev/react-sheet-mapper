// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSheetMapper } from '../hooks/useSheetMapper';
import type { UseSheetMapperOptions } from '../hooks/useSheetMapper';
import type { SchemaField, ParsedColumn } from '../types';

// Mock parseFile so tests don't need a real File + FileReader + XLSX
vi.mock('../utils/parseFile', () => ({
    parseFile: vi.fn(),
}));

import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fields: SchemaField[] = [
    { key: 'name',  label: 'Name',  requireColumn: true },
    { key: 'email', label: 'Email', requireColumn: true },
    { key: 'phone', label: 'Phone' },
];

const parsedColumns: ParsedColumn[] = [
    { index: 0, name: 'Name',  data: ['Ana', 'Luis'] },
    { index: 1, name: 'Email', data: ['ana@mail.com', 'luis@mail.com'] },
    { index: 2, name: 'Phone', data: ['111', '222'] },
];

function fakeFile(name = 'test.csv', size = 100): File {
    return new File(['x'.repeat(size)], name, { type: 'text/csv' });
}

/** Renders the hook; `rerender({ fields })` hands it a new schema like a parent re-render would. */
function setup(initial: SchemaField[] = fields, options?: UseSheetMapperOptions) {
    return renderHook(({ fields: f }) => useSheetMapper(f, options), { initialProps: { fields: initial } });
}

type Mapper = ReturnType<typeof setup>['result'];

async function loadWithColumns(result: Mapper, cols = parsedColumns, file = fakeFile()) {
    const clonedCols = cols.map((c) => ({ index: c.index, name: c.name, data: [...c.data] }));
    mockParseFile.mockResolvedValueOnce(clonedCols);
    await act(async () => {
        await result.current.loadFile(file);
    });
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('useSheetMapper — initial state', () => {
    it('starts with no columns, no error, not loading', () => {
        const { result } = setup();
        expect(result.current.columns).toEqual([]);
        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.hasFile).toBe(false);
    });

    it('hasHeaders defaults to true', () => {
        const { result } = setup();
        expect(result.current.hasHeaders).toBe(true);
    });

    it('defaultHasHeaders option sets initial hasHeaders', () => {
        const { result } = setup(fields, { defaultHasHeaders: false });
        expect(result.current.hasHeaders).toBe(false);
    });
});

describe('useSheetMapper — loadFile', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('sets columns after successful parse', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        expect(result.current.columns).toHaveLength(3);
        expect(result.current.hasFile).toBe(true);
    });

    it('auto-matches columns to fields by label', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        expect(result.current.columns[0].assignedKey).toBe('name');
        expect(result.current.columns[1].assignedKey).toBe('email');
        expect(result.current.columns[2].assignedKey).toBe('phone');
    });

    it('sets error and clears file on parseFile failure', async () => {
        const { result } = setup();
        mockParseFile.mockRejectedValueOnce({ code: 'INVALID_FILE_TYPE', message: 'Bad file' });
        await act(() => result.current.loadFile(fakeFile()));
        expect(result.current.error?.code).toBe('INVALID_FILE_TYPE');
        expect(result.current.hasFile).toBe(false);
    });

    it('sets FILE_READ_ERROR when the file cannot be read', async () => {
        const { result } = setup();
        mockParseFile.mockRejectedValueOnce({ code: 'FILE_READ_ERROR', message: 'Could not read file.' });
        await act(() => result.current.loadFile(fakeFile()));
        expect(result.current.error?.code).toBe('FILE_READ_ERROR');
        expect(result.current.hasFile).toBe(false);
    });

    it('rejects files larger than maxFileSize', async () => {
        const { result } = setup(fields, { maxFileSize: 50 });
        await act(() => result.current.loadFile(fakeFile('big.csv', 100)));
        expect(result.current.error?.code).toBe('FILE_TOO_LARGE');
        expect(result.current.error?.maxSize).toBe('50 B');
        expect(mockParseFile).not.toHaveBeenCalled();
    });

    it('accepts files within maxFileSize', async () => {
        const { result } = setup(fields, { maxFileSize: 200 });
        await loadWithColumns(result, parsedColumns, fakeFile('small.csv', 100));
        expect(result.current.error).toBeNull();
        expect(result.current.hasFile).toBe(true);
    });

    it('rejects files with more rows than maxRows', async () => {
        const cols: ParsedColumn[] = [{ index: 0, name: 'Name', data: Array(1001).fill('value') }];
        const { result } = setup(fields, { maxRows: 1000 });
        mockParseFile.mockResolvedValueOnce(cols);
        await act(() => result.current.loadFile(fakeFile()));
        expect(result.current.error?.code).toBe('TOO_MANY_ROWS');
        expect(result.current.error?.rowCount).toBe(1001);
        expect(result.current.hasFile).toBe(false);
    });

    it('accepts files within maxRows', async () => {
        const cols: ParsedColumn[] = [{ index: 0, name: 'Name', data: Array(500).fill('value') }];
        const { result } = setup(fields, { maxRows: 1000 });
        mockParseFile.mockResolvedValueOnce(cols);
        await act(() => result.current.loadFile(fakeFile()));
        expect(result.current.error).toBeNull();
        expect(result.current.hasFile).toBe(true);
    });

    it('uses custom matcher when provided', async () => {
        const customMatcher = vi.fn().mockReturnValue(new Map([[0, 'phone']]));
        const { result } = setup(fields, { matcher: customMatcher });
        await loadWithColumns(result);
        expect(customMatcher).toHaveBeenCalled();
        expect(result.current.columns[0].assignedKey).toBe('phone');
    });

    it('sets unmatched columns to ignore when autoIgnore is true', async () => {
        const cols: ParsedColumn[] = [
            { index: 0, name: 'Name',    data: ['Ana'] },
            { index: 1, name: 'Unknown', data: ['x'] },
        ];
        const { result } = setup(fields, { autoIgnore: true });
        await loadWithColumns(result, cols);
        expect(result.current.columns[0].assignedKey).toBe('name');
        expect(result.current.columns[1].assignedKey).toBe('ignore');
    });

    it('resets hasHeaders to defaultHasHeaders on each load', async () => {
        const { result } = setup(fields, { defaultHasHeaders: false });
        await loadWithColumns(result);
        expect(result.current.hasHeaders).toBe(false);
    });
});

describe('useSheetMapper — assignField', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('assigns a field to a column', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.assignField(2, 'phone'));
        expect(result.current.columns[2].assignedKey).toBe('phone');
    });

    it('removes the field from another column when reassigning', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        // column 0 has 'name', now assign 'name' to column 2
        act(() => result.current.assignField(2, 'name'));
        expect(result.current.columns[2].assignedKey).toBe('name');
        expect(result.current.columns[0].assignedKey).toBeNull();
    });

    it('does nothing for an invalid column index', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        expect(() => act(() => result.current.assignField(99, 'name'))).not.toThrow();
    });
});

describe('useSheetMapper — ignoreColumn / clearColumn', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('ignoreColumn sets assignedKey to "ignore"', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.ignoreColumn(2));
        expect(result.current.columns[2].assignedKey).toBe('ignore');
    });

    it('clearColumn sets assignedKey to null', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.clearColumn(0));
        expect(result.current.columns[0].assignedKey).toBeNull();
    });
});

describe('useSheetMapper — validate', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('fails with UNASSIGNED_COLUMNS when a column has no assignment', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.clearColumn(0)); // leave name unassigned
        let out: ReturnType<typeof result.current.validate> = [];
        act(() => { out = result.current.validate(); });
        expect(out).toBeNull();
        expect(result.current.error?.code).toBe('UNASSIGNED_COLUMNS');
        expect(result.current.error?.unassignedColumns).toContain('Name');
    });

    it('fails with MISSING_REQUIRED_FIELDS when a required field is not mapped', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.ignoreColumn(0)); // ignore the 'name' column — but name is required
        let out: ReturnType<typeof result.current.validate> = [];
        act(() => { out = result.current.validate(); });
        expect(out).toBeNull();
        expect(result.current.error?.code).toBe('MISSING_REQUIRED_FIELDS');
        expect(result.current.error?.missingFields).toContain('name');
    });

    it('succeeds and returns MappedResult[] when all columns are valid', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        let out: ReturnType<typeof result.current.validate> = null;
        act(() => { out = result.current.validate(); });
        expect(out).not.toBeNull();
        expect(out).toHaveLength(3);
        expect(out![0]).toMatchObject({ field: 'name', columnName: 'Name' });
    });

    it('clears error on success', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        const mapper = result.current;
        act(() => {
            // No re-render in between: validate() must read the state the previous calls produced.
            mapper.clearColumn(0);
            expect(mapper.validate()).toBeNull(); // sets UNASSIGNED_COLUMNS
            mapper.assignField(0, 'name');
            expect(mapper.validate()).not.toBeNull(); // should clear error
        });
        expect(result.current.error).toBeNull();
    });

    it('excludes ignored columns from the result', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.ignoreColumn(2)); // ignore phone (not required)
        let out: ReturnType<typeof result.current.validate> = null;
        act(() => { out = result.current.validate(); });
        expect(out!.find((r) => r.field === 'phone')).toBeUndefined();
    });

    it('includes data rows in the result', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        let out: ReturnType<typeof result.current.validate> = null;
        act(() => { out = result.current.validate(); });
        expect(out![0].data).toEqual(['Ana', 'Luis']);
    });
});

describe('useSheetMapper — toggleHeaders', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('moves header row into data when toggling off', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        const originalName = result.current.columns[0].name; // 'Name'
        act(() => result.current.toggleHeaders());
        expect(result.current.hasHeaders).toBe(false);
        expect(result.current.columns[0].data[0]).toBe(originalName); // 'Name' is now first data row
        expect(result.current.columns[0].name).toBe('Column 1');
    });

    it('promotes first data row to header when toggling on', async () => {
        const cols: ParsedColumn[] = [
            { index: 0, name: '', data: ['Name', 'Ana', 'Luis'] },
            { index: 1, name: '', data: ['Email', 'ana@mail.com', 'luis@mail.com'] },
        ];
        const { result } = setup(fields, { defaultHasHeaders: false });
        mockParseFile.mockResolvedValueOnce(cols);
        await act(() => result.current.loadFile(fakeFile()));
        expect(result.current.hasHeaders).toBe(false);
        act(() => result.current.toggleHeaders());
        expect(result.current.hasHeaders).toBe(true);
        expect(result.current.columns[0].name).toBe('Name');
        expect(result.current.columns[0].data).toEqual(['Ana', 'Luis']);
        expect(result.current.columns[1].name).toBe('Email');
    });

    it('uses columnLabel option for headerless column names', async () => {
        const { result } = setup(fields, { columnLabel: (i) => `Col ${i + 1}` });
        await loadWithColumns(result);
        act(() => result.current.toggleHeaders());
        expect(result.current.columns[0].name).toBe('Col 1');
    });
});

describe('useSheetMapper — reset', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('clears all state', async () => {
        const { result } = setup();
        await loadWithColumns(result);
        act(() => result.current.reset());
        expect(result.current.columns).toEqual([]);
        expect(result.current.file).toBeNull();
        expect(result.current.error).toBeNull();
        expect(result.current.hasFile).toBe(false);
    });

    it('resets hasHeaders to defaultHasHeaders', async () => {
        const { result } = setup(fields, { defaultHasHeaders: false });
        await loadWithColumns(result);
        act(() => result.current.toggleHeaders()); // sets to true
        act(() => result.current.reset());
        expect(result.current.hasHeaders).toBe(false);
    });
});

describe('useSheetMapper — error helpers', () => {
    it('setError and dismissError replace and clear the error', () => {
        const { result } = setup();
        act(() => result.current.setError({ code: 'NO_FILE', message: 'x' }));
        expect(result.current.error?.code).toBe('NO_FILE');
        act(() => result.current.dismissError());
        expect(result.current.error).toBeNull();
    });
});

describe('useSheetMapper — changing schemas & computed helpers', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('computes the derived values', async () => {
        const { result } = setup([
            { key: 'name', label: 'Name', requireColumn: true },
            { key: 'email', label: 'Email', requireColumn: true },
        ]);
        await loadWithColumns(result);

        expect(result.current.columns[0].assignedKey).toBe('name');
        expect(result.current.columns[1].assignedKey).toBe('email');
        expect(result.current.columns[2].assignedKey).toBeNull();

        expect(result.current.takenKeys.has('name')).toBe(true);
        expect(result.current.takenKeys.has('email')).toBe(true);
        expect(result.current.unassignedColumns).toHaveLength(1);
        expect(result.current.missingRequiredFields).toHaveLength(0);
        expect(result.current.isValid).toBe(false); // because Phone is unassigned

        expect(result.current.mapping).toEqual({
            0: 'name',
            1: 'email',
        });
    });

    it('auto-matches unassigned columns when the fields change asynchronously', async () => {
        const { result, rerender } = setup([]);
        await loadWithColumns(result);

        // Initially no fields, so all columns are unassigned
        expect(result.current.columns[0].assignedKey).toBeNull();
        expect(result.current.columns[1].assignedKey).toBeNull();
        expect(result.current.columns[2].assignedKey).toBeNull();

        // Asynchronous resolution of fields
        rerender({
            fields: [
                { key: 'name', label: 'Name', requireColumn: true },
                { key: 'email', label: 'Email', requireColumn: true },
                { key: 'phone', label: 'Phone' },
            ],
        });

        // Columns automatically match against newly loaded fields
        expect(result.current.columns[0].assignedKey).toBe('name');
        expect(result.current.columns[1].assignedKey).toBe('email');
        expect(result.current.columns[2].assignedKey).toBe('phone');

        expect(result.current.unassignedColumns).toHaveLength(0);
        expect(result.current.missingRequiredFields).toHaveLength(0);
        expect(result.current.isValid).toBe(true);
        expect(result.current.mapping).toEqual({
            0: 'name',
            1: 'email',
            2: 'phone',
        });
    });

    it('sets all unassigned columns to ignore with ignoreUnassignedColumns', async () => {
        const { result } = setup([{ key: 'name', label: 'Name', requireColumn: true }]);
        await loadWithColumns(result);

        expect(result.current.unassignedColumns).toHaveLength(2); // Email and Phone
        expect(result.current.isValid).toBe(false);

        act(() => result.current.ignoreUnassignedColumns());

        expect(result.current.unassignedColumns).toHaveLength(0);
        expect(result.current.columns[1].assignedKey).toBe('ignore');
        expect(result.current.columns[2].assignedKey).toBe('ignore');
        expect(result.current.isValid).toBe(true);
        expect(result.current.mapping).toEqual({
            0: 'name',
        });
    });

    it('never re-assigns a key the user already placed on another column', async () => {
        const cols: ParsedColumn[] = [
            { index: 0, name: 'Name',     data: ['Ana'] },
            { index: 1, name: 'Contacto', data: ['a@a.com'] },
            { index: 2, name: 'Email',    data: ['b@b.com'] },
        ];
        const { result, rerender } = setup([{ key: 'name', label: 'Name' }]);
        await loadWithColumns(result, cols);

        // The user maps "Contacto" by hand before the email field exists
        act(() => result.current.assignField(1, 'email'));

        rerender({
            fields: [
                { key: 'name', label: 'Name' },
                { key: 'email', label: 'Email' },
            ],
        });

        const assigned = result.current.columns.map((c) => c.assignedKey);
        expect(assigned.filter((k) => k === 'email')).toHaveLength(1);
        expect(assigned).toEqual(['name', 'email', null]);
    });

    it('does not revert a cleared column when the fields array changes identity', async () => {
        const makeFields = () => [
            { key: 'name', label: 'Name' },
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone' },
        ];
        const { result, rerender } = setup(makeFields());
        await loadWithColumns(result);
        expect(result.current.columns[0].assignedKey).toBe('name');

        act(() => result.current.clearColumn(0));
        expect(result.current.columns[0].assignedKey).toBeNull();

        rerender({ fields: makeFields() }); // parent re-render hands over a new array

        expect(result.current.columns[0].assignedKey).toBeNull();
    });

    it('clears a column whose field was removed from the schema', async () => {
        const { result, rerender } = setup([
            { key: 'name', label: 'Name' },
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone' },
        ]);
        await loadWithColumns(result);
        expect(result.current.columns[2].assignedKey).toBe('phone');

        rerender({
            fields: [
                { key: 'name', label: 'Name' },
                { key: 'email', label: 'Email' },
            ],
        });

        expect(result.current.columns[2].assignedKey).toBeNull();
        expect(result.current.mapping).toEqual({ 0: 'name', 1: 'email' });
    });

    it('loading a second file resets the touched columns', async () => {
        const { result, rerender } = setup([
            { key: 'name', label: 'Name' },
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone' },
        ]);

        await loadWithColumns(result, parsedColumns, fakeFile('a.csv'));
        act(() => result.current.clearColumn(0)); // column 0 is now touched for file A

        await loadWithColumns(result, parsedColumns, fakeFile('b.csv'));
        expect(result.current.columns[0].assignedKey).toBe('name');

        // With `touched` reset, column 0 is auto-matched again — and therefore
        // cleared when its field leaves the schema.
        rerender({
            fields: [
                { key: 'email', label: 'Email' },
                { key: 'phone', label: 'Phone' },
            ],
        });

        expect(result.current.columns[0].assignedKey).toBeNull();
    });

    it('computes missingRequiredFields correctly', async () => {
        const { result } = setup([
            { key: 'name', label: 'Name', requireColumn: true },
            { key: 'code', label: 'Employee Code', requireColumn: true },
        ]);
        await loadWithColumns(result);

        expect(result.current.missingRequiredFields).toHaveLength(1);
        expect(result.current.missingRequiredFields[0].key).toBe('code');
        expect(result.current.isValid).toBe(false);
    });
});
