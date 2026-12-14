// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SheetMapper } from '../components/SheetMapper';
import type { SchemaField, ParsedColumn } from '../types';
import { pickFile, flush, cardLabels } from './dom';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const parsedColumns: ParsedColumn[] = [
    { index: 0, name: 'Name', data: ['Ana', 'Luis'] },
    { index: 1, name: 'Email', data: ['ana@mail.com', 'luis@mail.com'] },
];

const lateFields: SchemaField[] = [
    { key: 'name', label: 'Name', requireColumn: true },
    { key: 'email', label: 'Email', requireColumn: true },
];

beforeEach(() => mockParseFile.mockReset());
afterEach(cleanup);

describe('SheetMapper — asynchronous schema', () => {
    it('keeps the loaded file when the fields arrive later', async () => {
        const { container, rerender } = render(<SheetMapper fields={[]} />);
        mockParseFile.mockResolvedValueOnce(parsedColumns.map((c) => ({ ...c, data: [...c.data] })));
        await pickFile(container, new File(['x'], 'test.csv', { type: 'text/csv' }));

        expect(cardLabels(container)).toEqual(['Name — Choose a column', 'Email — Choose a column']);

        // Fields resolve from the backend after the user already picked a file.
        rerender(<SheetMapper fields={lateFields} />);
        await flush();

        // The file survives…
        expect(container.querySelector('.rsm-dropzone')).toBeNull();
        expect(cardLabels(container)).toHaveLength(2);
        // …and the columns are auto-matched against the schema that just arrived.
        expect(cardLabels(container)).toEqual(['Name — Name', 'Email — Email']);
    });

    it('does not loop or re-match when an inline fields array is passed on every render', async () => {
        const matcher = vi.fn(() => new Map([[0, 'name'], [1, 'email']]));
        const view = (n: number) => (
            <SheetMapper key="m" fields={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }]} matcher={matcher} previewRows={n} />
        );
        const { container, rerender } = render(view(5));
        mockParseFile.mockResolvedValueOnce(parsedColumns.map((c) => ({ ...c, data: [...c.data] })));
        await pickFile(container, new File(['x'], 'test.csv', { type: 'text/csv' }));
        expect(matcher).toHaveBeenCalledTimes(1);

        rerender(view(4));
        rerender(view(3));
        await flush();

        expect(matcher).toHaveBeenCalledTimes(1);
    });
});
