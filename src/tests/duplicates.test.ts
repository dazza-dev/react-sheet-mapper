// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSheetMapper } from '../hooks/useSheetMapper';
import type { UseSheetMapperOptions } from '../hooks/useSheetMapper';
import type { SchemaField, MatcherFn, ParsedColumn } from '../types';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const fields: SchemaField[] = [
    { key: 'email', label: 'Email' },
    { key: 'name', label: 'Name' },
];

const columns: ParsedColumn[] = [
    { index: 0, name: 'A', data: ['a@a.com'] },
    { index: 1, name: 'B', data: ['b@b.com'] },
];

function fakeFile() {
    return new File(['x'], 'a.csv', { type: 'text/csv' });
}

function setup(initial: SchemaField[] = fields, options?: UseSheetMapperOptions) {
    return renderHook(({ fields: f }) => useSheetMapper(f, options), { initialProps: { fields: initial } });
}

async function load(result: ReturnType<typeof setup>['result'], cols = columns) {
    mockParseFile.mockResolvedValueOnce(cols.map((c) => ({ ...c, data: [...c.data] })));
    await act(() => result.current.loadFile(fakeFile()));
}

describe('validate — duplicate assignments', () => {
    beforeEach(() => mockParseFile.mockReset());

    it('rejects a custom matcher that maps one field to two columns', async () => {
        const duplicating: MatcherFn = (cols) => new Map(cols.map((_, i) => [i, 'email']));
        const { result } = setup(fields, { matcher: duplicating });
        await load(result);

        expect(result.current.columns.map((c) => c.assignedKey)).toEqual(['email', 'email']);
        act(() => { expect(result.current.validate()).toBeNull(); });
        expect(result.current.error).toMatchObject({
            code: 'DUPLICATE_ASSIGNMENTS',
            duplicateFields: ['email'],
        });
    });

    it('reports every duplicated field, not just the first', async () => {
        const threeCols: ParsedColumn[] = [
            { index: 0, name: 'A', data: ['1'] },
            { index: 1, name: 'B', data: ['2'] },
            { index: 2, name: 'C', data: ['3'] },
            { index: 3, name: 'D', data: ['4'] },
        ];
        const pairs: MatcherFn = () =>
            new Map([[0, 'email'], [1, 'email'], [2, 'name'], [3, 'name']]);
        const { result } = setup(fields, { matcher: pairs });
        await load(result, threeCols);

        act(() => { expect(result.current.validate()).toBeNull(); });
        expect(result.current.error?.duplicateFields).toEqual(['email', 'name']);
    });

    it('ignores duplicate "ignore" markers', async () => {
        const { result } = setup(fields, { autoIgnore: true, matcher: () => new Map() });
        await load(result);

        expect(result.current.columns.map((c) => c.assignedKey)).toEqual(['ignore', 'ignore']);
        act(() => { expect(result.current.validate()).not.toBeNull(); });
        expect(result.current.error).toBeNull();
    });

    it('still passes when every assignment is unique', async () => {
        const { result } = setup(fields, {
            matcher: () => new Map([[0, 'email'], [1, 'name']]),
        });
        await load(result);

        act(() => { expect(result.current.validate()?.map((r) => r.field)).toEqual(['email', 'name']); });
        expect(result.current.error).toBeNull();
    });

    it('is unreachable through assignField, which reassigns instead', async () => {
        const { result } = setup(fields, { matcher: () => new Map() });
        await load(result);

        act(() => {
            result.current.assignField(0, 'email');
            result.current.assignField(1, 'email');
        });

        expect(result.current.columns.map((c) => c.assignedKey)).toEqual([null, 'email']);
    });

    it('is unreachable through auto re-matching on a changing schema', async () => {
        const { result, rerender } = setup([]);
        await load(result);

        act(() => result.current.assignField(1, 'email'));
        rerender({ fields: [{ key: 'email', label: 'A' }] });

        const assigned = result.current.columns.map((c) => c.assignedKey);
        expect(assigned.filter((k) => k === 'email')).toHaveLength(1);
    });
});
