// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import { SheetMapper } from '../components/SheetMapper';
import { useSheetMapper } from '../hooks/useSheetMapper';
import type { UseSheetMapperOptions } from '../hooks/useSheetMapper';
import type { SchemaField, ParsedColumn, RowIssue, RowValidator } from '../types';
import { pickFile, confirm } from './dom';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const fields: SchemaField[] = [
    { key: 'email', label: 'Email' },
    { key: 'name', label: 'Name' },
];

const columns: ParsedColumn[] = [
    { index: 0, name: 'Email', data: ['a@a.com', 'nope', 'c@c.com'] },
    { index: 1, name: 'Name', data: ['Ana', 'Luis', ''] },
];

function csv() {
    return new File(['x'], 'a.csv', { type: 'text/csv' });
}

function setup(options?: UseSheetMapperOptions) {
    return renderHook(() => useSheetMapper(fields, options));
}

async function load(result: ReturnType<typeof setup>['result']) {
    mockParseFile.mockResolvedValueOnce(columns.map((c) => ({ ...c, data: [...c.data] })));
    await act(() => result.current.loadFile(csv()));
}

/** Flags the rows a real validator would: bad email, missing name. */
const validator: RowValidator = (rows) =>
    rows.flatMap((row, index) => {
        const found: RowIssue[] = [];
        if (!row.email?.includes('@')) found.push({ index, field: 'email', message: 'Not a valid email' });
        if (!row.name) found.push({ index, field: 'name', message: 'Name is required' });
        return found;
    });

afterEach(cleanup);

describe('row validation', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('reports nothing when no validator is configured', async () => {
        const { result } = setup();
        await load(result);
        expect(await act(() => result.current.checkRows())).toEqual([]);
    });

    it('routes the validator output into issues', async () => {
        const { result } = setup({ validateRows: validator });
        await load(result);

        const found = await act(() => result.current.checkRows());
        expect(found).toEqual([
            { index: 1, field: 'email', message: 'Not a valid email' },
            { index: 2, field: 'name', message: 'Name is required' },
        ]);
        expect(result.current.issues).toEqual(found);
    });

    it('resolves an issue to the spreadsheet row the user sees', async () => {
        const { result } = setup({ validateRows: validator });
        await load(result);
        const [first] = await act(() => result.current.checkRows());

        // Row 1 is the header, so array position 1 is the third line of the file.
        expect(result.current.hasHeaders).toBe(true);
        expect(result.current.issueRow(first)).toBe(3);

        act(() => result.current.toggleHeaders());
        expect(result.current.issueRow(first)).toBe(2);
    });

    it('awaits an async validator and flags it while running', async () => {
        let release: (v: RowIssue[]) => void = () => {};
        const pending = new Promise<RowIssue[]>((r) => { release = r; });
        const { result } = setup({ validateRows: () => pending });
        await load(result);

        let run!: Promise<RowIssue[]>;
        act(() => { run = result.current.checkRows(); });
        expect(result.current.checkingRows).toBe(true);

        await act(async () => {
            release([{ index: 0, message: 'from the server' }]);
            await run;
        });
        expect(result.current.checkingRows).toBe(false);
        expect(result.current.issues).toHaveLength(1);
    });

    it('clears the flag when the validator throws', async () => {
        const { result } = setup({
            validateRows: () => { throw new Error('backend down'); },
        });
        await load(result);

        await act(async () => {
            await expect(result.current.checkRows()).rejects.toThrow('backend down');
        });
        expect(result.current.checkingRows).toBe(false);
    });

    it('does not run when the mapping itself is invalid', async () => {
        const spy = vi.fn(() => []);
        const { result } = setup({ validateRows: spy, matcher: () => new Map() });
        await load(result);

        expect(await act(() => result.current.checkRows())).toEqual([]);
        expect(spy).not.toHaveBeenCalled();
        expect(result.current.error?.code).toBe('UNASSIGNED_COLUMNS');
    });

    it('drops issues when a new file is loaded', async () => {
        const { result } = setup({ validateRows: validator });
        await load(result);
        await act(() => result.current.checkRows());
        expect(result.current.issues.length).toBeGreaterThan(0);

        await load(result);
        expect(result.current.issues).toEqual([]);
    });
});

describe('<SheetMapper> with a validator', () => {
    beforeEach(() => mockParseFile.mockReset());

    async function mountAndConfirm(validateRows: RowValidator) {
        const onMapped = vi.fn();
        const onInvalid = vi.fn();
        const { container } = render(
            <SheetMapper fields={fields} validateRows={validateRows} onMapped={onMapped} onInvalid={onInvalid} />,
        );
        mockParseFile.mockResolvedValueOnce(columns.map((c) => ({ ...c, data: [...c.data] })));
        await pickFile(container, csv());
        await confirm(container);
        return { container, onMapped, onInvalid };
    }

    it('calls onInvalid instead of onMapped when rows have problems', async () => {
        const { container, onMapped, onInvalid } = await mountAndConfirm(validator);

        expect(onMapped).not.toHaveBeenCalled();
        expect(onInvalid.mock.calls[0][0]).toHaveLength(2);
        expect(container.querySelectorAll('.rsm__issue')).toHaveLength(2);
    });

    it('calls onMapped once the data is clean', async () => {
        const { onMapped, onInvalid } = await mountAndConfirm(() => []);

        expect(onInvalid).not.toHaveBeenCalled();
        expect(onMapped).toHaveBeenCalledTimes(1);
    });
});
